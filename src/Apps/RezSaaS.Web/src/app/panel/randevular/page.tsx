import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { parsePageNumber } from "@/features/business/api/get-appointment-inbox";
import { getBusinessAppointments } from "@/features/business/api/get-business-appointments";
import { getBusinessContext } from "@/features/business/api/get-business-context";
import { BusinessAppointmentListPage } from "@/features/business/components/business-appointment-list-page";
import {
  parseAppointmentListTab,
  type AppointmentListTab
} from "@/features/business/lib/appointment-list-tab";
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
  robots: {
    index: false
  },
  title: "Randevular — İşletme Paneli"
};

const dayMs = 24 * 60 * 60 * 1000;
const historyWindowDays = 90;
const upcomingWindowDays = 90;

type AppointmentsRouteProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function BusinessAppointmentsRoute({
  searchParams
}: AppointmentsRouteProps) {
  const sessionState = await requireBusinessSession(routes.business.appointments);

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
    redirect(withReturnTo(routes.auth.login, routes.business.appointments));
  }

  if (context.kind === "unavailable") {
    return (
      <PrivateRouteState
        actionHref={routes.business.panel}
        actionLabel="Panele dön"
        description={`${context.reason} İşletme yetkileri doğrulanmadan randevular açılmaz.`}
        eyebrow="İşletme paneli"
        title="İşletme yetkileri doğrulanamadı"
      />
    );
  }

  const query = await searchParams;
  const tenant = selectBusinessTenant(context, firstSearchParam(query.tenantId));

  if (!tenant) {
    return (
      <PrivateRouteState
        actionHref={routes.business.panel}
        actionLabel="Panele dön"
        description="Bu hesap için aktif işletme yetkisi görünmüyor."
        eyebrow="İşletme paneli"
        title="Aktif işletme üyeliği yok"
      />
    );
  }

  const tab = parseAppointmentListTab(firstSearchParam(query.durum));
  const page = parsePageNumber(firstSearchParam(query.sayfa));
  const nowMs = new Date().getTime();
  const nowIso = new Date(nowMs).toISOString();
  const historyFromIso = new Date(nowMs - historyWindowDays * dayMs).toISOString();
  const upcomingToIso = new Date(nowMs + upcomingWindowDays * dayMs).toISOString();

  // Her sekme kendi aralik + status filtresiyle sunucuya sorulur; acik kalan gecmis
  // randevular (Confirmed ve baslangici gecmis) Tamamlandi/Gelmedi icin ayri sekmede durur.
  const tabQueries: Record<
    AppointmentListTab,
    { fromUtc: string; status?: string; toUtc: string }
  > = {
    acik: { fromUtc: historyFromIso, status: "Confirmed", toUtc: nowIso },
    gecmis: { fromUtc: historyFromIso, toUtc: nowIso },
    yaklasan: { fromUtc: nowIso, status: "Confirmed", toUtc: upcomingToIso }
  };

  const [appointmentSchedule, openPast] = await Promise.all([
    getBusinessAppointments(tenant, { ...tabQueries[tab], page, pageSize: 20 }),
    tab === "acik"
      ? Promise.resolve(null)
      : getBusinessAppointments(tenant, { ...tabQueries.acik, pageSize: 1 })
  ]);

  if (appointmentSchedule.kind !== "ready") {
    return (
      <PrivateRouteState
        actionHref={routes.business.panel}
        actionLabel="Panele dön"
        description={appointmentSchedule.reason}
        eyebrow="İşletme paneli"
        title="Randevular yüklenemedi"
      />
    );
  }

  return (
    <PanelShell
      // capabilities ZORUNLU: gecirilmezse menu fail-open acilirdi.
      capabilities={tenant.capabilities ?? []}
      currentTenantId={tenant.tenantId}
      sessionEmail={sessionState.session.account?.email ?? "Oturum"}
      tenants={buildPanelTenants(context.tenants)}
    >
      <BusinessAppointmentListPage
        appointments={appointmentSchedule.appointments}
        openPastCount={
          tab === "acik"
            ? appointmentSchedule.totalCount
            : openPast?.kind === "ready"
              ? openPast.totalCount
              : null
        }
        page={appointmentSchedule.page}
        pageSize={appointmentSchedule.pageSize}
        tab={tab}
        tenantId={tenant.tenantId ?? null}
        totalCount={appointmentSchedule.totalCount}
      />
    </PanelShell>
  );
}
