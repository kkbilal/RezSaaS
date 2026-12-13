// Turkce-duyarli metin katlama. Backend RezSaaS.BuildingBlocks.Text.TrText.Fold ile
// BIREBIR ayni sonucu vermeli: sehir/ilce combobox'i client'ta bu foldla filtreler,
// backend ayni foldla eslesme yapar -> "sirnak" yazinca "Şırnak" gelir.
//
// Harita: İ,I,ı,i -> i | Ş,ş -> s | Ğ,ğ -> g | Ç,ç -> c | Ö,ö -> o | Ü,ü -> u
// ardindan toLowerCase (kalan A-Z icin). (Backend: Map + ToLowerInvariant.)
const FOLD_MAP: Record<string, string> = {
  İ: "i",
  I: "i",
  ı: "i",
  i: "i",
  Ş: "s",
  ş: "s",
  Ğ: "g",
  ğ: "g",
  Ç: "c",
  ç: "c",
  Ö: "o",
  ö: "o",
  Ü: "u",
  ü: "u"
};

export function foldTr(value: string | null | undefined): string {
  if (!value) return "";
  let out = "";
  for (const ch of value.trim()) {
    out += FOLD_MAP[ch] ?? ch;
  }
  return out.toLowerCase();
}
