import type { Middleware } from "openapi-fetch";
import { headers as requestHeaders } from "next/headers";
import { createApiClient, tenantContextHeaderName } from "./client";
import "server-only";

// Server-side (RSC/SSR) API calls go directly to the backend API, forwarding the
// browser's Cookie header so authenticated requests work during SSR.
//
// REZSAAS_API_BASE_URL is read at RUNTIME here (per call), so a missing value never
// breaks `next build` page-data collection; the first real server call fails with a
// clear error instead. In development it falls back to http://localhost:5252.
// NOTE: the browser /api rewrite in next.config.ts reads the same variable at BUILD
// time (Next serializes rewrites into the routes manifest), so it must also be set
// when running `pnpm build`.
const developmentFallbackBaseUrl = "http://localhost:5252";
let warnedAboutFallback = false;

function resolveServerBaseUrl() {
  const configured = process.env.REZSAAS_API_BASE_URL?.trim();

  if (configured) {
    return configured;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "REZSAAS_API_BASE_URL is not set. Server-side API calls need the backend base URL " +
        "(e.g. http://rezsaas-api:8080). See src/Apps/RezSaaS.Web/.env.example."
    );
  }

  if (!warnedAboutFallback) {
    warnedAboutFallback = true;
    console.warn(
      `REZSAAS_API_BASE_URL not set, falling back to ${developmentFallbackBaseUrl} (development only)`
    );
  }

  return developmentFallbackBaseUrl;
}

// Per-IP rate limits on the API must see the visitor, not the Next server. We
// forward the end-user IP as a single-value X-Forwarded-For. The API trusts this
// header only when the request comes from a configured proxy (the web server).
//
// The client IP is taken as the RIGHT-most X-Forwarded-For entry of the incoming
// request (the one appended by the edge proxy / load balancer in front of Next),
// falling back to X-Real-IP. Left-most entries are client-controlled and ignored.
// Deployments must run Next behind a proxy that appends or overwrites these headers.
const forwardedForMiddleware: Middleware = {
  async onRequest({ request }) {
    const clientIp = await resolveIncomingClientIp();

    if (clientIp) {
      request.headers.set("X-Forwarded-For", clientIp);
    }

    return request;
  }
};

async function resolveIncomingClientIp() {
  try {
    const incoming = await requestHeaders();
    const forwardedChain = incoming
      .get("x-forwarded-for")
      ?.split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
    const candidate = forwardedChain?.at(-1) ?? incoming.get("x-real-ip")?.trim();

    return candidate && isPlausibleIp(candidate) ? candidate : null;
  } catch {
    // Outside a request scope (build, background work): nothing to forward.
    return null;
  }
}

function isPlausibleIp(value: string) {
  return value.length <= 45 && /^[0-9a-fA-F:.]+$/.test(value);
}

export function createServerApiClient(cookieHeader?: string, tenantId?: string) {
  const headers = {
    ...(cookieHeader ? { cookie: cookieHeader } : {}),
    ...(tenantId ? { [tenantContextHeaderName]: tenantId } : {})
  };

  return createApiClient({
    baseUrl: resolveServerBaseUrl(),
    headers: Object.keys(headers).length > 0 ? headers : undefined,
    middleware: [forwardedForMiddleware]
  });
}
