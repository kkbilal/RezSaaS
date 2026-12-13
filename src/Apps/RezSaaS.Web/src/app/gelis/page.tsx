import { redirect } from "next/navigation";
import { getSessionState } from "@/features/session/api/get-session-bootstrap";
import { PrivateRouteState } from "@/features/session/components/private-route-state";
import { SessionResetRedirect } from "@/features/session/components/session-reset-redirect";
import { resolveRoleTarget, routeForRole } from "@/features/session/lib/role-target";
import { routes } from "@/shared/config/routes";

export const dynamic = "force-dynamic";

// Rol dagitim mantigi role-target.ts'te (TEK KAYNAK); rol-aware guard'lar da onu kullanir.
export default async function DispatchPage() {
  const state = await getSessionState();

  if (state.kind === "unauthenticated") {
    // Gecersiz cookie temizlenmeden /giris'e atmak dongu riskidir; once cikis yapilir.
    return <SessionResetRedirect />;
  }

  if (state.kind === "unavailable") {
    return (
      <PrivateRouteState
        actionHref={routes.auth.dispatch}
        actionLabel="Tekrar dene"
        description="Oturumunu şu anda doğrulayamadık. Bu genellikle geçici bir bağlantı sorunudur; birkaç saniye sonra tekrar dene."
        eyebrow="Bağlantı sorunu"
        title="Hesabına şu an ulaşılamıyor"
      />
    );
  }

  redirect(routeForRole(resolveRoleTarget(state.session)));
}
