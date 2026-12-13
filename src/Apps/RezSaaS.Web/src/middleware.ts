import { NextResponse, type NextRequest } from "next/server";

// ASP.NET Core Identity default cookie names
const AUTH_COOKIE_NAMES = [
  ".AspNetCore.Identity.Application",
  ".AspNetCore.Cookies"
];

const PROTECTED_PREFIXES = ["/panel", "/platform", "/hesabim", "/gelis"];

function hasAuthCookie(request: NextRequest): boolean {
  return AUTH_COOKIE_NAMES.some(
    (name) =>
      request.cookies.get(name)?.value !== undefined &&
      request.cookies.get(name)?.value !== ""
  );
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isAuthed = hasAuthCookie(request);

  const isProtectedRoute = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + "/")
  );

  // Unauthenticated user trying to access a protected route → redirect to login
  if (isProtectedRoute && !isAuthed) {
    const loginUrl = new URL("/giris", request.url);
    loginUrl.searchParams.set("returnTo", `${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(loginUrl);
  }

  // Auth sayfalarında (giriş/kayıt/şifre) cookie VARLIĞINA göre yönlendirme YAPILMAZ:
  // cookie geçersizse (askıya alınmış hesap, süresi dolmuş bilet, backend erişilemiyor)
  // /giris <-> /gelis sonsuz döngüsü oluşuyordu. /giris oturumu sunucu tarafında doğrular.

  return NextResponse.next();
}

export const config = {
  // Run middleware on all routes except static assets, API proxy, and
  // Next.js internals. The rewrite in next.config.ts already handles /api/*.
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes / proxy)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - sw.js, workbox-*.js (service worker)
     */
    "/((?!api|_next/static|_next/image|favicon.ico|sw.js|workbox-.*.js).*)"
  ]
};