"use client";

import Link from "next/link";
import { useState } from "react";
import type {
  PlatformTenantDetail,
  PlatformTenantFilters,
  PlatformTenantListItem,
  PlatformTenantMembership,
  PlatformTenantsOverview
} from "@/features/platform/api/get-platform-tenants-overview";
import { PlatformTenantLifecycleActions } from "@/features/platform/components/platform-tenant-lifecycle-actions";
import { PlatformTenantProvisionDialog } from "@/features/platform/components/platform-tenant-provision-dialog";
import { PlatformMembershipAddDialog } from "@/features/platform/components/platform-membership-add-dialog";
import {
  PlatformMembershipSuspendDialog,
  PlatformMembershipRevokeDialog
} from "@/features/platform/components/platform-membership-action-dialog";
import { routes } from "@/shared/config/routes";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Input } from "@/components/ui/input";
import { Button } from "@/shared/ui/button";
import { StatusBadge } from "@/shared/ui/status-badge";
import { EmptyState } from "@/shared/ui/empty-state";

type PlatformTenantsPageProps = {
  overview: PlatformTenantsOverview;
};

const statusFilters = [
  { label: "Hepsi", value: undefined },
  { label: "Active", value: "Active" },
  { label: "Suspended", value: "Suspended" },
  { label: "Closed", value: "Closed" }
];

export function PlatformTenantsPage({
  overview
}: PlatformTenantsPageProps) {
  const [showProvisionDialog, setShowProvisionDialog] = useState(false);
  const [showMembershipAdd, setShowMembershipAdd] = useState(false);
  const [suspendTarget, setSuspendTarget] = useState<{
    membership: PlatformTenantMembership;
    tenantId: string;
  } | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<{
    membership: PlatformTenantMembership;
    tenantId: string;
  } | null>(null);
  const tenants = overview.tenants;
  const selectedTenant = overview.selectedTenant;
  const activeCount = tenants.filter(
    (tenant) => tenant.status === "Active"
  ).length;
  const suspendedCount = tenants.filter(
    (tenant) => tenant.status === "Suspended"
  ).length;
  const closedCount = tenants.filter(
    (tenant) => tenant.status === "Closed"
  ).length;

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <PageHeader
        eyebrow="Platform kontrol düzlemi"
        title="Tenant yönetimi"
        description="Tenant yaşam döngüsü, provisioning ve membership mutasyonları reason ve confirmation kapısıyla yürütülür. Bu route platform-global çalışır."
        actions={
          <>
            <Button onClick={() => setShowProvisionDialog(true)} variant="primary">
              Tenant oluştur
            </Button>
            <Button asChild variant="secondary">
              <Link href={routes.platform.abuse}>Abuse overview</Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href={routes.platform.appeals}>İtirazlar</Link>
            </Button>
          </>
        }
      />

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricCard label="Toplam" value={tenants.length} />
        <MetricCard label="Active" value={activeCount} />
        <MetricCard label="Suspended" value={suspendedCount} />
        <MetricCard label="Closed" value={closedCount} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[22rem_1fr]">
        <aside className="space-y-6">
          <TenantFilters filters={overview.filters} />
          <SafetyCard />
        </aside>

        <section className="space-y-6">
          <TenantList
            filters={overview.filters}
            selectedTenantId={
              selectedTenant?.tenantId ?? overview.filters.tenantId
            }
            tenants={tenants}
          />
          <Pagination
            hrefForPage={(targetPage) =>
              buildTenantPageHref(overview.filters, targetPage)
            }
            page={overview.page}
            pageSize={overview.pageSize}
            totalCount={overview.totalCount}
          />
          {selectedTenant ? (
            <TenantDetailCard
              onAddMembership={() => setShowMembershipAdd(true)}
              onSuspendMembership={(membership) =>
                setSuspendTarget({
                  membership,
                  tenantId: selectedTenant.tenantId!
                })
              }
              onRevokeMembership={(membership) =>
                setRevokeTarget({
                  membership,
                  tenantId: selectedTenant.tenantId!
                })
              }
              tenant={selectedTenant}
            />
          ) : (
            <TenantDetailCard
              onAddMembership={() => {}}
              onSuspendMembership={() => {}}
              onRevokeMembership={() => {}}
              tenant={null}
            />
          )}
        </section>
      </div>

      {showProvisionDialog ? (
        <PlatformTenantProvisionDialog
          onDismiss={() => setShowProvisionDialog(false)}
        />
      ) : null}

      {showMembershipAdd && selectedTenant?.tenantId ? (
        <PlatformMembershipAddDialog
          onDismiss={() => setShowMembershipAdd(false)}
          tenantId={selectedTenant.tenantId}
        />
      ) : null}

      {suspendTarget ? (
        <PlatformMembershipSuspendDialog
          membership={suspendTarget.membership}
          onDismiss={() => setSuspendTarget(null)}
          tenantId={suspendTarget.tenantId}
        />
      ) : null}

      {revokeTarget ? (
        <PlatformMembershipRevokeDialog
          membership={revokeTarget.membership}
          onDismiss={() => setRevokeTarget(null)}
          tenantId={revokeTarget.tenantId}
        />
      ) : null}
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
      <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-3 font-serif text-3xl font-normal tracking-tight text-foreground">
        {value}
      </p>
    </div>
  );
}

