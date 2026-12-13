"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef } from "react";

import { lissajousPoint, rosePoint, strokeCurve } from "@/components/home/curves";
import { hasFinePointer, splitChars, splitWords } from "@/components/home/lux-motion";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { useBusinessSuggest } from "@/features/public-discovery/lib/use-business-suggest";
import { routes } from "@/shared/config/routes";
import { TR_PROVINCES } from "@/shared/data/tr-provinces";

// ---------------------------------------------------------------------------
// Ana sayfa = "koz". Editorial Lux v2: dev tipografik masthead, kagit dokusu,
// cetvel cizgileri, matematik-egrisi imzasi (acilis + hero ambient), Lenis
// smooth scroll ve GSAP ScrollTrigger sahneleri.
//
// TASARIM SOZLESMESI (globals.css .home-anim ile ikiz):
//   - JS yoksa VEYA prefers-reduced-motion ise -> `.home-anim` HIC eklenmez;
//     acilis katmani display:none kalir, sayfa statik/erisilebilir akista.
//   - Hero arama formu native GET (routes.public.discover) -> JS'siz calisir.
//   - Bolucu (lux-motion.ts) GSAP SplitText'i (ucretli) DEGIL; bolunen basliklarda
//     tam metin gorunmez sr-only ikizde kalir -> ekran okuyucu tek parca okur.
// ---------------------------------------------------------------------------

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

const INTRO_SEEN_KEY = "rs-intro-2026";
const MICRO = "text-[11px] font-medium uppercase tracking-[0.3em]";

const PROVINCE_OPTIONS = TR_PROVINCES.map((province) => ({
  value: province,
  label: province
}));

const TICKER_ITEMS = [
  "Kuaför",
  "Berber",
  "Tırnak",
  "Cilt Bakımı",
  "Masaj & Spa",
  "Kaş & Kirpik",
  "Makyaj",
  "Saç Tasarımı",
  "Dövme & Piercing",
  "Wellness"
];

// Musterinin akisi urunun GERCEK davranisiyla birebir: talep -> isletme onayi ->
// kesin randevu. "Aninda rezervasyon" YOK; slot talebi takvimi bloklamaz.
const STEPS = [
  {
    ghost: "01",
    title: "Ara",
    text: "Şehir, ilçe veya işletme adıyla sana yakın salon, spa, klinik ve stüdyoları bul."
  },
  {
    ghost: "02",
    title: "Saatini seç",
    text: "İşletmenin takvimindeki boş saatleri gör, sana uyanı seç ve talebini gönder."
  },
  {
    ghost: "03",
    title: "Onayla kesinleşsin",
    text: "Talebin işletmeye düşer. Yetkili onayladığında randevun kesinleşir ve haberin olur."
  }
];

const CATEGORIES = [
  { title: "Kuaför & Berber", text: "Saç kesimi, sakal tıraşı, renklendirme ve bakım." },
  { title: "Tırnak & Güzellik", text: "Manikür, pedikür, protez ve nail art." },
  { title: "Cilt & Bakım", text: "Cilt bakımı, epilasyon, dermokozmetik uygulamalar." },
  { title: "Masaj & Spa", text: "Terapi, aromaterapi ve wellness seansları." },
  { title: "Kaş & Kirpik", text: "Lifting, laminasyon ve ipek kirpik." },
  { title: "Makyaj & Stüdyo", text: "Gelin, özel gün ve profesyonel makyaj." }
];

// Her dikey, hero formuyla AYNI sozlesmeyi (searchText query) kullanan GERCEK bir
// derin baglantiya gider -> tiklayan kullanici filtreli /kesfet'e duser.
function categoryHref(title: string): string {
  return `${routes.public.discover}?searchText=${encodeURIComponent(title)}`;
}

type HomeShowcaseProps = {
  contactEmail?: string;
  year: number;
};

