"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

import { cn } from "@/shared/lib/cn";
import { foldTr } from "@/shared/lib/tr-text";

export type ComboboxOption = {
  value: string;
  label: string;
  hint?: string;
};

type ComboboxProps = {
  id: string;
  name: string;
  ariaLabel: string;
  defaultValue?: string;
  placeholder?: string;
  options: ComboboxOption[];
  /**
   * static: bileşen options'i foldTr ile kendi filtreler (TR il listesi gibi).
   * async: parent zaten sonuç getirdi; filtre yapma, olduğu gibi göster + onQueryChange bildir.
   */
  mode: "static" | "async";
  onQueryChange?: (query: string) => void;
  loading?: boolean;
  minChars?: number;
  emptyText?: string;
  className?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  autoComplete?: string;
};

// Erisilebilir combobox. KRITIK: icteki alan GERCEK bir <input name>; JS yoksa duz metin
// input gibi calisir ve native GET formu gonderilir (SSR/no-JS korunur). JS varken foldTr
// ile filtrelenen (statik) veya debounce'lu getirilen (async) bir liste acilir.
// ARIA: role=combobox + aria-expanded + aria-activedescendant + role=listbox/option.
export function Combobox({
  id,
  name,
  ariaLabel,
  defaultValue = "",
  placeholder,
  options,
  mode,
  onQueryChange,
  loading = false,
  minChars = mode === "async" ? 2 : 1,
  emptyText = "Sonuç yok",
  className,
  inputMode,
  autoComplete = "off"
}: ComboboxProps) {
  const [query, setQuery] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const filtered = useMemo(() => {
    if (mode === "async") return options;
    const folded = foldTr(query);
    if (folded.length === 0) return options;
    // Once "baslayan", sonra "iceren" -> "ank" once Ankara, sonra Cankiri.
    const starts: ComboboxOption[] = [];
    const contains: ComboboxOption[] = [];
    for (const option of options) {
      const key = foldTr(option.label);
      if (key.startsWith(folded)) starts.push(option);
      else if (key.includes(folded)) contains.push(option);
    }
    return [...starts, ...contains];
  }, [mode, options, query]);

  const canOpen = query.trim().length >= minChars;
  const showList = open && canOpen && (loading || filtered.length > 0 || Boolean(emptyText));

  useEffect(() => {
    if (!showList) return;
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [showList]);

  function commit(value: string) {
    setQuery(value);
    setOpen(false);
    setActiveIndex(-1);
    onQueryChange?.(value);
  }

  function onChange(value: string) {
    setQuery(value);
    setActiveIndex(-1);
    setOpen(true);
    onQueryChange?.(value);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => Math.min(index + 1, filtered.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      // Aktif oge secili -> onu al (form GONDERME). Degilse: native submit gecsin.
      if (showList && activeIndex >= 0 && filtered[activeIndex]) {
        event.preventDefault();
        commit(filtered[activeIndex]!.value);
      }
    } else if (event.key === "Escape") {
      if (showList) {
        event.preventDefault();
        setOpen(false);
      }
    }
  }

  const activeId = activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined;

  return (
    <div ref={rootRef} className="relative">
      <input
        aria-activedescendant={activeId}
        aria-autocomplete="list"
        aria-controls={showList ? listboxId : undefined}
        aria-expanded={showList}
        aria-label={ariaLabel}
        autoComplete={autoComplete}
        className={className}
        id={id}
        inputMode={inputMode}
        name={name}
        onChange={(event) => onChange(event.target.value)}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        role="combobox"
        type="text"
        value={query}
      />

      {showList ? (
        <ul
          className="absolute z-50 mt-1 max-h-64 w-full overflow-auto rounded-md border border-border bg-popover p-1 text-sm text-popover-foreground shadow-md"
          id={listboxId}
          role="listbox"
        >
          {loading ? (
            <li className="px-2 py-3 text-center text-muted-foreground" role="presentation">
              Aranıyor…
            </li>
          ) : filtered.length === 0 ? (
            <li className="px-2 py-3 text-center text-muted-foreground" role="presentation">
              {emptyText}
            </li>
          ) : (
            filtered.map((option, index) => (
              <li
                aria-selected={index === activeIndex}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-sm px-2 py-1.5",
                  index === activeIndex
                    ? "bg-accent text-accent-foreground"
                    : "hover:bg-accent/60"
                )}
                id={`${listboxId}-opt-${index}`}
                key={option.value}
                // mousedown default'unu engelle -> input blur olup liste kapanmadan onClick calisir.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => commit(option.value)}
                onMouseEnter={() => setActiveIndex(index)}
                role="option"
              >
                <span className="truncate">{option.label}</span>
                {option.hint ? (
                  <span className="shrink-0 text-xs text-muted-foreground">{option.hint}</span>
                ) : null}
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
