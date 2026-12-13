import Link from "next/link";

import { cn } from "@/shared/lib/cn";

// Offset sayfalama gezinme kontrolu. SSR-dostu: sayfalar server component; her sayfa bir
// native <Link href> -> JS'siz de calisir, paylasilabilir URL. `hrefForPage` cagirana ait
// (kendi query param'larini -- tenantId, filtre vb. -- koruyarak href uretir).
//
// Basit-liste sayfalari (tenantlar, musteri randevu gecmisi) icindir. Client-side filtreleyen
// "calisma kumesi" sayfalarina (talep kutusu) uygun DEGILDIR.
export function Pagination({
  className,
  hrefForPage,
  page,
  pageSize,
  totalCount
}: {
  className?: string;
  hrefForPage: (page: number) => string;
  page: number;
  pageSize: number;
  totalCount: number;
}) {
  const totalPages = Math.max(1, Math.ceil(totalCount / Math.max(1, pageSize)));
  const current = Math.min(Math.max(1, page), totalPages);

  // Tek sayfa -> gezinme gerekmez.
  if (totalPages <= 1) return null;

  const rangeStart = (current - 1) * pageSize + 1;
  const rangeEnd = Math.min(current * pageSize, totalCount);
  const pages = pageWindow(current, totalPages);

  return (
    <nav
      aria-label="Sayfalama"
      className={cn(
        "flex flex-col items-center justify-between gap-3 border-t border-border pt-4 sm:flex-row",
        className
      )}
    >
      <p className="text-sm text-muted-foreground">
        {totalCount} kayıttan {rangeStart}–{rangeEnd} arası
      </p>

      <ul className="flex items-center gap-1">
        <Edge disabled={current <= 1} href={hrefForPage(current - 1)} label="Önceki" />
        {pages.map((entry, index) =>
          entry === "…" ? (
            <li
              aria-hidden
              className="px-2 text-sm text-muted-foreground"
              key={`gap-${index}`}
            >
              …
            </li>
          ) : (
            <li key={entry}>
              <Link
                aria-current={entry === current ? "page" : undefined}
                className={cn(
                  "inline-flex h-9 min-w-9 items-center justify-center rounded-md px-2 text-sm font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                  entry === current
                    ? "bg-primary text-primary-foreground"
                    : "border border-border text-foreground hover:bg-muted/60"
                )}
                href={hrefForPage(entry)}
              >
                {entry}
              </Link>
            </li>
          )
        )}
        <Edge disabled={current >= totalPages} href={hrefForPage(current + 1)} label="Sonraki" />
      </ul>
    </nav>
  );
}

function Edge({
  disabled,
  href,
  label
}: {
  disabled: boolean;
  href: string;
  label: string;
}) {
  const classes =
    "inline-flex h-9 items-center justify-center rounded-md border border-border px-3 text-sm font-medium";

  if (disabled) {
    return (
      <li>
        <span
          aria-disabled
          className={cn(classes, "cursor-not-allowed text-muted-foreground opacity-50")}
        >
          {label}
        </span>
      </li>
    );
  }

  return (
    <li>
      <Link
        className={cn(
          classes,
          "text-foreground transition-colors hover:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
        )}
        href={href}
      >
        {label}
      </Link>
    </li>
  );
}

// Pencereli sayfa listesi: 1 … (current-1, current, current+1) … last.
function pageWindow(current: number, total: number): Array<number | "…"> {
  const window = new Set<number>([1, total, current, current - 1, current + 1]);
  const sorted = [...window].filter((page) => page >= 1 && page <= total).sort((a, b) => a - b);

  const result: Array<number | "…"> = [];
  let previous = 0;
  for (const page of sorted) {
    if (page - previous > 1) result.push("…");
    result.push(page);
    previous = page;
  }
  return result;
}
