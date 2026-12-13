import type { NextConfig } from "next";

// BUILD-TIME: Next serializes rewrites() and headers() into the routes manifest during
// `pnpm build`. REZSAAS_API_BASE_URL (the /api rewrite destination) and
// REZSAAS_PUBLIC_ORIGIN (CSP upgrade-insecure-requests) must therefore be set when the
// image is BUILT; changing them at runtime has no effect on the rewrite/CSP.
const apiBaseUrl = process.env.REZSAAS_API_BASE_URL?.trim() || "http://localhost:5252";

if (process.env.NODE_ENV === "production" && !process.env.REZSAAS_API_BASE_URL?.trim()) {
  console.warn(
    "[next.config] REZSAAS_API_BASE_URL is not set; the /api rewrite will proxy to http://localhost:5252."
  );
}

// upgrade-insecure-requests only for https deployments. On http (localhost `pnpm start`,
// plain-http staging) it would rewrite same-origin requests to https and break them.
const publicOrigin = process.env.REZSAAS_PUBLIC_ORIGIN?.trim() ?? "";
const isHttpsDeployment = publicOrigin.toLowerCase().startsWith("https://");

// --- Guvenlik basliklari -------------------------------------------------------
// Onceden HICBIRI yoktu: clickjacking'e acikti, CSP yoktu, MIME-sniff korumasi yoktu.
//
// CSP notu: su an script/style icin 'unsafe-inline' -- Next hydration bootstrap'i ve
// uygulamanin inline style'lari (ana sayfa canvas/GSAP, style={{}}) icin gerekli. Harici
// host YOK (fontlar self-host, API ayni-origin /api proxy uzerinden) -> connect/img/font
// 'self'. Daha sikisi (nonce + strict-dynamic) ileride middleware ile eklenebilir; bu
// pragmatik CSP yine de frame-ancestors/object-src/base-uri/form-action ile gercek koruma verir.
//
// 'unsafe-eval' YALNIZCA DEV: Next/React gelistirme modu (Turbopack HMR, source-map, callstack
// yeniden olusturma) eval() kullanir; PRODUCTION KULLANMAZ. Bu yuzden prod CSP'sinde eval YOK
// (XSS yuzeyini genisletmemek icin) -- yalniz dev'de eklenir.
const isDevelopment = process.env.NODE_ENV !== "production";

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  // Tarayici yalniz ayni origin'e (Next rewrite -> /api) baglanir; harici endpoint yok.
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "worker-src 'self' blob:",
  ...(isHttpsDeployment ? ["upgrade-insecure-requests"] : [])
].join("; ");

const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
  // Clickjacking: sayfa hicbir yerde iframe'e alinamaz (frame-ancestors ile ikiz, eski tarayici agi).
  { key: "X-Frame-Options", value: "DENY" },
  // MIME-sniffing kapali (drive-by content-type tuzaklarina karsi).
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Referrer: capraz-origin'e yalniz origin sizar (yol/query gizli -> tenant/slug kacagi yok).
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Hassas cihaz API'leri kapali (harita "yakinimda" gelince geolocation acilabilir).
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=(), payment=()"
  },
  // HTTPS zorlama (yalniz https'te anlamli; localhost'ta zararsiz). 2 yil + subdomain + preload.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  // Capraz-origin pencere sizintilarini kes (Spectre siniflari + opener kacagi).
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" }
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // X-Powered-By: Next basligini gizle (parmak izi azalt).
  poweredByHeader: false,
  turbopack: {
    root: process.cwd()
  },
  async headers() {
    return [
      {
        // Tum rotalar. API zaten backend'de kendi basliklarini yonetir; buradaki proxy
        // (/api rewrite) icin de bu basliklar zararsiz.
        source: "/:path*",
        headers: SECURITY_HEADERS
      }
    ];
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${apiBaseUrl}/api/:path*`
      }
    ];
  }
};

export default nextConfig;
