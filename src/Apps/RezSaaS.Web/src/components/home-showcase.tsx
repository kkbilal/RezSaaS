"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";

import { rosePoint, strokeCurve } from "@/components/home/curves";
import { hasFinePointer, splitChars } from "@/components/home/lux-motion";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { useBusinessSuggest } from "@/features/public-discovery/lib/use-business-suggest";
import { routes } from "@/shared/config/routes";
import { BUSINESS_CATEGORIES, type BusinessCategoryKey } from "@/shared/data/business-categories";
import { TR_PROVINCES } from "@/shared/data/tr-provinces";

// ---------------------------------------------------------------------------
// Ana sayfa (research R07 + V14): tek is = arama. Fraunces masthead (tek italik
// terracotta kelime), beyaz arama karti, gercek akisla birebir 3 adimli "Nasil
// calisir", surec gercegine dayali guven satiri ve kategori kisayollari.
// Sahte metrik/yorum/"yakinda" YOK.
//
// MOTION SOZLESMESI (globals.css .home-anim ile ikiz, research V5):
//   - JS yoksa VEYA prefers-reduced-motion ise `.home-anim` HIC eklenmez; sayfa
//     statik ve tam gorunur.
//   - Yalniz bir kez calisan reveal (opacity + 12px translate). Pin, parallax,
//     scroll-jacking YOK. Lenis yalniz ince isaretcili (mouse) cihazda olusturulur
//     ve unmount'ta yok edilir; GSAP context revert edilir.
//   - Hero arama formu native GET (routes.public.discover) -> JS'siz calisir.
// ---------------------------------------------------------------------------

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

// Turkce etiketlerde CSS uppercase KULLANILMAZ (i/I donusumu); kucuk, aralikli etiket.
const MICRO = "text-xs font-medium tracking-[0.08em]";

// Arama alanlari: Input primitifiyle ayni gorunum (kontrol kenari >= 3:1, teal focus).
const SEARCH_FIELD =
  "h-11 w-full min-w-0 rounded-md border border-input bg-card px-3 text-base text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40";

const PROVINCE_OPTIONS = TR_PROVINCES.map((province) => ({
  value: province,
  label: province
}));

// Kategori aciklamalari: yalniz kesfet filtresinin destekledigi kurasyonlu anahtarlar.
const CATEGORY_DESCRIPTIONS: Record<BusinessCategoryKey, string> = {
  hair: "Saç kesimi, boya, fön ve bakım.",
  beauty: "Cilt bakımı, epilasyon ve güzellik uygulamaları.",
  nail: "Manikür, pedikür, protez ve nail art.",
  lash: "Kaş tasarımı, lifting ve ipek kirpik.",
  spa: "Masaj, spa ve rahatlama seansları.",
  barber: "Erkek saç kesimi, sakal ve tıraş.",
  tattoo: "Dövme ve piercing stüdyoları."
};

// Musterinin akisi urunun GERCEK davranisiyla birebir: talep -> isletme onayi ->
// kesin randevu. "Aninda rezervasyon" YOK.
const STEPS = [
  {
    number: "1",
    title: "Hizmetini ve saatini seç",
    text: "İşletmenin boş saatlerini gör, sana uyan hizmeti ve saati seç."
  },
  {
    number: "2",
    title: "Talebini gönder",
    text: "Talebin işletmeye iletilir. Durumunu hesabından takip edebilirsin."
  },
  {
    number: "3",
    title: "Onaylanınca kesinleşir",
    text: "İşletme talebini onayladığında randevun kesinleşir ve sana haber veririz."
  }
];

function categoryHref(key: BusinessCategoryKey): string {
  return `${routes.public.discover}?${new URLSearchParams({ categoryKey: key }).toString()}`;
}

type HomeShowcaseProps = {
  contactEmail?: string;
  year: number;
};

