import { redirect } from "next/navigation";
import {
  getSessionState,
  type SessionState
} from "@/features/session/api/get-session-bootstrap";
import {
  resolveRoleTarget,
  routeForRole,
  type RoleTarget
} from "@/features/session/lib/role-target";
import { routes, withReturnTo } from "@/shared/config/routes";

type AuthenticatedSession = Extract<SessionState, { kind: "authenticated" }>;
type UnavailableSession = Extract<SessionState, { kind: "unavailable" }>;
type GuardResult = AuthenticatedSession | UnavailableSession;

// Oturum ZORUNLU. Giris yoksa login'e (returnTo ile). "unavailable" (backend ulasilamiyor)
// caller'a birakilir -> sayfa yeniden-dene ekrani gosterir (login'e atmak yaniltici olurdu).
export async function requireSession(
  returnTo: string = routes.business.panel
): Promise<GuardResult> {
  const state = await getSessionState();

  if (state.kind === "unauthenticated") {
    redirect(withReturnTo(routes.auth.login, returnTo));
  }

  return state;
}

// ROL-AWARE guard: oturum + DOGRU YUZEY. Yanlis yuzeye giren (or. musteri /platform'a)
// kullanicinin KENDI evine temiz redirect edilir (403 tuzagi ekranina degil). Defense-in-depth:
// backend zaten reddediyor ama yanlis rol kabugu HIC render edilmez. /gelis ile ayni fail-closed
// mantik (role-target.ts, tek kaynak).
async function requireRole(
  target: RoleTarget,
  returnTo: string
): Promise<GuardResult> {
  const state = await requireSession(returnTo);

  // Backend dogrulanamadiysa rol karari verme -> caller "unavailable" ekranini gosterir.
  if (state.kind === "unavailable") {
    return state;
  }

  const actual = resolveRoleTarget(state.session);
  if (actual !== target) {
    redirect(routeForRole(actual));
  }

  return state;
}

// /platform/* -> yalniz PlatformAdmin. Diger roller kendi evine yonlenir.
export function requirePlatformSession(
  returnTo: string = routes.platform.tenants
): Promise<GuardResult> {
  return requireRole("platform", returnTo);
}

// /panel/* -> yalniz isletme rolu (BusinessOwner/BranchManager).
export function requireBusinessSession(
  returnTo: string = routes.business.panel
): Promise<GuardResult> {
  return requireRole("business", returnTo);
}

// /hesabim/* -> herhangi bir kimlik dogrulanmis hesap (musteri yuzeyi herkese acik: isletme
// sahibi de kendi randevusunu alabilir). Rol daraltmasi YOK, yalniz oturum.
export function requireCustomerSession(
  returnTo: string = routes.customer.appointments
): Promise<GuardResult> {
  return requireSession(returnTo);
}
