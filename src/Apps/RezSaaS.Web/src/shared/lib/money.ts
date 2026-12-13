// Price formatting for the Turkish UI. Fractions are kept (450,50 must never become 451)
// but whole amounts stay compact (₺400, not ₺400,00).
export function formatMoney(
  amount: number | null | undefined,
  currencyCode?: string | null,
  emptyLabel = "Fiyat bilgisi yok"
): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return emptyLabel;
  }

  const currency = currencyCode?.trim() || "TRY";

  try {
    return new Intl.NumberFormat("tr-TR", {
      currency,
      maximumFractionDigits: 2,
      minimumFractionDigits: 0,
      style: "currency"
    }).format(amount);
  } catch {
    return `${amount.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} ${currency}`;
  }
}

// "1 sa 15 dk" / "45 dk" style duration label.
export function formatDurationMinutes(minutes: number | null | undefined): string {
  const total = Math.max(0, Math.round(minutes ?? 0));
  const hours = Math.floor(total / 60);
  const rest = total % 60;

  if (hours === 0) {
    return `${rest} dk`;
  }

  return rest === 0 ? `${hours} sa` : `${hours} sa ${rest} dk`;
}
