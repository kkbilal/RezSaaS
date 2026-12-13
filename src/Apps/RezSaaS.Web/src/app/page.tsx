import type { Metadata } from "next";

import { HomeShowcase } from "@/components/home-showcase";
import { routes } from "@/shared/config/routes";

// Isletme onboarding'i ELLE yapiliyor (docs/29 K3: "Self-servis isletme kaydi YAPILMAYACAK").
// Bu yuzden isletme CTA'si ancak GERCEK bir iletisim kanali TANIMLIYSA gosterilir.
// Env yoksa CTA hic render EDILMEZ -- var olmayan bir adrese link vermek de cikmaz sokaktir.
const contactEmail = process.env.NEXT_PUBLIC_REZSAAS_CONTACT_EMAIL?.trim();

export const metadata: Metadata = {
  alternates: {
    canonical: routes.public.home
  },
  description:
    "Sana yakın salon, spa, klinik ve stüdyoları keşfet; uygun saati seç, randevu talebini gönder. Randevun işletme onayıyla kesinleşir.",
  title: "Salon, spa ve klinik randevusu"
};

// Server component: metadata + edinim icerigi sunucudan gelir (SEO + no-JS). Editorial Lux
// vitrini ve GSAP sahneleri HomeShowcase (client) icinde; "use client" SSR'i kapatmaz, sadece
// hydrate eder -> ilk HTML yine indexlenebilir. Bkz. home-showcase.tsx bas notu.
//
// PublicHeader BILINCLI olarak yok: masthead (gazete kunyesi) nav'i hero'nun icinde --
// beyaz kutu bar, kagit zeminli editorial acilisi ikiye bolerdi. /kesfet PublicHeader'i
// kullanmaya devam ediyor.
export default function HomePage() {
  return (
    <main className="min-h-screen">
      <HomeShowcase contactEmail={contactEmail} year={new Date().getFullYear()} />
    </main>
  );
}
