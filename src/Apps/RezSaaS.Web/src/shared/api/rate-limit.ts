// Pure helpers for HTTP 429 handling (no React / Next imports so node tests can run them).

const MAX_RETRY_AFTER_SECONDS = 24 * 60 * 60;

/**
 * Parses a Retry-After header (delta-seconds or HTTP-date) into whole seconds.
 * Returns null when the header is missing or unparseable.
 */
export function parseRetryAfterSeconds(
  value: string | null | undefined,
  nowMs: number = Date.now()
): number | null {
  if (!value) {
    return null;
  }

  const trimmed = value.trim();

  if (/^\d+$/.test(trimmed)) {
    return Math.min(Number.parseInt(trimmed, 10), MAX_RETRY_AFTER_SECONDS);
  }

  const dateMs = Date.parse(trimmed);

  if (Number.isNaN(dateMs)) {
    return null;
  }

  const seconds = Math.ceil((dateMs - nowMs) / 1000);

  return Math.min(Math.max(seconds, 0), MAX_RETRY_AFTER_SECONDS);
}

export function getRetryAfterSeconds(response: Pick<Response, "headers">): number | null {
  return parseRetryAfterSeconds(response.headers.get("Retry-After"));
}

/** Turkish, "sen" tone copy for rate-limited actions. */
export function formatRateLimitMessage(retryAfterSeconds: number | null): string {
  if (retryAfterSeconds === null || retryAfterSeconds <= 0) {
    return "Çok sık deneme yaptın, biraz bekleyip tekrar dene.";
  }

  if (retryAfterSeconds < 60) {
    return `Çok sık deneme yaptın, ${retryAfterSeconds} saniye sonra tekrar dene.`;
  }

  const minutes = Math.ceil(retryAfterSeconds / 60);

  return `Çok sık deneme yaptın, ${minutes} dakika sonra tekrar dene.`;
}

/** Convenience: message for a 429 response, using its Retry-After header. */
export function getRateLimitMessage(response: Pick<Response, "headers">): string {
  return formatRateLimitMessage(getRetryAfterSeconds(response));
}
