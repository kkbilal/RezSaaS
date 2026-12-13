import assert from "node:assert/strict";
import test from "node:test";
import { formatRateLimitMessage, parseRetryAfterSeconds } from "./rate-limit.ts";

test("parseRetryAfterSeconds reads delta-seconds and HTTP-date", () => {
  assert.equal(parseRetryAfterSeconds("30"), 30);
  assert.equal(parseRetryAfterSeconds(" 5 "), 5);
  assert.equal(parseRetryAfterSeconds(null), null);
  assert.equal(parseRetryAfterSeconds("soon"), null);

  const now = Date.parse("2026-12-13T10:00:00Z");
  assert.equal(parseRetryAfterSeconds("Sun, 13 Dec 2026 10:00:45 GMT", now), 45);
  assert.equal(parseRetryAfterSeconds("Sun, 13 Dec 2026 09:00:00 GMT", now), 0);
});

test("formatRateLimitMessage uses seconds, minutes or a generic fallback", () => {
  assert.equal(
    formatRateLimitMessage(12),
    "Çok sık deneme yaptın, 12 saniye sonra tekrar dene."
  );
  assert.equal(
    formatRateLimitMessage(90),
    "Çok sık deneme yaptın, 2 dakika sonra tekrar dene."
  );
  assert.equal(
    formatRateLimitMessage(null),
    "Çok sık deneme yaptın, biraz bekleyip tekrar dene."
  );
});
