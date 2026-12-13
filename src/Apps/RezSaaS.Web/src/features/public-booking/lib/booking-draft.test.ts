import assert from "node:assert/strict";
import test from "node:test";
import {
  bookingDraftTtlMs,
  createBookingDraft,
  addDaysToDateString,
  bookingHorizonDays,
  getCreateErrorCopy,
  readBookingLimitDetails,
  toUtcIsoString,
  parseBookingDraft,
  shouldRecoverSlotSelection
} from "./booking-draft.ts";

const nowMs = Date.UTC(2026, 5, 14, 9, 0, 0);

test("createBookingDraft stores only booking intent fields with a short TTL", () => {
  const draft = createBookingDraft(
    {
      branchSlug: "kadikoy",
      businessSlug: "rezsaas-merkez",
      date: "2026-06-15",
      idempotencyKey: "web_public-booking_123",
      serviceVariantIds: ["variant-1", "variant-2"],
      staffMemberId: "staff-1",
      startUtc: "2026-06-15T09:00:00Z"
    },
    nowMs
  );

  assert.equal(draft.expiresAt, nowMs + bookingDraftTtlMs);
  assert.equal(draft.version, 1);
  assert.equal("customerEmail" in draft, false);
  assert.equal("customerPhone" in draft, false);
});

test("parseBookingDraft rejects expired, cross-business and malformed drafts", () => {
  const validDraft = createBookingDraft(
    {
      branchSlug: "kadikoy",
      businessSlug: "rezsaas-merkez",
      date: "2026-06-15",
      idempotencyKey: "web_public-booking_123",
      serviceVariantIds: ["variant-1"],
      startUtc: "2026-06-15T09:00:00Z"
    },
    nowMs
  );

  assert.deepEqual(
    parseBookingDraft(JSON.stringify(validDraft), "rezsaas-merkez", nowMs),
    validDraft
  );
  assert.equal(
    parseBookingDraft(JSON.stringify(validDraft), "other-business", nowMs),
    null
  );
  assert.equal(
    parseBookingDraft(
      JSON.stringify(validDraft),
      "rezsaas-merkez",
      nowMs + bookingDraftTtlMs + 1
    ),
    null
  );
  assert.equal(parseBookingDraft("{broken", "rezsaas-merkez", nowMs), null);
});

test("shouldRecoverSlotSelection only marks slot-changing create failures", () => {
  assert.equal(shouldRecoverSlotSelection(409), true);
  assert.equal(shouldRecoverSlotSelection(422), true);
  assert.equal(shouldRecoverSlotSelection(401), false);
  assert.equal(shouldRecoverSlotSelection(429), false);
});

test("booking limit error codes map to specific copy and keep the slot selection", () => {
  assert.match(getCreateErrorCopy(429, "BOOKING_PENDING_LIMIT_EXCEEDED"), /Onay bekleyen/);
  assert.match(getCreateErrorCopy(429, "BOOKING_DAILY_LIMIT_EXCEEDED"), /Son 24 saatteki/);
  assert.match(getCreateErrorCopy(429, null), /kısa süre/);
  assert.equal(shouldRecoverSlotSelection(422, "BOOKING_DAILY_LIMIT_EXCEEDED"), false);
  assert.equal(shouldRecoverSlotSelection(409), true);
});

test("parseBookingDraft keeps branch-local slot strings", () => {
  const draft = createBookingDraft(
    {
      branchSlug: "kadikoy",
      businessSlug: "rezsaas-merkez",
      date: "2026-06-15",
      idempotencyKey: "web_public-booking_123",
      localEnd: "2026-06-15T12:45:00",
      localStart: "2026-06-15T12:00:00",
      serviceVariantIds: ["variant-1"],
      startUtc: "2026-06-15T09:00:00Z"
    },
    nowMs
  );
  const parsed = parseBookingDraft(JSON.stringify(draft), "rezsaas-merkez", nowMs);
  assert.equal(parsed?.localStart, "2026-06-15T12:00:00");
  assert.equal(parsed?.localEnd, "2026-06-15T12:45:00");
});

test("429 limit gövdesi sayılarla Türkçe metne çevrilir", () => {
  const pending = readBookingLimitDetails({
    currentCount: 3,
    errorCode: "BOOKING_PENDING_LIMIT_EXCEEDED",
    limit: 3,
    windowHours: null
  });
  assert.equal(
    getCreateErrorCopy(429, "BOOKING_PENDING_LIMIT_EXCEEDED", pending),
    "Onay bekleyen 3/3 talebin var; birini iptal et ya da işletmelerin yanıtını bekle."
  );
  const daily = readBookingLimitDetails({
    currentCount: 10,
    errorCode: "BOOKING_DAILY_LIMIT_EXCEEDED",
    limit: 10,
    windowHours: 24
  });
  assert.equal(
    getCreateErrorCopy(429, "BOOKING_DAILY_LIMIT_EXCEEDED", daily),
    "Son 24 saatteki talep sınırına (10) ulaştın. Biraz sonra tekrar dene."
  );
  assert.equal(readBookingLimitDetails(null), null);
  assert.match(
    getCreateErrorCopy(400, "PUBLIC_APPOINTMENT_REQUEST_BEYOND_HORIZON"),
    /bir yıl/
  );
});

test("tarih ufku ve UTC başlangıç dönüşümü", () => {
  assert.equal(addDaysToDateString("2026-12-13", bookingHorizonDays), "2027-12-14");
  assert.equal(addDaysToDateString("2028-02-28", 1), "2028-02-29");
  assert.equal(toUtcIsoString("2026-12-14T07:00:00+00:00"), "2026-12-14T07:00:00.000Z");
  assert.equal(toUtcIsoString("2026-12-14T10:00:00+03:00"), "2026-12-14T07:00:00.000Z");
  assert.equal(toUtcIsoString("2026-12-14T07:00:00"), "2026-12-14T07:00:00.000Z");
  assert.equal(toUtcIsoString("2026-12-14T07:00:00Z"), "2026-12-14T07:00:00.000Z");
});
