export type BookingDraft = {
  branchSlug: string;
  businessSlug: string;
  date: string;
  expiresAt: number;
  idempotencyKey: string;
  // Branch-local slot strings (already converted by the API); kept so the summary and
  // the post-login success card can show the requested time without re-fetching slots.
  localEnd?: string;
  localStart?: string;
  serviceVariantIds: string[];
  staffMemberId?: string;
  startUtc: string;
  version: 1;
};

export const bookingDraftStorageKey = "rezsaas.bookingDraft.v1";
export const bookingDraftTtlMs = 30 * 60 * 1000;

export function createBookingDraft(
  draft: Omit<BookingDraft, "expiresAt" | "version">,
  nowMs: number = Date.now()
): BookingDraft {
  return {
    ...draft,
    expiresAt: nowMs + bookingDraftTtlMs,
    version: 1
  };
}

export function parseBookingDraft(
  rawDraft: string | null,
  businessSlug: string,
  nowMs: number = Date.now()
) {
  if (!rawDraft) {
    return null;
  }

  try {
    const draft = JSON.parse(rawDraft) as Partial<BookingDraft>;

    if (!isBookingDraft(draft)) {
      return null;
    }

    if (draft.businessSlug !== businessSlug || draft.expiresAt <= nowMs) {
      return null;
    }

    return draft;
  } catch {
    return null;
  }
}

export function shouldRecoverSlotSelection(status: number, errorCode?: string | null) {
  if (status === 429 || isBookingLimitErrorCode(errorCode)) {
    return false;
  }

  return status === 409 || status === 422;
}

export function isBookingLimitErrorCode(errorCode?: string | null) {
  return (
    errorCode === "BOOKING_PENDING_LIMIT_EXCEEDED" ||
    errorCode === "BOOKING_DAILY_LIMIT_EXCEEDED"
  );
}

/** Numbers from the 429 PublicAppointmentRequestLimitErrorResponse body. */
export type BookingLimitDetails = {
  currentCount: number | null;
  limit: number | null;
  windowHours: number | null;
};

export function readBookingLimitDetails(body: unknown): BookingLimitDetails | null {
  if (!body || typeof body !== "object") {
    return null;
  }

  const record = body as Record<string, unknown>;
  const readCount = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;

  return {
    currentCount: readCount(record.currentCount),
    limit: readCount(record.limit),
    windowHours: readCount(record.windowHours)
  };
}

/** Maps a create-request failure to Turkish copy; errorCode wins over the bare status. */
export function getCreateErrorCopy(
  status: number,
  errorCode?: string | null,
  limitDetails?: BookingLimitDetails | null
) {
  const limit = limitDetails?.limit ?? null;
  const currentCount = limitDetails?.currentCount ?? null;

  switch (errorCode) {
    case "BOOKING_PENDING_LIMIT_EXCEEDED":
      if (limit !== null && currentCount !== null) {
        return `Onay bekleyen ${currentCount}/${limit} talebin var; birini iptal et ya da işletmelerin yanıtını bekle.`;
      }
      return "Onay bekleyen talep sınırına ulaştın; birini iptal et ya da işletmelerin yanıtını bekle.";
    case "BOOKING_DAILY_LIMIT_EXCEEDED": {
      const hours = limitDetails?.windowHours ?? 24;
      return limit !== null
        ? `Son ${hours} saatteki talep sınırına (${limit}) ulaştın. Biraz sonra tekrar dene.`
        : `Son ${hours} saatteki talep sınırına ulaştın. Biraz sonra tekrar dene.`;
    }
    case "PUBLIC_APPOINTMENT_REQUEST_BEYOND_HORIZON":
      return "Bu tarih için henüz talep alınmıyor. En fazla bir yıl sonrası için talep gönderebilirsin.";
    case "APPOINTMENT_REQUEST_TOO_SOON":
      return "Bu saate artık talep oluşturulamıyor. Daha ileri bir saat seç.";
    default:
      break;
  }

  if (status === 403) {
    return "Bu hesap şu anda yeni randevu talebi gönderemiyor.";
  }

  if (status === 404) {
    return "İşletme, şube veya hizmet bilgisi artık bulunamıyor.";
  }

  if (status === 409) {
    return "Seçilen saat artık uygun görünmüyor. Saatleri yeniden ara.";
  }

  if (status === 422) {
    return "Bu saate artık talep oluşturulamıyor. Daha ileri bir saat seç.";
  }

  if (status === 429) {
    return "Çok fazla deneme yapıldı. Lütfen kısa süre sonra tekrar dene.";
  }

  return "Talep şu anda gönderilemedi. Lütfen tekrar dene.";
}

/** Days past "today" (branch timezone) that public slot search accepts (kept inside the backend one-year horizon). */
export const bookingHorizonDays = 364;

/** Adds whole days to a "YYYY-MM-DD" date string (calendar math in UTC, no zone shift). */
export function addDaysToDateString(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00Z`);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const explicitOffsetPattern = /(?:[zZ]|[+-]\d{2}:?\d{2})$/;

/**
 * Request bodies must carry an explicit offset (the API rejects offset-less
 * DateTimeOffset values). startUtc comes from the slot API as a UTC instant; this
 * normalizes it to "...Z" and treats an offset-less value as UTC.
 */
export function toUtcIsoString(value: string): string {
  const candidate = explicitOffsetPattern.test(value) ? value : `${value}Z`;
  const date = new Date(candidate);

  return Number.isNaN(date.getTime()) ? value : date.toISOString();
}

export function readErrorCode(body: unknown): string | null {
  if (body && typeof body === "object" && "errorCode" in body) {
    const value = (body as { errorCode?: unknown }).errorCode;
    return typeof value === "string" ? value : null;
  }

  return null;
}

function isBookingDraft(value: Partial<BookingDraft>): value is BookingDraft {
  return (
    value.version === 1 &&
    typeof value.branchSlug === "string" &&
    value.branchSlug.length > 0 &&
    typeof value.businessSlug === "string" &&
    value.businessSlug.length > 0 &&
    typeof value.date === "string" &&
    value.date.length > 0 &&
    typeof value.expiresAt === "number" &&
    Number.isFinite(value.expiresAt) &&
    typeof value.idempotencyKey === "string" &&
    value.idempotencyKey.length > 0 &&
    Array.isArray(value.serviceVariantIds) &&
    value.serviceVariantIds.every((item) => typeof item === "string" && item.length > 0) &&
    typeof value.startUtc === "string" &&
    value.startUtc.length > 0 &&
    (value.staffMemberId === undefined || typeof value.staffMemberId === "string") &&
    (value.localStart === undefined || typeof value.localStart === "string") &&
    (value.localEnd === undefined || typeof value.localEnd === "string")
  );
}
