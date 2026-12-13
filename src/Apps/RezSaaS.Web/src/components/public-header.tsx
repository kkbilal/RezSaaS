import Link from "next/link";

import { Button } from "@/components/ui/button";
import { PublicHeaderAccount } from "@/features/public-discovery/components/public-header-account";
import { routes } from "@/shared/config/routes";

// Public yuzeyin ortak basligi: / ve /kesfet bunu paylasir.
//
// Neden SERVER component (eski shared/ui/public-navbar.tsx client'ti):
// - Public sayfalar urunun edinim kanali; SSR/indexlenebilir kalmali. Scroll dinleyen
//   bir "use client" navbar, sayfanin en ustundeki bloku gereksizce client'a tasiyordu.
// - Tek state'i scroll-blur ve mobil menuydu. Blur/glass zaten light-first kararinda
//   (docs/29) yasak; menu ise 2 linke indi -> state'e gerek kalmadi.
//
// Neden "Isletmeler icin" linki YOK: arkasinda self-servis isletme kaydi yok (docs/29 K3).
// Bkz. app/page.tsx icindeki uzun gerekce.
//
// NOT: Bu bir SAYFA govdesi degil, ORTAK NAVBAR. Bu yuzden PageHeader burada kullanilmaz;
// urun yuzeyinin marka ipligi (serif wordmark) panel-shell ile hizali tutulur -- kucuk
// "R" marka isareti + Fraunces serif wordmark. Govde/aksiyonlar temiz shadcn (sans).
export function PublicHeader() {
  return (
    <header className="border-b border-border bg-background">
      <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-x-4 px-4 py-2 sm:px-6">
        <Link
          className="flex min-h-11 items-center gap-2 rounded-md focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          href={routes.public.home}
        >
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary font-serif text-sm text-primary-foreground">
            R
          </span>
          <span className="font-serif text-lg tracking-tight text-foreground">
            RezSaaS
          </span>
        </Link>

        <nav className="flex max-w-full flex-wrap items-center gap-1 sm:gap-2">
          <Button asChild className="min-h-11 px-3 sm:px-4" variant="ghost">
            <Link href={routes.public.discover}>Keşfet</Link>
          </Button>
          {/* Session-aware part is a client island: the header itself stays static/SSR and
              the personalized links are never cached across users. */}
          <PublicHeaderAccount />
        </nav>
      </div>
    </header>
  );
}
