import type { ReactNode } from "react";

import { cn } from "@/shared/lib/cn";

// Urun yuzeyinin (panel/kesif/platform/hesabim) ORTAK sayfa basligi.
// Anatomi (research V10): kucuk ust etiket, Plus Jakarta Sans 600 baslik (28-36px),
// tek satir aciklama, sagda tek birincil aksiyon. Fraunces serif YALNIZ ana sayfa
// hero/editorial vurgusu icindir; urun yuzeyleri yogun ve sakin kalir.
//
// eyebrow: kucuk ust etiket ( or. "İşletme paneli"), title: serif baslik,
// description: kisa aciklama, actions: sag ust birincil aksiyon(lar).
export function PageHeader({
  actions,
  className,
  description,
  eyebrow,
  title
}: {
  actions?: ReactNode;
  className?: string;
  description?: ReactNode;
  eyebrow?: ReactNode;
  title: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between",
        className
      )}
    >
      <div className="min-w-0 space-y-1.5">
        {eyebrow ? (
          <p className="text-xs font-medium tracking-wide text-muted-foreground">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="font-display text-[1.75rem] leading-[2.125rem] font-semibold tracking-[-0.01em] text-balance text-foreground lg:text-4xl lg:leading-10">
          {title}
        </h1>
        {description ? (
          <p className="max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex w-full shrink-0 flex-wrap items-center gap-2 *:max-sm:flex-1 sm:w-auto">
          {actions}
        </div>
      ) : null}
    </div>
  );
}