export function HomeShowcase({ contactEmail, year }: HomeShowcaseProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const loaderCanvasRef = useRef<HTMLCanvasElement>(null);
  const loaderCountRef = useRef<HTMLSpanElement>(null);
  const ambientCanvasRef = useRef<HTMLCanvasElement>(null);
  const mastheadRef = useRef<HTMLHeadingElement>(null);
  const stepsTrackRef = useRef<HTMLElement>(null);
  const quoteRef = useRef<HTMLParagraphElement>(null);
  const tickerRef = useRef<HTMLDivElement>(null);
  const magneticRef = useRef<HTMLDivElement>(null);
  const businessSuggest = useBusinessSuggest();

  useIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    // Motion tercihi kapaliysa hicbir sey animasyonlanmaz: statik, erisilebilir sayfa.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    gsap.registerPlugin(ScrollTrigger);
    // Gizli baslangic durumlarini ACAR. layout-effect paint'ten once kostugu icin
    // FOUC olmaz; React yonetmedigi icin hydration uyusmazligi da olmaz.
    root.classList.add("home-anim");

    // --- Lenis: scroll'un "video gibi" akmasinin asil kaynagi -----------------
    const lenis = new Lenis({ duration: 1.15 });
    lenis.on("scroll", ScrollTrigger.update);
    const lenisTick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(lenisTick);
    gsap.ticker.lagSmoothing(0);

    const styles = getComputedStyle(root);
    const ink = styles.getPropertyValue("--lux-ink").trim() || "#191714";
    const hairline = styles.getPropertyValue("--lux-hairline").trim() || "rgba(0,0,0,.16)";
    const accent = styles.getPropertyValue("--rs-accent").trim() || "#4f46e5";

    // gsap.context DISINDA temizlenmesi gereken kaynaklar (split DOM, ticker fn'leri,
    // IntersectionObserver'lar, event listener'lar) burada toplanir.
    const reverts: Array<() => void> = [];

    const ctx = gsap.context(() => {
      // ===== MASTHEAD: harfler maskeden dogar =================================
      const masthead = mastheadRef.current;
      const heroTl = gsap.timeline({ paused: true, defaults: { ease: "expo.out" } });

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
          { yPercent: 112, rotate: 6 },
          { yPercent: 0, rotate: 0, duration: 1.25, stagger: 0.028 },
          0
        );
      }

      heroTl.fromTo(
        "[data-hero-reveal]",
        { y: 26, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.9, stagger: 0.07 },
        0.45
      );

      // ===== ACILIS: Lissajous cizimi -> perde yukari -> masthead ==============
      const loader = root.querySelector<HTMLElement>(".home-loader");
      const loaderCanvas = loaderCanvasRef.current;
      const content = contentRef.current;
      const skipIntro = window.sessionStorage.getItem(INTRO_SEEN_KEY) === "1";

      if (loader && loaderCanvas && !skipIntro) {
        lenis.stop();
        // Perde acikken ALTTAKI icerik klavye/SR icin erisilemez olmali (odak tuzagi
        // + gorunmez focus). inert hem odagi hem SR'i perdeyle hizalar.
        content?.setAttribute("inert", "");

        const size = 200 * Math.min(window.devicePixelRatio || 1, 2);
        loaderCanvas.width = size;
        loaderCanvas.height = size;
        const c2d = loaderCanvas.getContext("2d");
        const progress = { p: 0 };

        gsap
          .timeline({
            onComplete: () => {
              lenis.start();
              content?.removeAttribute("inert");
              gsap.set(loader, { display: "none" });
              // Bayrak intro GERCEKTEN bittiginde yazilir. Boylece StrictMode'un
              // ilk (revert edilen) mount'u bayragi TUKETMEZ -> dev'de intro gorunur.
              window.sessionStorage.setItem(INTRO_SEEN_KEY, "1");
            }
          })
          .to(progress, {
            p: 1,
            duration: 1.5,
            ease: "power2.inOut",
            onUpdate: () => {
              if (loaderCountRef.current) {
                loaderCountRef.current.textContent = String(
                  Math.round(progress.p * 100)
                ).padStart(3, "0");
              }
              if (!c2d) return;
              c2d.clearRect(0, 0, size, size);
              strokeCurve(c2d, (t) => lissajousPoint(t), size, {
                color: ink,
                from: 0,
                to: progress.p,
                lineWidth: Math.max(1.5, size / 130),
                samples: 700,
                span: Math.PI * 2
              });
            }
          })
          .to(loader, { yPercent: -100, duration: 0.9, ease: "expo.inOut" }, "+=0.15")
          .add(() => heroTl.play(), "<+0.35");
      } else {
        if (loader) gsap.set(loader, { display: "none" });
        heroTl.play(0.1);
      }

      // ===== HERO ambient: sonsuza kapanmayan gul egrisi =======================
      // Perf: statik arka egri BIR KEZ offscreen'e cizilir, her frame drawImage ile
      // blit'lenir; yalniz hareketli "head" segmenti stroke edilir. Tek rAF kaynagi
      // (gsap.ticker) -> Lenis ile senkron. Gorunmezken ticker'dan cikar (bos donmez).
      const ambient = ambientCanvasRef.current;
      if (ambient) {
        const cssSize = ambient.clientWidth || 520;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const px = Math.max(1, Math.round(cssSize * dpr));
        ambient.width = px;
        ambient.height = px;
        const a2d = ambient.getContext("2d");
        const k = 1.618; // altin oran -> egri hicbir zaman kapanmaz, surekli "yeni"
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
          head = (head + 0.0006) % 1;
          a2d.clearRect(0, 0, px, px);
          a2d.drawImage(bg, 0, 0);
          const tail = Math.max(0, head - 0.06);
          strokeCurve(a2d, (t) => rosePoint(t, k), px, {
            color: accent,
            from: tail,
            to: head,
            lineWidth: 2.4,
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

        gsap.to(ambient, {
          yPercent: 24,
          ease: "none",
          scrollTrigger: { trigger: ambient, start: "top top", end: "bottom top", scrub: true }
        });
      }

      // ===== TICKER (gorunmezken durur; dikissiz dongu) ========================
      const ticker = tickerRef.current;
      if (ticker) {
        // Aralik konteyner gap'inde DEGIL her ogenin pr-10'unda -> -50% tam olarak
        // ikinci kopyanin basina denk gelir, her turda 20px ziplama olmaz.
        const tickerTween = gsap.to(ticker, {
          xPercent: -50,
          ease: "none",
          duration: 26,
          repeat: -1
        });
        const io = new IntersectionObserver(([entry]) => {
          if (entry?.isIntersecting) tickerTween.play();
          else tickerTween.pause();
        });
        io.observe(ticker);
        reverts.push(() => io.disconnect());
      }

      // ===== "NASIL CALISIR": sticky pin + scrub, SUREKLI hareket ==============
      // Onceki surumde 340vh'nin ~%45'i "olu"ydu. Simdi: her panel/ghost tum sahne
      // boyunca hafif drift/rotate alir (asla tam donmaz) + gecisler daha uzun ve
      // giris/cikis easing'i asimetrik (power2.in <-> power2.out).
      const track = stepsTrackRef.current;
      const panels = gsap.utils.toArray<HTMLElement>(".home-step-panel", root);
      const ghosts = gsap.utils.toArray<HTMLElement>(".home-step-ghost", root);
      if (track && panels.length > 1) {
        const total = panels.length;
        const tl = gsap.timeline({
          scrollTrigger: { trigger: track, start: "top top", end: "bottom bottom", scrub: 0.7 }
        });

        tl.to(".home-step-fill", { scaleX: 1, ease: "none", duration: total }, 0);

        panels.forEach((panel, i) => {
          // Surekli dikey drift (gorunur pencerede daima mikro-hareket)
          tl.fromTo(panel, { yPercent: 7 }, { yPercent: -7, ease: "none", duration: total }, 0);
          if (i > 0) {
            tl.fromTo(
              panel,
              { autoAlpha: 0 },
              { autoAlpha: 1, duration: 0.85, ease: "power2.out" },
              i - 0.4
            );
          }
          if (i < total - 1) {
            tl.to(panel, { autoAlpha: 0, duration: 0.85, ease: "power2.in" }, i + 0.6);
          }
        });

        ghosts.forEach((ghost, i) => {
          tl.fromTo(ghost, { rotate: -3 }, { rotate: 3, ease: "none", duration: total }, 0);
          if (i > 0) {
            tl.fromTo(
              ghost,
              { autoAlpha: 0, scale: 0.9 },
              { autoAlpha: 1, scale: 1, duration: 0.85, ease: "power2.out" },
              i - 0.4
            );
          }
          if (i < total - 1) {
            tl.to(ghost, { autoAlpha: 0, scale: 1.1, duration: 0.85, ease: "power2.in" }, i + 0.6);
          }
        });
      }

      // ===== MANIFESTO: kaydirdikca murekkeplenen kelimeler ====================
      const quote = quoteRef.current;
      if (quote) {
        const split = splitWords(quote);
        reverts.push(split.revert);
        gsap.to(split.targets, {
          opacity: 1,
          stagger: 0.06,
          ease: "none",
          scrollTrigger: { trigger: quote, start: "top 78%", end: "top 26%", scrub: true }
        });
      }

      // ===== Genel reveal + cetvel cizgileri ===================================
      const reveals = gsap.utils.toArray<HTMLElement>("[data-reveal]", root);
      if (reveals.length) {
        gsap.set(reveals, { y: 28 });
        ScrollTrigger.batch(reveals, {
          start: "top 86%",
          onEnter: (batch) =>
            gsap.to(batch, {
              y: 0,
              opacity: 1,
              duration: 0.9,
              stagger: 0.08,
              ease: "power3.out",
              overwrite: true
            })
        });
      }

      const lines = gsap.utils.toArray<HTMLElement>("[data-line-draw]", root);
      if (lines.length) {
        ScrollTrigger.batch(lines, {
          start: "top 90%",
          onEnter: (batch) =>
            gsap.to(batch, {
              scaleX: 1,
              duration: 1.1,
              stagger: 0.08,
              ease: "expo.out",
              overwrite: true
            })
        });
      }

      // ===== Manyetik CTA (yalniz mouse) =======================================
      const magnetic = magneticRef.current;
      if (magnetic && hasFinePointer()) {
        const xTo = gsap.quickTo(magnetic, "x", { duration: 0.4, ease: "power3.out" });
        const yTo = gsap.quickTo(magnetic, "y", { duration: 0.4, ease: "power3.out" });
        const onMove = (event: PointerEvent) => {
          const rect = magnetic.getBoundingClientRect();
          xTo((event.clientX - rect.left - rect.width / 2) * 0.25);
          yTo((event.clientY - rect.top - rect.height / 2) * 0.35);
        };
        const onLeave = () => {
          xTo(0);
          yTo(0);
        };
        magnetic.addEventListener("pointermove", onMove);
        magnetic.addEventListener("pointerleave", onLeave);
        reverts.push(() => {
          magnetic.removeEventListener("pointermove", onMove);
          magnetic.removeEventListener("pointerleave", onLeave);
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
      gsap.ticker.remove(lenisTick);
      lenis.destroy();
      contentRef.current?.removeAttribute("inert");
      root.classList.remove("home-anim");
    };
  }, []);

  return (
    <div ref={rootRef} className="home-lux home-grain">
      {/* ================= ACILIS (yalniz JS+motion; globals.css gizler) ======= */}
      <div aria-hidden className="home-loader">
        <div className="flex flex-col items-center gap-6">
          <canvas ref={loaderCanvasRef} className="h-[200px] w-[200px]" />
          <p className="lux-serif text-2xl tracking-tight">
            RezSaaS
            <span className="lux-muted ml-3 font-mono text-xs tracking-[0.2em]">
              <span ref={loaderCountRef}>000</span>%
            </span>
          </p>
        </div>
      </div>

      {/* contentRef: acilis perdesi acikken tumu `inert` yapilir (odak/SR hizasi). */}
      <div ref={contentRef}>
        {/* ================= HERO =========================================== */}
        <header className="relative flex min-h-[100svh] flex-col overflow-hidden">
          {/* Ust cetvel: nav (masthead gazete kunyesi gibi) */}
          <nav className="lux-hairline flex items-center justify-between border-b px-4 py-4 sm:px-8">
            <Link
              className="lux-serif inline-flex min-h-11 items-center rounded-md text-xl tracking-tight focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
              href={routes.public.home}
            >
              RezSaaS
            </Link>
            <p className={`${MICRO} lux-muted hidden sm:block`}>Salon · Spa · Klinik · Stüdyo</p>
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
            className="pointer-events-none absolute top-[8%] right-[-12%] h-[min(76vw,660px)] w-[min(76vw,660px)] sm:right-[2%]"
          />

          {/* Masthead */}
          <div className="relative flex flex-1 flex-col justify-center px-4 py-14 sm:px-8">
            <p data-hero-reveal className={`${MICRO} lux-muted`}>
              Türkiye — {year} · Onaylı randevu platformu
            </p>
            <h1
              ref={mastheadRef}
              className="lux-serif lux-w-light mt-4 text-[17vw] leading-[0.95] tracking-[-0.02em] sm:text-[13.5vw]"
            >
              <span data-masthead-line className="block">
                Randevu,
              </span>
              <span data-masthead-line className="block italic">
                zarafetle.
              </span>
            </h1>

            <div className="mt-12 grid gap-10 md:grid-cols-12 md:items-end">
              <p
                data-hero-reveal
                className="lux-muted max-w-md text-base leading-7 md:col-span-5 lg:col-span-4"
              >
                Sana yakın salon, spa, klinik ve stüdyoları keşfet. Uygun saati seç, talebini
                gönder; randevun işletmenin onayıyla kesinleşir.
              </p>

              {/* Native GET form: JS olmadan da calisir; /kesfet query'sini uretir. */}
              <form
                data-hero-reveal
                action={routes.public.discover}
                method="get"
                className="md:col-span-7 md:col-start-6 lg:col-span-6 lg:col-start-7"
              >
                <div className="grid gap-6 sm:grid-cols-[1fr_minmax(0,11rem)_auto] sm:items-end">
                  <div>
                    <label className={`${MICRO} lux-muted mb-2 block`} htmlFor="home-search-text">
                      İşletme veya hizmet
                    </label>
                    <Combobox
                      ariaLabel="İşletme veya hizmet"
                      className="lux-hairline h-12 w-full rounded-none border-0 border-b bg-transparent px-0 text-base shadow-none outline-none focus-visible:ring-0 dark:bg-transparent"
                      emptyText="İşletme bulunamadı"
                      id="home-search-text"
                      loading={businessSuggest.loading}
                      mode="async"
                      name="searchText"
                      onQueryChange={businessSuggest.onQueryChange}
                      options={businessSuggest.options}
                      placeholder="İşletme adı yaz..."
                    />
                  </div>
                  <div>
                    <label className={`${MICRO} lux-muted mb-2 block`} htmlFor="home-search-city">
                      Şehir
                    </label>
                    <Combobox
                      ariaLabel="Şehir"
                      autoComplete="address-level2"
                      className="lux-hairline h-12 w-full rounded-none border-0 border-b bg-transparent px-0 text-base shadow-none outline-none focus-visible:ring-0 dark:bg-transparent"
                      emptyText="İl bulunamadı"
                      id="home-search-city"
                      mode="static"
                      name="city"
                      options={PROVINCE_OPTIONS}
                      placeholder="İl seç veya yaz"
                    />
                  </div>
                  <div ref={magneticRef} className="inline-block">
                    <Button className="h-12 rounded-full px-7" type="submit">
                      Ara
                    </Button>
                  </div>
                </div>
                <p data-hero-reveal className="lux-muted mt-4 text-sm">
                  Aklında bir yer yok mu?{" "}
                  <Link
                    className="text-current underline underline-offset-4 hover:opacity-70"
                    href={routes.public.discover}
                  >
                    Tüm işletmeleri gör
                  </Link>
                </p>
              </form>
            </div>
          </div>

          {/* Alt cetvel: kaydirma ipucu */}
          <div className="lux-hairline flex items-center justify-between border-t px-4 py-3 sm:px-8">
            <p data-hero-reveal className={`${MICRO} lux-muted`}>
              Kaydır
            </p>
            <p data-hero-reveal className={`${MICRO} lux-muted`}>
              Talep → Onay → Randevu
            </p>
          </div>
        </header>

        {/* ================= TICKER ========================================= */}
        {/* Salt dekoratif: ekran okuyucudan gizli; kategoriler asagida erisilebilir. */}
        <section aria-hidden className="lux-hairline overflow-hidden border-b py-4">
          <div ref={tickerRef} className="home-marquee-track items-baseline">
            {[...TICKER_ITEMS, ...TICKER_ITEMS].map((item, index) => (
              <span key={`${item}-${index}`} className="flex shrink-0 items-baseline gap-10 pr-10">
                <span className="lux-serif text-2xl italic">{item}</span>
                <span aria-hidden className="lux-muted font-mono text-[10px]">
                  {String((index % TICKER_ITEMS.length) + 1).padStart(2, "0")}
                </span>
              </span>
            ))}
          </div>
        </section>

        {/* ================= NASIL CALISIR (sinematik sahne) ================= */}
        <section ref={stepsTrackRef} className="home-steps-track lux-hairline border-b">
          <div className="home-steps-sticky" style={{ background: "var(--lux-paper)" }}>
            <div className="w-full px-4 py-16 sm:px-8">
              <p className={`${MICRO} lux-muted`}>Nasıl çalışır</p>

              <div className="relative mt-6">
                {/* Hayalet rakamlar: yalniz .home-anim'de gorunur (globals.css). */}
                <div aria-hidden className="home-ghost-stage pointer-events-none absolute inset-0">
                  {STEPS.map((step, index) => (
                    <span
                      key={step.ghost}
                      data-step={index}
                      className="home-step-ghost lux-serif lux-outline justify-self-end self-start text-[34vw] leading-none sm:text-[26vw]"
                    >
                      {step.ghost}
                    </span>
                  ))}
                </div>

                <div className="home-step-stage min-h-[46svh]">
                  {STEPS.map((step, index) => (
                    <article
                      key={step.ghost}
                      data-step={index}
                      className="home-step-panel flex flex-col justify-center py-10"
                    >
                      <span className="lux-muted font-mono text-sm">
                        {step.ghost} / {String(STEPS.length).padStart(2, "0")}
                      </span>
                      <h3 className="lux-serif lux-w-light mt-4 max-w-3xl text-5xl tracking-tight text-balance sm:text-8xl">
                        {step.title}
                      </h3>
                      <p className="lux-muted mt-6 max-w-md text-base leading-7 sm:text-lg">
                        {step.text}
                      </p>
                    </article>
                  ))}
                </div>
              </div>

              <div className="lux-hairline relative mt-10 h-px w-full border-t">
                <div
                  className="home-step-fill absolute top-[-1px] left-0 h-px w-full"
                  style={{ background: "var(--lux-ink)" }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* ================= MANIFESTO ====================================== */}
        <section className="lux-hairline border-b px-4 py-28 sm:px-8 sm:py-40">
          <p className={`${MICRO} lux-muted`}>Neden RezSaaS</p>
          <p
            ref={quoteRef}
            className="lux-serif lux-w-light mt-8 max-w-4xl text-3xl leading-[1.3] tracking-tight sm:text-5xl"
          >
            Onayına güvendiğin bir randevu, aradığın hizmeti bulmak kadar önemlidir. Biz
            ikisini <em className="italic">aynı zarafetle</em> birleştiriyoruz.
          </p>
        </section>

        {/* ================= DIKEYLER (editorial indeks) ==================== */}
        <section className="px-4 py-20 sm:px-8 sm:py-28">
          <div className="flex items-baseline justify-between">
            <h2 data-reveal className="lux-serif lux-w-light text-4xl tracking-tight sm:text-6xl">
              Dikeyler
            </h2>
            <span data-reveal className="lux-muted font-mono text-sm">
              ({String(CATEGORIES.length).padStart(2, "0")})
            </span>
          </div>

          <ul className="mt-14">
            {CATEGORIES.map((category, index) => {
              // Asimetrik merdiven: tek/cift satirlar farkli olcek + girinti -> monoton
              // "6 ayni kart" kalibini kirar. Klise donen-ok YOK; satirin kendi cetvel
              // cizgisi (data-line-draw) hover'da murekkeplenir = sayfanin kendi dili.
              const emphatic = index % 2 === 0;
              return (
                <li key={category.title} className="group relative">
                  <span
                    aria-hidden
                    data-line-draw
                    className="absolute inset-x-0 top-0 h-px origin-left transition-colors duration-500 group-hover:bg-current"
                    style={{ background: "var(--lux-hairline)" }}
                  />
                  <Link
                    data-reveal
                    href={categoryHref(category.title)}
                    className={`flex flex-col gap-1 py-7 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none sm:flex-row sm:items-baseline sm:gap-8 ${
                      emphatic ? "" : "sm:pl-[12%]"
                    }`}
                  >
                    <span className="lux-muted font-mono text-sm transition-colors duration-300 group-hover:text-current sm:w-10">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <h3
                      className={`lux-serif lux-w-normal flex-1 tracking-tight transition-transform duration-500 group-hover:translate-x-2 ${
                        emphatic ? "text-4xl sm:text-7xl" : "text-3xl sm:text-5xl"
                      }`}
                    >
                      {category.title}
                    </h3>
                    <p className="lux-muted text-sm leading-6 sm:max-w-[16rem] sm:text-right">
                      {category.text}
                    </p>
                  </Link>
                </li>
              );
            })}
            <li aria-hidden className="lux-hairline block border-t" />
          </ul>
        </section>

        {/* ================= ISLETME CTA (yalniz gercek kanal varsa) ======== */}
        {contactEmail ? (
          <section
            className="px-4 py-24 sm:px-8 sm:py-32"
            style={{ background: "var(--lux-ink)", color: "var(--lux-paper)" }}
          >
            <p data-reveal className={`${MICRO} opacity-70`}>
              İşletmeler için
            </p>
            <h2
              data-reveal
              className="lux-serif lux-w-light mt-6 max-w-3xl text-4xl leading-tight tracking-tight text-balance sm:text-6xl"
            >
              Salonunuzu RezSaaS&apos;a birlikte taşıyalım.
            </h2>
            <p data-reveal className="mt-6 max-w-xl text-base leading-7 opacity-80">
              Kurulumu sizinle birlikte biz yapıyoruz: şubelerinizi, hizmetlerinizi ve
              personelinizi tanımlayıp hesabınızı açıyoruz. Bize yazın, dönelim.
            </p>
            <Button
              asChild
              data-reveal
              className="mt-10 h-12 rounded-full border-current bg-transparent px-8 text-current hover:bg-transparent hover:opacity-70"
              variant="outline"
            >
              <a href={`mailto:${contactEmail}`}>Bize ulaşın</a>
            </Button>
          </section>
        ) : null}

        {/* ================= FOOTER ========================================= */}
        <footer className="lux-hairline overflow-hidden border-t">
          <div className="flex flex-col items-start justify-between gap-4 px-4 py-8 sm:flex-row sm:items-center sm:px-8">
            <p className="lux-muted text-sm">© {year} RezSaaS</p>
            <div className={`${MICRO} flex items-center gap-6`}>
              <Link className="hover:opacity-70" href={routes.public.discover}>
                Keşfet
              </Link>
              <Link className="hover:opacity-70" href={routes.auth.login}>
                Giriş yap
              </Link>
            </div>
          </div>
          {/* Kapanis imzasi: taban cizgisinde kirpilmis dev kontur wordmark */}
          <p
            aria-hidden
            className="lux-serif lux-outline -mb-[7vw] text-center text-[22vw] leading-none select-none"
          >
            RezSaaS
          </p>
        </footer>
      </div>
    </div>
  );
}
