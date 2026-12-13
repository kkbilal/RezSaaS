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

/** Maps a create-request failure to Turkish copy; errorCode wins over the bare status. */
export function getCreateErrorCopy(status: number, errorCode?: string | null) {
  switch (errorCode) {
    case "BOOKING_PENDING_LIMIT_EXCEEDED":
      return "Onay bekleyen talep sınırına ulaştın. Yeni talep göndermek için işletmelerin mevcut taleplerini yanıtlamasını bekle ya da Randevularım sayfasından birini iptal et.";
    case "BOOKING_DAILY_LIMIT_EXCEEDED":
      return "Bugün için talep sınırına ulaştın. Yarın yeniden talep gönderebilirsin.";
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
