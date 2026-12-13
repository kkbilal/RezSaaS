"use client";

import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { routes } from "@/shared/config/routes";
import { TR_PROVINCES } from "@/shared/data/tr-provinces";

import type { PublicBusinessSearchParams } from "../api/public-businesses";
import { useBusinessSuggest } from "../lib/use-business-suggest";

// shadcn Input ile birebir gorunum (Combobox ic input'una uygulanir).
const INPUT_CLASS =
  "h-11 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-xs outline-none transition-[color,box-shadow] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

const PROVINCE_OPTIONS = TR_PROVINCES.map((province) => ({
  value: province,
  label: province
}));

// Keşif arama formu. Native GET (routes.public.discover) -> JS'siz de calisir, filtreleri
// URL'e yazar (paylasilabilir link), sayfayi SSR/indexlenebilir birakir. Sehir alani
// CityCombobox: JS varken 81 il canli filtrelenir ("Ank" -> Ankara); JS yoksa duz metin
// input gibi davranir. (İsletme adi canli suggest'i ve ilce dropdown'u sonraki adim.)
export function DiscoverSearchForm({ params }: { params: PublicBusinessSearchParams }) {
  const businessSuggest = useBusinessSuggest();

  return (
    <form
      action={routes.public.discover}
      className="mt-6 grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto]"
      method="get"
    >
      {params.categoryKey ? (
        <input name="categoryKey" type="hidden" value={params.categoryKey} />
      ) : null}

      <Field htmlFor="discover-searchText" label="İşletme veya hizmet">
        <Combobox
          ariaLabel="İşletme veya hizmet"
          className={INPUT_CLASS}
          defaultValue={params.searchText}
          emptyText="İşletme bulunamadı"
          id="discover-searchText"
          loading={businessSuggest.loading}
          mode="async"
          name="searchText"
          onQueryChange={businessSuggest.onQueryChange}
          options={businessSuggest.options}
          placeholder="İşletme adı yaz..."
        />
      </Field>

      <Field htmlFor="discover-city" label="Şehir">
        <Combobox
          ariaLabel="Şehir"
          className={INPUT_CLASS}
          defaultValue={params.city}
          emptyText="İl bulunamadı"
          id="discover-city"
          mode="static"
          name="city"
          options={PROVINCE_OPTIONS}
          placeholder="İl seç veya yaz"
        />
      </Field>

      <Field htmlFor="discover-district" label="İlçe">
        <Input
          autoComplete="off"
          className="min-h-11"
          defaultValue={params.district}
          id="discover-district"
          name="district"
          placeholder="Kadıköy"
        />
      </Field>

      <Button className="min-h-11 sm:mt-[1.625rem]" type="submit">
        Ara
      </Button>
    </form>
  );
}

function Field({
  children,
  htmlFor,
  label
}: {
  children: React.ReactNode;
  htmlFor: string;
  label: string;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-foreground" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
    </div>
  );
}
