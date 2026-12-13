import type { ReactNode } from "react";

import { cn } from "@/shared/lib/cn";

// Urun yuzeyinin (panel/kesif/platform/hesabim) ORTAK sayfa basligi.
// Marka ipligi: baslik Fraunces serif (font-serif) -> ana sayfayla ayni aile, ama govde
// temiz/hizli shadcn. Her sayfa bunu kullanir -> tutarli hiyerarsi + ritim.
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
        "flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between",
        className
      )}
    >
      <div className="min-w-0 space-y-1.5">
        {eyebrow ? (
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="font-serif text-2xl font-normal tracking-tight text-balance text-foreground sm:text-3xl">
          {title}
        </h1>
        {description ? (
          <p className="max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}