function TenantFilters({ filters }: { filters: PlatformTenantFilters }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-xs sm:p-6">
      <div className="space-y-1.5">
        <h2 className="text-sm font-semibold text-foreground">Liste filtresi</h2>
        <p className="text-sm leading-6 text-muted-foreground">
          Backend `search`, `status` ve `take` sözleşmesiyle çalışır.
        </p>
      </div>

      <form action={routes.platform.tenants} className="mt-5 space-y-3">
        {filters.status ? (
          <input name="status" type="hidden" value={filters.status} />
        ) : null}
        <label
          className="grid gap-1.5 text-sm font-medium text-foreground"
          htmlFor="tenant-search"
        >
          Arama
          <Input
            id="tenant-search"
            className="min-h-11"
            defaultValue={filters.search ?? ""}
            name="search"
            placeholder="Slug veya işletme adı"
            type="search"
          />
        </label>
        <Button className="w-full" type="submit">
          Filtrele
        </Button>
      </form>

      <div className="mt-5 flex flex-wrap gap-2">
        {statusFilters.map((filter) => {
          const active =
            filters.status === filter.value ||
            (!filters.status && filter.value === undefined);

          return (
            <Link
              className={
                active
                  ? "inline-flex min-h-9 items-center rounded-full bg-primary px-3.5 text-xs font-medium text-primary-foreground"
                  : "inline-flex min-h-9 items-center rounded-full border border-border bg-background px-3.5 text-xs font-medium text-muted-foreground transition hover:bg-muted/50 hover:text-foreground"
              }
              href={buildTenantHref({
                search: filters.search,
                status: filter.value
              })}
              key={filter.label}
            >
              {filter.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function SafetyCard() {
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-xs sm:p-6">
      <div className="space-y-1.5">
        <h2 className="text-sm font-semibold text-foreground">Operasyon sınırı</h2>
        <p className="text-sm leading-6 text-muted-foreground">
          Bu route platform-global çalışır; business tenant header göndermez.
        </p>
      </div>

      <div className="mt-5 space-y-2.5">
        <RuleLine text="Closed tenant terminal durumdur ve geri alınabilir aksiyon gibi gösterilmez." />
        <RuleLine text="Revoked membership terminaldir; yeniden aktif yapılacak bir buton bu dilimde yoktur." />
        <RuleLine text="Provisioning, lifecycle, membership add/suspend/revoke mutasyonları açıldı." />
      </div>
    </div>
  );
}

function RuleLine({ text }: { text: string }) {
  return (
    <p className="rounded-lg border border-border bg-muted/40 p-3 text-sm leading-6 text-muted-foreground">
      {text}
    </p>
  );
}

function TenantList({
  filters,
  selectedTenantId,
  tenants
}: {
  filters: PlatformTenantFilters;
  selectedTenantId?: string | null;
  tenants: PlatformTenantListItem[];
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-xs sm:p-6">
      <div className="space-y-1.5">
        <h2 className="text-sm font-semibold text-foreground">Tenant listesi</h2>
        <p className="text-sm leading-6 text-muted-foreground">
          Offset sayfalama: her sayfada 20 kayıt. Filtreler ve sayfa URL&apos;de
          tutulur (paylaşılabilir bağlantı).
        </p>
      </div>

      <div className="mt-5">
        {tenants.length === 0 ? (
          <EmptyState title="Bu filtreyle tenant bulunamadı." />
        ) : (
          <div className="grid gap-2">
            {tenants.map((tenant) => {
              const selected = selectedTenantId === tenant.tenantId;

              return (
                <Link
                  className={
                    selected
                      ? "block rounded-lg border border-primary/40 bg-muted/50 p-4 ring-1 ring-primary/20 transition"
                      : "block rounded-lg border border-border bg-background p-4 transition hover:bg-muted/50"
                  }
                  href={buildTenantHref({
                    search: filters.search,
                    status: filters.status,
                    tenantId: tenant.tenantId
                  })}
                  key={tenant.tenantId}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">
                        {tenant.displayName ?? tenant.slug ?? "Tenant"}
                      </p>
                      <p className="mt-1 font-mono text-xs text-muted-foreground">
                        {tenant.slug ?? shortGuid(tenant.tenantId)}
                      </p>
                    </div>
                    <StatusBadge status={tenant.status ?? "Unknown"} />
                  </div>
                  <div className="mt-3 grid gap-1.5 text-xs text-muted-foreground sm:grid-cols-3">
                    <span>ID: {shortGuid(tenant.tenantId)}</span>
                    <span>Aktif üyelik: {tenant.activeMembershipCount ?? 0}</span>
                    <span>Oluşturma: {formatUtcDateTime(tenant.createdAtUtc)}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function TenantDetailCard({
  onAddMembership,
  onSuspendMembership,
  onRevokeMembership,
  tenant
}: {
  onAddMembership: () => void;
  onSuspendMembership: (membership: PlatformTenantMembership) => void;
  onRevokeMembership: (membership: PlatformTenantMembership) => void;
  tenant: PlatformTenantDetail | null;
}) {
  if (!tenant) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card p-6 shadow-xs">
        <EmptyState
          title="Tenant detayı seçilmedi"
          description="Liste üzerinden tenant seçildiğinde membership ve lifecycle snapshot burada gösterilir."
        />
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold text-foreground">
            {tenant.displayName ?? tenant.slug ?? "Tenant"}
          </h2>
          <p className="mt-1 font-mono text-xs text-muted-foreground">
            {tenant.slug ?? shortGuid(tenant.tenantId)} ·{" "}
            {shortGuid(tenant.tenantId)}
          </p>
        </div>
        <StatusBadge status={tenant.status ?? "Unknown"} />
      </div>

      <div className="mt-5 grid gap-3 md:grid-cols-3">
        <InfoBox label="Oluşturma" value={formatUtcDateTime(tenant.createdAtUtc)} />
        <InfoBox label="Suspended" value={formatUtcDateTime(tenant.suspendedAtUtc)} />
        <InfoBox label="Closed" value={formatUtcDateTime(tenant.closedAtUtc)} />
      </div>

      <PlatformTenantLifecycleActions tenant={tenant} />

      <div className="mt-6 rounded-lg border border-border bg-muted/40 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground">
              Membership snapshot
            </h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              BusinessOwner tenant-wide; BranchManager ve Staff branch scope
              taşıyabilir. Revoked terminaldir.
            </p>
          </div>
          <Button onClick={onAddMembership} variant="secondary">
            Membership ekle
          </Button>
        </div>

        <MembershipList
          memberships={tenant.memberships ?? []}
          onSuspend={onSuspendMembership}
          onRevoke={onRevokeMembership}
        />
      </div>
    </div>
  );
}

function MembershipList({
  memberships,
  onSuspend,
  onRevoke
}: {
  memberships: PlatformTenantMembership[];
  onSuspend: (membership: PlatformTenantMembership) => void;
  onRevoke: (membership: PlatformTenantMembership) => void;
}) {
  if (memberships.length === 0) {
    return <EmptyState title="Bu tenant için membership kaydı yok." />;
  }

  return (
    <div className="mt-4 grid gap-2">
      {memberships.map((membership) => {
        const isActive = membership.status === "Active";
        const isSuspended = membership.status === "Suspended";

        return (
          <article
            className="rounded-lg border border-border bg-card p-4"
            key={membership.membershipId}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium text-foreground">
                  {membership.role ?? "Rol yok"}
                </p>
                <p className="mt-1 font-mono text-xs text-muted-foreground">
                  {shortGuid(membership.userAccountId)}
                </p>
              </div>
              <StatusBadge status={membership.status ?? "Unknown"} />
            </div>
            <div className="mt-3 grid gap-1.5 text-xs text-muted-foreground sm:grid-cols-3">
              <span>Membership: {shortGuid(membership.membershipId)}</span>
              <span>Branch: {shortGuid(membership.branchId)}</span>
              <span>Oluşturma: {formatUtcDateTime(membership.createdAtUtc)}</span>
            </div>
            {isActive ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button onClick={() => onSuspend(membership)} variant="ghost" size="sm">
                  Askıya al
                </Button>
                <Button onClick={() => onRevoke(membership)} variant="ghost" size="sm">
                  İptal et
                </Button>
              </div>
            ) : null}
            {isSuspended ? (
              <div className="mt-3">
                <Button onClick={() => onRevoke(membership)} variant="ghost" size="sm">
                  İptal et
                </Button>
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}

function InfoBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-background p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-2 text-sm font-medium text-foreground">{value}</p>
    </div>
  );
}

function buildTenantHref(filters: PlatformTenantFilters) {
  const params = new URLSearchParams();

  if (filters.search) {
    params.set("search", filters.search);
  }

  if (filters.status) {
    params.set("status", filters.status);
  }

  if (filters.tenantId) {
    params.set("tenantId", filters.tenantId);
  }

  const query = params.toString();

  return query ? `${routes.platform.tenants}?${query}` : routes.platform.tenants;
}

// Sayfalama linki: mevcut filtreleri korur, hedef sayfayi ekler (page=1 -> parametre yok).
function buildTenantPageHref(filters: PlatformTenantFilters, page: number) {
  const params = new URLSearchParams();

  if (filters.search) params.set("search", filters.search);
  if (filters.status) params.set("status", filters.status);
  if (filters.tenantId) params.set("tenantId", filters.tenantId);
  if (page > 1) params.set("page", String(page));

  const query = params.toString();

  return query ? `${routes.platform.tenants}?${query}` : routes.platform.tenants;
}

function formatUtcDateTime(value?: string | null) {
  if (!value) {
    return "Yok";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Zaman okunamıyor";
  }

  return `${new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC"
  }).format(date)} UTC`;
}

function shortGuid(value?: string | null) {
  if (!value) {
    return "Yok";
  }

  return `${value.slice(0, 8)}...`;
}
