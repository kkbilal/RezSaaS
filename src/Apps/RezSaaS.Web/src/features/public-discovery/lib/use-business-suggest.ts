"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getBusinessCategoryLabel } from "@/shared/data/business-categories";

import type { ComboboxOption } from "@/components/ui/combobox";
import { apiClient } from "@/shared/api/client";

// Isletme adi canli aramasi (typeahead). Performans korumalari:
// - 300ms debounce (rate limit 60/dk-IP, sert 429 -> tus basina cagirma).
// - min 2 karakter (kisa sorgu cok genis).
// - AbortController: onceki istek iptal, yalniz son yanit uygulanir (yaris yok).
const DEBOUNCE_MS = 300;
const MIN_CHARS = 2;

export function useBusinessSuggest() {
  const [options, setOptions] = useState<ComboboxOption[]>([]);
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      abortRef.current?.abort();
    },
    []
  );

  const onQueryChange = useCallback((query: string) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    abortRef.current?.abort();

    const q = query.trim();
    if (q.length < MIN_CHARS) {
      setOptions([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    timerRef.current = setTimeout(async () => {
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const { data } = await apiClient.GET("/api/public/businesses/suggest", {
          params: { query: { q, take: 8 } },
          signal: controller.signal
        });
        // Generated tip alanlari nullable verebilir; adi olmayan oneriyi ele.
        const items: ComboboxOption[] = [];
        for (const business of data ?? []) {
          if (!business.displayName) continue;
          items.push({
            value: business.displayName,
            label: business.displayName,
            hint: business.categoryKey
              ? getBusinessCategoryLabel(business.categoryKey)
              : undefined
          });
        }
        setOptions(items);
      } catch {
        // Abort veya ag hatasi -> onceki oneriler kalir; sessiz gec (typeahead kritik degil).
      } finally {
        setLoading(false);
      }
    }, DEBOUNCE_MS);
  }, []);

  return { loading, onQueryChange, options };
}
