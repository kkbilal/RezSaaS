import createClient, { type HeadersOptions, type Middleware } from "openapi-fetch";
import { normalizeReturnTo, routes, withReturnTo } from "@/shared/config/routes";
import type { paths } from "./rezsaas-api.generated";

export { getRateLimitMessage, getRetryAfterSeconds, formatRateLimitMessage } from "./rate-limit";

type ApiClientOptions = {
  baseUrl?: string;
  headers?: HeadersOptions;
  /** Extra openapi-fetch middleware (used by the server client for forwarded headers). */
  middleware?: Middleware[];
};

export const tenantContextHeaderName = "X-RezSaaS-Tenant";

// Browser-side API calls MUST go through the Next.js rewrite proxy: relative
// "/api/..." -> backend "${REZSAAS_API_BASE_URL}/api/...". This keeps auth cookies
// same-origin (so server components can read them via cookies() during SSR) and
// matches the CSP `connect-src 'self'`. There is intentionally no browser base URL
// override: a cross-origin API would be blocked by the CSP and break cookie auth.
const browserBaseUrl = "";

// Endpoints whose 401 is an expected answer (wrong password, anonymous session
// probe, step-up challenge) and must NOT trigger the global login redirect.
const unauthorizedRedirectExemptPrefixes = ["/api/auth/", "/api/session", "/api/admin/bootstrap/"];

// Pages where a redirect to the login page would be pointless or loop.
const authPagePaths = new Set<string>(Object.values(routes.auth));

let unauthorizedRedirectStarted = false;

// Browser only: an expired session mid-use sends the user to /giris with a safe
// returnTo. The response is still returned unchanged so existing per-call error
// handling (inline messages, state resets) keeps working.
const unauthorizedRedirectMiddleware: Middleware = {
  onResponse({ request, response }) {
    if (response.status !== 401 || typeof window === "undefined") {
      return undefined;
    }

    const requestPath = safePathname(request.url);

    if (
      !requestPath ||
      unauthorizedRedirectExemptPrefixes.some((prefix) => requestPath.startsWith(prefix))
    ) {
      return undefined;
    }

    const { pathname, search } = window.location;

    if (authPagePaths.has(pathname) || unauthorizedRedirectStarted) {
      return undefined;
    }

    unauthorizedRedirectStarted = true;
    const returnTo = normalizeReturnTo(`${pathname}${search}`, routes.public.home);
    window.location.assign(withReturnTo(routes.auth.login, returnTo));

    return undefined;
  }
};

function safePathname(url: string) {
  try {
    return new URL(url, "http://relative.invalid").pathname;
  } catch {
    return null;
  }
}

export function createApiClient(options: ApiClientOptions = {}) {
  const client = createClient<paths>({
    baseUrl: options.baseUrl ?? browserBaseUrl,
    credentials: "include",
    headers: options.headers
  });

  client.use(unauthorizedRedirectMiddleware);

  for (const middleware of options.middleware ?? []) {
    client.use(middleware);
  }

  return client;
}

export function createTenantApiClient(tenantId: string) {
  return createApiClient({
    headers: {
      [tenantContextHeaderName]: tenantId
    }
  });
}

export const apiClient = createApiClient();
