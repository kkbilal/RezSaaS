// Price formatting for the Turkish UI. Fractions are kept and always shown with two digits
// (650,50 never becomes 650,5 or 651); whole amounts stay compact (₺750, not ₺750,00).
export function formatMoney(
  amount: number | null | undefined,
  currencyCode?: string | null,
  emptyLabel = "Fiyat bilgisi yok"
): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return emptyLabel;
  }

  const currency = currencyCode?.trim() || "TRY";
  // Kurus hassasiyetinde yuvarlanmis tutar tam sayiysa kesir gosterilmez; degilse 2 hane.
  const fractionDigits = Number.isInteger(Math.round(amount * 100) / 100) ? 0 : 2;

  try {
    return new Intl.NumberFormat("tr-TR", {
      currency,
      maximumFractionDigits: fractionDigits,
      minimumFractionDigits: fractionDigits,
      style: "currency"
    }).format(amount);
  } catch {
    return `${amount.toLocaleString("tr-TR", {
      maximumFractionDigits: fractionDigits,
      minimumFractionDigits: fractionDigits
    })} ${currency}`;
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
