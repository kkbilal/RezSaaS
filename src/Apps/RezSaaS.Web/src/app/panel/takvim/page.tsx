import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getPendingRequestCount } from "@/features/business/api/get-appointment-inbox";
import { getAllBusinessAppointments } from "@/features/business/api/get-business-appointments";
import { getBusinessBranchesServer } from "@/features/business/api/get-business-branches-server";
import { getBusinessContext } from "@/features/business/api/get-business-context";
import { BusinessCalendarPage } from "@/features/business/components/business-calendar-page";
import { PanelShell } from "@/features/business/components/panel-shell";
import {
  firstSearchParam,
  selectBusinessTenant
} from "@/features/business/lib/business-tenant-selection";
import {
  branchDayRangeUtc,
  getBranchDayKey,
  parseDayKey
} from "@/features/business/lib/branch-day";
import { buildPanelTenants } from "@/features/business/lib/panel-tenants";
import { PrivateRouteState } from "@/features/session/components/private-route-state";
import { requireBusinessSession } from "@/features/session/lib/guards";
import { routes, withReturnTo } from "@/shared/config/routes";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: {
    index: false
  },
  title: "Takvim — İşletme Paneli"
};

type CalendarRouteProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function BusinessCalendarRoute({
  searchParams
}: CalendarRouteProps) {
  const sessionState = await requireBusinessSession(routes.business.calendar);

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
    redirect(withReturnTo(routes.auth.login, routes.business.calendar));
  }

  if (context.kind === "unavailable") {
    return (
      <PrivateRouteState
        actionHref={routes.business.panel}
        actionLabel="Panele dön"
        description={`${context.reason} İşletme yetkileri doğrulanmadan takvim açılmaz.`}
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

  const branchesState = await getBusinessBranchesServer(tenant);

  if (branchesState.kind !== "ready") {
    return (
      <PrivateRouteState
        actionHref={routes.business.panel}
        actionLabel="Panele dön"
        description={branchesState.reason}
        eyebrow="İşletme paneli"
        title="Takvim yüklenemedi"
      />
    );
  }

  // Gun sinirlari ve saat gosterimi SECILI SUBENIN saat diliminden gelir.
  const branches = branchesState.branches.flatMap((branch) =>
    branch.id && branch.timeZoneId
      ? [
          {
            displayName: branch.displayName ?? "Şube",
            id: branch.id,
            timeZoneId: branch.timeZoneId
          }
        ]
      : []
  );
  const requestedBranchId = firstSearchParam(query.sube);
  const selectedBranch =
    branches.find((branch) => branch.id === requestedBranchId) ?? branches[0] ?? null;
  const nowUtc = new Date().toISOString();
  const todayKey = selectedBranch
    ? getBranchDayKey(nowUtc, selectedBranch.timeZoneId)
    : null;
  const requestedDay = firstSearchParam(query.gun);
  const dayKey = parseDayKey(requestedDay) ? requestedDay ?? null : todayKey;
  const range =
    selectedBranch && dayKey
      ? branchDayRangeUtc(dayKey, selectedBranch.timeZoneId)
      : null;

  const [appointmentSchedule, pendingCount] = await Promise.all([
    selectedBranch && range
      ? getAllBusinessAppointments(tenant, {
          branchId: selectedBranch.id,
          fromUtc: range.fromUtc,
          toUtc: range.toUtc
        })
      : Promise.resolve(null),
    getPendingRequestCount(tenant)
  ]);

  if (appointmentSchedule && appointmentSchedule.kind !== "ready") {
    return (
      <PrivateRouteState
        actionHref={routes.business.panel}
        actionLabel="Panele dön"
        description={appointmentSchedule.reason}
        eyebrow="İşletme paneli"
        title="Takvim yüklenemedi"
      />
    );
  }

  return (
    <PanelShell
      capabilities={tenant.capabilities ?? []}
      currentTenantId={tenant.tenantId}
      pendingRequestCount={pendingCount ?? undefined}
      sessionEmail={sessionState.session.account?.email ?? "Oturum"}
      tenants={buildPanelTenants(context.tenants)}
    >
      <BusinessCalendarPage
        appointments={appointmentSchedule?.appointments ?? []}
        branches={branches}
        dayKey={dayKey}
        pendingCount={pendingCount}
        selectedBranchId={selectedBranch?.id ?? null}
        tenantId={tenant.tenantId ?? null}
        todayKey={todayKey}
      />
    </PanelShell>
  );
}
