import type { Metadata, Viewport } from "next";
import { Fraunces, Inter, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";

import "./globals.css";

// Fontlar next/font ile SELF-HOST edilir (build aninda indirilip bundle'a girer).
// Eskiden globals.css satir 1'de harici bir Google Fonts @import'u vardi:
// render-blocking'di (LCP <= 2.5s hedefiyle celisiyor) ve her ziyaretcinin IP'sini
// Google'a sizdiriyordu (KVKK acisindan gereksiz bir ucuncu taraf aktarimi).
const inter = Inter({
  display: "swap",
  subsets: ["latin", "latin-ext"], // latin-ext: Turkce karakterler (ş, ğ, ı, ö, ü, ç)
  variable: "--rs-font-sans-src"
});

const jakarta = Plus_Jakarta_Sans({
  display: "swap",
  subsets: ["latin", "latin-ext"],
  variable: "--rs-font-display-src"
});

// Editorial Lux: Fraunces = optik boyutlu editorial serif. SADECE ana sayfa (koz)
// basliklari icin (font-serif utility). Degisken font -> weight verilmez; italic
// aksi editorial vurgu kelimeler icin yuklenir. next/font ile self-host (harici
// Google Fonts @import'u YASAK -- render-blocking + KVKK; sozlesme testi de assert eder).
const fraunces = Fraunces({
  display: "swap",
  style: ["normal", "italic"],
  subsets: ["latin", "latin-ext"],
  variable: "--rs-font-serif-src"
});

export const metadata: Metadata = {
  description:
    "RezSaaS; salon, spa, klinik ve stüdyo ekipleri için onaylı rezervasyon ve operasyon platformu.",
  title: {
    default: "RezSaaS",
    template: "%s | RezSaaS"
  }
};

// Tema zorunlu acik (dark henuz dogrulanmadi): tarayici UI'si da acik boyanir.
export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#faf8f5"
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html
      className={`${inter.variable} ${jakarta.variable} ${fraunces.variable}`}
      data-scroll-behavior="smooth"
      lang="tr"
      suppressHydrationWarning
    >
      <body>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