export function HomeShowcase({ contactEmail, year }: HomeShowcaseProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const ambientCanvasRef = useRef<HTMLCanvasElement>(null);
  const mastheadRef = useRef<HTMLHeadingElement>(null);
  const tickerRef = useRef<HTMLDivElement>(null);
  const businessSuggest = useBusinessSuggest();

  useIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    // Hareket azaltma tercihinde hicbir sey animasyonlanmaz: statik, erisilebilir sayfa.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    gsap.registerPlugin(ScrollTrigger);
    // Gizli baslangic durumlarini ACAR. layout-effect paint'ten once kostugu icin FOUC olmaz.
    root.classList.add("home-anim");

    // Lenis yalniz mouse/trackpad'de: dokunmatikte native scroll korunur.
    let lenis: Lenis | null = null;
    let lenisTick: ((time: number) => void) | null = null;
    if (hasFinePointer()) {
      const instance = new Lenis({ duration: 1.05 });
      instance.on("scroll", ScrollTrigger.update);
      lenisTick = (time: number) => instance.raf(time * 1000);
      gsap.ticker.add(lenisTick);
      gsap.ticker.lagSmoothing(0);
      lenis = instance;
    }

    const styles = getComputedStyle(root);
    const hairline = styles.getPropertyValue("--lux-hairline").trim() || "rgba(28,25,23,.14)";
    const accent = styles.getPropertyValue("--rs-accent").trim() || "#0f5c54";

    const reverts: Array<() => void> = [];

    const ctx = gsap.context(() => {
      // ===== MASTHEAD: harfler maskeden bir kez dogar ==========================
      const heroTl = gsap.timeline({ defaults: { ease: "expo.out" } });
      const masthead = mastheadRef.current;
      if (masthead) {
        const lines = Array.from(masthead.querySelectorAll<HTMLElement>("[data-masthead-line]"));
        const allChars: HTMLElement[] = [];
        for (const line of lines) {
          const split = splitChars(line);
          allChars.push(...split.targets);
          reverts.push(split.revert);
        }
        heroTl.fromTo(
          allChars,
          { yPercent: 110 },
          { yPercent: 0, duration: 0.8, stagger: 0.018 },
          0
        );
      }
      heroTl.fromTo(
        "[data-hero-reveal]",
        { y: 12, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.45, stagger: 0.06, ease: "power3.out" },
        0.2
      );

      // ===== HERO ambient egri: salt dekor, gorunmezken durur ==================
      const ambient = ambientCanvasRef.current;
      if (ambient) {
        const cssSize = ambient.clientWidth || 520;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const px = Math.max(1, Math.round(cssSize * dpr));
        ambient.width = px;
        ambient.height = px;
        const a2d = ambient.getContext("2d");
        const k = 1.618;
        const span = Math.PI * 26;

        const bg = document.createElement("canvas");
        bg.width = px;
        bg.height = px;
        const bctx = bg.getContext("2d");
        if (bctx) {
          strokeCurve(bctx, (t) => rosePoint(t, k), px, {
            color: hairline,
            from: 0,
            to: 1,
            lineWidth: 1,
            samples: 1600,
            span
          });
        }

        let head = 0;
        let inView = true;
        const renderAmbient = () => {
          if (!a2d) return;
          head = (head + 0.0005) % 1;
          a2d.clearRect(0, 0, px, px);
          a2d.drawImage(bg, 0, 0);
          strokeCurve(a2d, (t) => rosePoint(t, k), px, {
            color: accent,
            from: Math.max(0, head - 0.06),
            to: head,
            lineWidth: 2.2,
            samples: 1600,
            span
          });
        };
        renderAmbient();

        const ambientTick = () => {
          if (inView) renderAmbient();
        };
        gsap.ticker.add(ambientTick);
        reverts.push(() => gsap.ticker.remove(ambientTick));

        const io = new IntersectionObserver(([entry]) => {
          inView = entry?.isIntersecting ?? true;
        });
        io.observe(ambient);
        reverts.push(() => io.disconnect());
      }

      // ===== TICKER: dikissiz dongu (aralik ogelerin pr-10'unda), gorunmezken durur
      const ticker = tickerRef.current;
      if (ticker) {
        const tickerTween = gsap.to(ticker, {
          xPercent: -50,
          ease: "none",
          duration: 32,
          repeat: -1
        });
        const io = new IntersectionObserver(([entry]) => {
          if (entry?.isIntersecting) tickerTween.play();
          else tickerTween.pause();
        });
        io.observe(ticker);
        reverts.push(() => io.disconnect());
      }

      // ===== Bir kez calisan reveal + cetvel cizgileri =========================
      const reveals = gsap.utils.toArray<HTMLElement>("[data-reveal]", root);
      if (reveals.length) {
        gsap.set(reveals, { y: 12 });
        ScrollTrigger.batch(reveals, {
          start: "top 88%",
          once: true,
          onEnter: (batch) =>
            gsap.to(batch, {
              y: 0,
              opacity: 1,
              duration: 0.4,
              stagger: 0.06,
              ease: "power3.out",
              overwrite: true
            })
        });
      }

      const lines = gsap.utils.toArray<HTMLElement>("[data-line-draw]", root);
      if (lines.length) {
        ScrollTrigger.batch(lines, {
          start: "top 90%",
          once: true,
          onEnter: (batch) =>
            gsap.to(batch, {
              scaleX: 1,
              duration: 0.6,
              stagger: 0.06,
              ease: "expo.out",
              overwrite: true
            })
        });
      }

      // Fontlar swap ile gec gelirse olculer degisir -> tetikleyicileri tazele.
      if (document.fonts?.ready) {
        void document.fonts.ready.then(() => ScrollTrigger.refresh());
      }
    }, root);

    return () => {
      for (const revert of reverts) revert();
      ctx.revert();
      if (lenisTick) gsap.ticker.remove(lenisTick);
      lenis?.destroy();
      root.classList.remove("home-anim");
    };
  }, []);

  const tickerItems = BUSINESS_CATEGORIES.map((category) => category.label);

  return (
    <div ref={rootRef} className="home-lux">
      {/* ================= HERO =============================================== */}
      <header className="relative flex min-h-[70svh] flex-col overflow-hidden">
        <nav className="lux-hairline flex items-center justify-between border-b px-4 py-3 sm:px-8">
          <Link
            className="lux-serif inline-flex min-h-11 items-center rounded-md text-xl tracking-tight focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
            href={routes.public.home}
          >
            RezSaaS
          </Link>
          <p className={`${MICRO} lux-muted hidden md:block`}>Salon · Spa · Güzellik · Stüdyo</p>
          <div className="flex items-center gap-2">
            <Button asChild className="min-h-11 rounded-full px-4" variant="ghost">
              <Link href={routes.public.discover}>Keşfet</Link>
            </Button>
            <Button asChild className="min-h-11 rounded-full px-5">
              <Link href={routes.auth.login}>Giriş yap</Link>
            </Button>
          </div>
        </nav>

        {/* Ambient egri: salt dekor, ekran okuyucudan gizli */}
        <canvas
          ref={ambientCanvasRef}
          aria-hidden
          className="pointer-events-none absolute top-[6%] right-[-18%] h-[min(80vw,620px)] w-[min(80vw,620px)] opacity-80 sm:right-[0%]"
        />

        <div className="relative mx-auto flex w-full max-w-[1200px] flex-1 flex-col justify-center px-4 py-12 sm:px-8 sm:py-16">
          <p data-hero-reveal className={`${MICRO} lux-muted`}>
            İşletme onaylı randevu platformu
          </p>
          <h1
            ref={mastheadRef}
            className="lux-serif lux-w-light mt-4 text-[clamp(2.75rem,9vw,6.5rem)] leading-[1.02] tracking-[-0.02em]"
          >
            <span data-masthead-line className="block">
              Randevu,
            </span>
            <span data-masthead-line className="block text-highlight italic">
              zarafetle.
            </span>
          </h1>
          <p data-hero-reveal className="lux-muted mt-5 max-w-xl text-base leading-7 sm:text-lg">
            Sana yakın kuaför, berber, güzellik merkezi ve stüdyoları keşfet. Hizmetini seç,
            talebini gönder; randevun işletme onaylayınca kesinleşir.
          </p>

          {/* Arama karti. Native GET form: JS olmadan da calisir; /kesfet query'sini uretir. */}
          <form
            data-hero-reveal
            action={routes.public.discover}
            method="get"
            role="search"
            aria-label="İşletme ara"
            className="mt-8 w-full max-w-3xl rounded-2xl border border-border bg-card p-3 shadow-[var(--rs-shadow-card)] sm:p-4"
          >
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,12rem)_auto] sm:items-end">
              <div className="min-w-0">
                <label
                  className="mb-1.5 block text-sm font-medium text-foreground"
                  htmlFor="home-search-text"
                >
                  İşletme veya hizmet
                </label>
                <Combobox
                  ariaLabel="İşletme veya hizmet"
                  className={SEARCH_FIELD}
                  emptyText="İşletme bulunamadı"
                  id="home-search-text"
                  loading={businessSuggest.loading}
                  mode="async"
                  name="searchText"
                  onQueryChange={businessSuggest.onQueryChange}
                  options={businessSuggest.options}
                  placeholder="Örn. kuaför ya da salon adı"
                />
              </div>
              <div className="min-w-0">
                <label
                  className="mb-1.5 block text-sm font-medium text-foreground"
                  htmlFor="home-search-city"
                >
                  Şehir
                </label>
                <Combobox
                  ariaLabel="Şehir"
                  autoComplete="address-level2"
                  className={SEARCH_FIELD}
                  emptyText="İl bulunamadı"
                  id="home-search-city"
                  mode="static"
                  name="city"
                  options={PROVINCE_OPTIONS}
                  placeholder="İl seç veya yaz"
                />
              </div>
              <Button className="w-full sm:w-auto" size="lg" type="submit">
                <Search aria-hidden="true" />
                İşletme bul
              </Button>
            </div>
          </form>

          {/* Guven satiri: yalniz surec gercekleri (sahte sayi/yorum yok). */}
          <p data-hero-reveal className="lux-muted mt-4 text-sm leading-6">
            Randevun işletme onayıyla kesinleşir · Talebinin durumunu hesabından izlersin ·{" "}
            <Link
              className="font-medium text-[var(--rs-accent)] underline underline-offset-4 hover:text-[var(--rs-accent-strong)]"
              href={routes.public.discover}
            >
              Tüm işletmeleri gör
            </Link>
          </p>
        </div>
      </header>

      {/* ================= TICKER (salt dekor) ================================ */}
      <section aria-hidden className="lux-hairline overflow-hidden border-y py-4">
        <div ref={tickerRef} className="home-marquee-track items-baseline">
          {[...tickerItems, ...tickerItems].map((item, index) => (
            <span key={`${item}-${index}`} className="flex shrink-0 items-baseline pr-10">
              <span className="lux-serif text-xl italic sm:text-2xl">{item}</span>
              <span className="ml-10 inline-block size-1.5 rounded-full bg-highlight/60" />
            </span>
          ))}
        </div>
      </section>

      {/* ================= NASIL CALISIR ====================================== */}
      <section
        aria-labelledby="home-steps-title"
        className="lux-hairline mx-auto w-full max-w-[1200px] border-b px-4 py-16 sm:px-8 sm:py-24"
      >
        <p data-reveal className={`${MICRO} lux-muted`}>
          Nasıl çalışır
        </p>
        <h2
          data-reveal
          id="home-steps-title"
          className="lux-serif lux-w-light mt-3 max-w-2xl text-3xl tracking-tight sm:text-5xl"
        >
          Üç adımda randevun hazır.
        </h2>

        <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
          {STEPS.map((step) => (
            <li key={step.number} data-reveal className="relative">
              <div className="flex items-center gap-4">
                <span
                  aria-hidden
                  className="lux-serif text-5xl leading-none text-[var(--rs-accent)] italic"
                >
                  {step.number}
                </span>
                <span
                  aria-hidden
                  data-line-draw
                  className="h-px flex-1"
                  style={{ background: "var(--lux-hairline)" }}
                />
              </div>
              <h3 className="mt-5 text-lg font-semibold tracking-[-0.01em]">
                <span className="sr-only">{step.number}. adım: </span>
                {step.title}
              </h3>
              <p className="lux-muted mt-2 max-w-sm text-base leading-7">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ================= KATEGORILER ======================================== */}
      <section
        aria-labelledby="home-categories-title"
        className="mx-auto w-full max-w-[1200px] px-4 py-16 sm:px-8 sm:py-24"
      >
        <div className="flex items-baseline justify-between gap-4">
          <h2
            data-reveal
            id="home-categories-title"
            className="lux-serif lux-w-light text-3xl tracking-tight sm:text-5xl"
          >
            Kategoriler
          </h2>
          <Link
            data-reveal
            className="text-sm font-medium text-[var(--rs-accent)] underline-offset-4 hover:underline"
            href={routes.public.discover}
          >
            Tümünü keşfet
          </Link>
        </div>

        <ul className="mt-10">
          {BUSINESS_CATEGORIES.map((category, index) => (
            <li key={category.key} className="group relative">
              <span
                aria-hidden
                data-line-draw
                className="absolute inset-x-0 top-0 h-px origin-left"
                style={{ background: "var(--lux-hairline)" }}
              />
              <Link
                data-reveal
                href={categoryHref(category.key)}
                className="flex flex-col gap-1 rounded-md py-6 focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none sm:flex-row sm:items-baseline sm:gap-8"
              >
                <span className="lux-muted rs-num text-sm sm:w-10">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3 className="lux-serif lux-w-normal flex-1 text-3xl tracking-tight transition-[color,transform] duration-[var(--rs-duration-base)] ease-[var(--rs-ease-out)] group-hover:translate-x-1 group-hover:text-[var(--rs-accent)] sm:text-4xl">
                  {category.label}
                </h3>
                <p className="lux-muted text-sm leading-6 sm:max-w-[18rem] sm:text-right">
                  {CATEGORY_DESCRIPTIONS[category.key]}
                </p>
              </Link>
            </li>
          ))}
          <li aria-hidden className="lux-hairline block border-t" />
        </ul>
      </section>

      {/* ================= ISLETME CTA (yalniz gercek kanal varsa) ============ */}
      {contactEmail ? (
        <section className="px-4 py-20 sm:px-8 sm:py-28" style={{ background: "var(--lux-paper-strong)" }}>
          <div className="mx-auto w-full max-w-[1200px]">
            <p data-reveal className={`${MICRO} lux-muted`}>
              İşletmeler için
            </p>
            <h2
              data-reveal
              className="lux-serif lux-w-light mt-4 max-w-3xl text-3xl leading-tight tracking-tight text-balance sm:text-5xl"
            >
              İşletmeni RezSaaS&apos;a birlikte taşıyalım.
            </h2>
            <p data-reveal className="lux-muted mt-5 max-w-xl text-base leading-7">
              Kurulumu seninle birlikte biz yapıyoruz: şubelerini, hizmetlerini ve personelini
              tanımlayıp hesabını açıyoruz. Bize yaz, dönelim.
            </p>
            <Button asChild data-reveal className="mt-8 rounded-full px-7" size="lg">
              <a href={`mailto:${contactEmail}`}>Bize ulaş</a>
            </Button>
          </div>
        </section>
      ) : null}

      {/* ================= FOOTER (derin yesil, krem metin) =================== */}
      <footer
        className="overflow-hidden"
        style={
          {
            background: "var(--rs-accent-strong)",
            color: "#f4f0ea",
            "--lux-hairline": "rgba(244, 240, 234, 0.22)"
          } as CSSProperties
        }
      >
        <div className="mx-auto flex w-full max-w-[1200px] flex-col items-start justify-between gap-4 px-4 py-8 sm:flex-row sm:items-center sm:px-8">
          <p className="text-sm opacity-85">© {year} RezSaaS</p>
          <div className="flex items-center gap-6 text-sm font-medium">
            <Link className="underline-offset-4 hover:underline" href={routes.public.discover}>
              Keşfet
            </Link>
            <Link className="underline-offset-4 hover:underline" href={routes.auth.login}>
              Giriş yap
            </Link>
          </div>
        </div>
        {/* Kapanis imzasi: taban cizgisinde kirpilmis kontur wordmark */}
        <p
          aria-hidden
          className="lux-serif lux-outline -mb-[6vw] text-center text-[20vw] leading-none select-none"
        >
          RezSaaS
        </p>
      </footer>
    </div>
  );
}
