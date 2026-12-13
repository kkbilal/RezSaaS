/** Reads the backend `errorCode` from an openapi-fetch error body; null when absent. */
export function readApiErrorCode(body: unknown): string | null {
  if (body && typeof body === "object" && "errorCode" in body) {
    const value = (body as { errorCode?: unknown }).errorCode;
    return typeof value === "string" ? value : null;
  }

  return null;
}
