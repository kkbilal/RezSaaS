import { type ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

/*
  Bos durum (research V13): teal ikon karosu, baslik, tek satir neden ve YALNIZ
  backend aksiyonu varsa tek birincil aksiyon. Stok illustrasyon / sahte veri yok.
  Aksiyonsuz kullanim "rahatlatici" varyanttir (or. bos talep kutusu).
*/
export type EmptyStateProps = {
  icon?: ReactNode;
  title: ReactNode;
  /** @deprecated Use `title` instead */
  text?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
};

export function EmptyState({
  icon,
  text,
  title,
  description,
  action,
  className
}: EmptyStateProps) {
  const displayTitle = title ?? text;

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-4 rounded-lg border border-dashed border-[var(--rs-border)] px-6 py-12 text-center",
        className
      )}
    >
      {icon ? (
        <div
          aria-hidden="true"
          className="flex size-12 items-center justify-center rounded-xl bg-[var(--rs-accent-soft)] text-[var(--rs-accent)] [&_svg:not([class*='size-'])]:size-5"
        >
          {icon}
        </div>
      ) : null}
      <div className="space-y-1.5">
        <h3 className="text-lg font-semibold text-[var(--rs-ink)]">{displayTitle}</h3>
        {description ? (
          <p className="mx-auto max-w-[40ch] text-sm leading-6 text-[var(--rs-muted)]">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}
