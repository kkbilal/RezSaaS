import { redirect } from "next/navigation";
import { getSessionState } from "@/features/session/api/get-session-bootstrap";
import { resolveRoleTarget, routeForRole } from "@/features/session/lib/role-target";
import { routes } from "@/shared/config/routes";

export const dynamic = "force-dynamic";

// Rol dagitim mantigi role-target.ts'te (TEK KAYNAK); rol-aware guard'lar da onu kullanir.
export default async function DispatchPage() {
  const state = await getSessionState();

  if (state.kind === "unauthenticated") {
    redirect(routes.auth.login);
  }

  if (state.kind === "unavailable") {
    // If session can't be verified, send to login which will show an error
    redirect(routes.auth.login);
  }

  redirect(routeForRole(resolveRoleTarget(state.session)));
}