import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getBusinessAppointments } from "@/features/business/api/get-business-appointments";
import { getBusinessAppointmentInbox } from "@/features/business/api/get-appointment-inbox";
import { getBusinessContext } from "@/features/business/api/get-business-context";
import { getBusinessReadiness } from "@/features/business/api/get-business-readiness";
import { BusinessPanel } from "@/features/business/components/business-panel";
import { PanelShell } from "@/features/business/components/panel-shell";
import {
  firstSearchParam,
  selectBusinessTenant
} from "@/features/business/lib/business-tenant-selection";
import { buildPanelTenants } from "@/features/business/lib/panel-tenants";
import { PrivateRouteState } from "@/features/session/components/private-route-state";
import { requireBusinessSession } from "@/features/session/lib/guards";
import { routes, withReturnTo } from "@/shared/config/routes";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "İşletme Paneli"
};

type PanelPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function PanelPage({ searchParams }: PanelPageProps) {
  const sessionState = await requireBusinessSession(routes.business.panel);

  if (sessionState.kind === "unavailable") {
    return (
      <PrivateRouteState
        actionHref={routes.auth.login}
        actionLabel="Giriş ekranına git"
        description={`${sessionState.reason} Lütfen yeniden giriş yapmayı dene.`}
        title="Oturum doğrulanamadı"
      />
    );
  }

  const context = await getBusinessContext();

  if (context.kind === "unauthenticated") {
    redirect(withReturnTo(routes.auth.login, routes.business.panel));
  }

  if (context.kind === "unavailable") {
    return (
      <PrivateRouteState
        actionHref={routes.public.home}
        actionLabel="Ana sayfaya dön"
        description={`${context.reason} Hesabına bağlı işletme yetkileri doğrulanmadan panel açılmaz.`}
        title="İşletme yetkileri doğrulanamadı"
      />
    );
  }

  const tenant = selectBusinessTenant(
    context,
    firstSearchParam((await searchParams).tenantId)
  );

  if (!tenant) {
    return (
      <PrivateRouteState
        actionHref={routes.public.home}
        actionLabel="Ana sayfaya dön"
        description="Bu hesap için aktif işletme yetkisi görünmüyor. Yetki tanımlandıktan sonra panel açılır."
        title="Aktif işletme üyeliği yok"
      />
    );
  }

  // Ozet penceresi: dunden (sube gunu farklarini kapsamak icin) 7 gun ilerisine kadar.
  const nowMs = new Date().getTime();
  const [inbox, appointmentSchedule, readiness] = await Promise.all([
    getBusinessAppointmentInbox(tenant),
    getBusinessAppointments(tenant, {
      fromUtc: new Date(nowMs - 24 * 60 * 60 * 1000).toISOString(),
      pageSize: 100,
      status: "Confirmed",
      toUtc: new Date(nowMs + 7 * 24 * 60 * 60 * 1000).toISOString()
    }),
    getBusinessReadiness(tenant)
  ]);

  const pendingCount = inbox.kind === "ready" ? inbox.pending.totalCount : 0;

  return (
    <PanelShell
      capabilities={tenant.capabilities ?? []}
      currentTenantId={tenant.tenantId}
      pendingRequestCount={pendingCount}
      sessionEmail={sessionState.session.account?.email ?? "Oturum"}
      tenants={buildPanelTenants(context.tenants)}
    >
      <BusinessPanel
        appointmentSchedule={appointmentSchedule}
        context={context}
        inbox={inbox}
        nowUtc={new Date(nowMs).toISOString()}
        readiness={readiness}
      />
    </PanelShell>
  );
}
