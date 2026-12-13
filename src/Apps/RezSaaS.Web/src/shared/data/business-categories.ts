// Curated business category list. Business.CategoryKey is free text in the backend,
// but public discovery filters by it, so the UI offers this single curated list.
export const BUSINESS_CATEGORIES = [
  { key: "hair", label: "Kuaför / Berber" },
  { key: "beauty", label: "Güzellik merkezi" },
  { key: "nail", label: "Tırnak / Nail" },
  { key: "lash", label: "Kaş / Kirpik" },
  { key: "spa", label: "Spa / Masaj" },
  { key: "barber", label: "Erkek kuaförü" },
  { key: "tattoo", label: "Dövme / Piercing" }
] as const;

export type BusinessCategoryKey = (typeof BUSINESS_CATEGORIES)[number]["key"];

export const BUSINESS_CATEGORY_FALLBACK_LABEL = "Diğer";

const labelsByKey = new Map<string, string>(
  BUSINESS_CATEGORIES.map((category) => [category.key, category.label])
);

/** Returns the Turkish label for a category key; never returns the raw key. */
export function getBusinessCategoryLabel(key: string | null | undefined): string {
  if (!key) {
    return BUSINESS_CATEGORY_FALLBACK_LABEL;
  }

  return labelsByKey.get(key.trim().toLowerCase()) ?? BUSINESS_CATEGORY_FALLBACK_LABEL;
}

export function isBusinessCategoryKey(key: string | null | undefined): key is BusinessCategoryKey {
  return !!key && labelsByKey.has(key);
}

const slugLikePattern = /^[a-z0-9_-]+$/;

/**
 * Service category text is free text typed by the business ("Saç", "Bakım"). Known business
 * keys map to their Turkish label; other technical slugs ("hair") are hidden (null) so a raw
 * English key never reaches the customer.
 */
export function getServiceCategoryLabel(value: string | null | undefined): string | null {
  const text = value?.trim();

  if (!text) {
    return null;
  }

  if (labelsByKey.has(text.toLowerCase())) {
    return labelsByKey.get(text.toLowerCase()) ?? null;
  }

  return slugLikePattern.test(text) ? null : text;
}
