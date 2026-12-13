import type { Metadata } from "next";
import { getPlatformAbuseOverview } from "@/features/platform/api/get-platform-abuse-overview";
import { PlatformAbusePage } from "@/features/platform/components/platform-abuse-page";
import { PlatformShell } from "@/features/platform/components/platform-shell";
import { PlatformStepUpGate } from "@/features/platform/components/platform-step-up-gate";
import { PrivateRouteState } from "@/features/session/components/private-route-state";
import { requirePlatformSession } from "@/features/session/lib/guards";
import { routes } from "@/shared/config/routes";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: {
    index: false
  },
  title: "Kötüye kullanım — Platform"
};

export default async function PlatformAbuseRoute() {
  const sessionState = await requirePlatformSession(routes.platform.abuse);

  if (sessionState.kind === "unavailable") {
    return (
      <PrivateRouteState
        actionHref={routes.auth.login}
        actionLabel="Giriş ekranına git"
        description={`${sessionState.reason} Platform verisi render edilmedi.`}
        title="Platform oturumu doğrulanamadı"
      />
    );
  }

  const session = sessionState.session;
  const hasPlatformAdminRole = (session.platformRoles ?? []).includes("PlatformAdmin");

  if (!hasPlatformAdminRole) {
    return (
      <PrivateRouteState
        actionHref={routes.public.home}
        actionLabel="Ana sayfaya dön"
        description="Bu sayfa yalnızca platform yöneticileri içindir."
        eyebrow="Platform yönetimi"
        title="Platform yetkisi yok"
      />
    );
  }

  if (!session.stepUp?.isSatisfied) {
    return (
      <PlatformStepUpGate
        sessionEmail={session.account?.email ?? "Platform hesabı"}
      />
    );
  }

  const overviewState = await getPlatformAbuseOverview();

  if (overviewState.kind !== "ready") {
    return (
      <PrivateRouteState
        actionHref={routes.platform.abuse}
        actionLabel="Tekrar dene"
        description={overviewState.reason}
        eyebrow="Platform yönetimi"
        title={
          overviewState.kind === "forbidden"
            ? "Ek doğrulama veya platform yetkisi doğrulanamadı"
            : "Platform verisi yüklenemedi"
        }
      />
    );
  }

  return (
    <PlatformShell
      sessionEmail={session.account?.email ?? "Platform hesabı"}
      stepUpExpiresAtUtc={session.stepUp.expiresAtUtc}
    >
      <PlatformAbusePage overview={overviewState.overview} />
    </PlatformShell>
  );
}
