"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import type {
  PlatformAbuseAppeal,
  PlatformAbuseEvent,
  PlatformAbuseOverview,
  PlatformAbuseReport,
  PlatformClosureCase,
  PlatformReconciliation
} from "@/features/platform/api/get-platform-abuse-overview";
import {
  PlatformReportConfirmDialog,
  PlatformReportDismissDialog
} from "@/features/platform/components/platform-report-review-dialog";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { StatusBadge } from "@/shared/ui/status-badge";

type PlatformAbusePageProps = {
  overview: PlatformAbuseOverview;
};

export function PlatformAbusePage({
  overview
}: PlatformAbusePageProps) {
  const [confirmReportId, setConfirmReportId] = useState<string | null>(null);
  const [dismissReportId, setDismissReportId] = useState<string | null>(null);
  const reconciliation = overview.reconciliation;
  const criticalCount =
    (reconciliation?.failedNotificationCount ?? 0) +
    (reconciliation?.staleProcessingNotificationCount ?? 0) +
    (reconciliation?.callbackPendingNotificationCount ?? 0) +
    (reconciliation?.notificationOverdueClosureCount ?? 0) +
    (reconciliation?.executionStalledClosureCount ?? 0);

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <PageHeader
        eyebrow="Platform yönetimi"
        title="Kötüye kullanım ve itirazlar"
        description="İşletme bildirimlerini onayla veya reddet. İhlal kaydı, ceza ve hesap kapatma işlemleri kullanıcı detay sayfasındadır."
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard label="Bekleyen rapor" value={overview.reports.length} />
        <MetricCard label="Bekleyen itiraz" value={overview.appeals.length} />
        <MetricCard label="Hesap kapatma" value={overview.closureCases.length} />
        <MetricCard label="Operasyon sinyali" value={criticalCount} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[1fr_24rem]">
        <section className="space-y-6">
          <PlatformSection
            description="İşletme kötüye kullanım bildirimleri tek başına yaptırım üretmez; platform yöneticisinin incelemesini bekler."
            title="Bekleyen işletme bildirimleri"
          >
            <ReportList
              onConfirm={(reportId) => setConfirmReportId(reportId)}
              onDismiss={(reportId) => setDismissReportId(reportId)}
              reports={overview.reports}
            />
          </PlatformSection>

          <PlatformSection
            description="Customer appeal kayıtları müşteri-safe response yüzeyinden bağımsız, platform inceleme kuyruğudur."
            title="Bekleyen müşteri itirazları"
          >
            <AppealList appeals={overview.appeals} />
          </PlatformSection>
        </section>

        <aside className="space-y-6">
          <ReconciliationCard reconciliation={reconciliation} />
          <ClosureCaseCard closureCases={overview.closureCases} />
          <EventCard events={overview.events} />
        </aside>
      </div>

      {confirmReportId ? (
        <PlatformReportConfirmDialog
          onDismiss={() => setConfirmReportId(null)}
          reportId={confirmReportId}
        />
      ) : null}

      {dismissReportId ? (
        <PlatformReportDismissDialog
          onDismiss={() => setDismissReportId(null)}
          reportId={dismissReportId}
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

function PlatformSection({
  children,
  description,
  title
}: {
  children: ReactNode;
  description: string;
  title: string;
}) {
  return (
    <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        <p className="text-sm leading-6 text-muted-foreground">{description}</p>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function ReportList({
  onConfirm,
  onDismiss,
  reports
}: {
  onConfirm: (reportId: string) => void;
  onDismiss: (reportId: string) => void;
  reports: PlatformAbuseReport[];
}) {
  if (reports.length === 0) {
    return <EmptyState title="Bekleyen işletme bildirimi yok." />;
  }

  return (
    <div className="grid gap-3">
      {reports.map((report) => (
        <article
          className="rounded-xl border border-border bg-background p-4 sm:p-5"
          key={report.reportId}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <StatusBadge status={report.status ?? "PendingReview"} />
            <span className="font-mono text-xs text-muted-foreground">
              {shortGuid(report.reportId)}
            </span>
          </div>
          <h3 className="mt-4 text-base font-semibold text-foreground">
            {report.reasonCode ?? "Reason yok"}
          </h3>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {report.note || "Operasyon notu girilmemiş."}
          </p>
          <div className="mt-4 grid gap-2 text-xs text-muted-foreground sm:grid-cols-3">
            <span>Tenant: {shortGuid(report.tenantId)}</span>
            <span>Talep: {shortGuid(report.appointmentRequestId)}</span>
            <span>Oluşturma: {formatUtcDateTime(report.createdAtUtc)}</span>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-4">
            <span className="text-xs text-muted-foreground">
              Kullanıcı:{" "}
              <Link
                className="font-mono underline underline-offset-2 hover:text-foreground"
                href={`/platform/abuse/kullanici/${report.reportedUserAccountId}`}
              >
                {shortGuid(report.reportedUserAccountId)}
              </Link>
            </span>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <Button
                onClick={() => onConfirm(report.reportId!)}
                variant="danger"
              >
                Strike oluştur
              </Button>
              <Button
                onClick={() => onDismiss(report.reportId!)}
                variant="secondary"
              >
                Reddet
              </Button>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

function AppealList({ appeals }: { appeals: PlatformAbuseAppeal[] }) {
  if (appeals.length === 0) {
    return <EmptyState title="Bekleyen müşteri itirazı yok." />;
  }

  return (
    <div className="grid gap-3">
      {appeals.map((appeal) => (
        <article
          className="rounded-xl border border-border bg-background p-4 sm:p-5"
          key={appeal.appealId}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <StatusBadge status={appeal.status ?? "PendingReview"} />
            <span className="font-mono text-xs text-muted-foreground">
              {shortGuid(appeal.appealId)}
            </span>
          </div>
          <h3 className="mt-4 text-base font-semibold text-foreground">
            {getTargetTypeCopy(appeal.targetType)} · {shortGuid(appeal.targetId)}
          </h3>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {appeal.statement || "Açıklama yok."}
          </p>
          <p className="mt-4 text-xs text-muted-foreground">
            Kullanıcı:{" "}
            <Link
              className="font-mono underline underline-offset-2 hover:text-foreground"
              href={`/platform/abuse/kullanici/${appeal.userAccountId}`}
            >
              {shortGuid(appeal.userAccountId)}
            </Link>{" "}
            · Oluşturma: {formatUtcDateTime(appeal.createdAtUtc)}
          </p>
        </article>
      ))}
    </div>
  );
}

function ReconciliationCard({
  reconciliation
}: {
  reconciliation: PlatformReconciliation | null;
}) {
  if (!reconciliation) {
    return (
      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-base font-semibold text-foreground">
          Operasyon sağlığı
        </h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Reconciliation snapshot alınamadı.
        </p>
      </section>
    );
  }

  const signals = [
    ["Failed notification", reconciliation.failedNotificationCount ?? 0],
    ["Stale processing", reconciliation.staleProcessingNotificationCount ?? 0],
    ["Callback pending", reconciliation.callbackPendingNotificationCount ?? 0],
    ["Closure overdue", reconciliation.notificationOverdueClosureCount ?? 0],
    ["Execution stalled", reconciliation.executionStalledClosureCount ?? 0]
  ] as const;

  return (
    <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-foreground">
          Operasyon sağlığı
        </h2>
        <p className="text-sm leading-6 text-muted-foreground">
          Snapshot: {formatUtcDateTime(reconciliation.evaluatedAtUtc)}
        </p>
      </div>
      <div className="mt-5 space-y-3">
        <StatusBadge status={reconciliation.status ?? "Unknown"} />
        {signals.map(([label, value]) => (
          <div
            className="flex min-h-11 items-center justify-between rounded-lg border border-border bg-muted/40 px-4 py-2.5 text-sm"
            key={label}
          >
            <span className="text-muted-foreground">{label}</span>
            <span className="font-semibold text-foreground">{value}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function ClosureCaseCard({
  closureCases
}: {
  closureCases: PlatformClosureCase[];
}) {
  return (
    <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-foreground">Closure cases</h2>
        <p className="text-sm leading-6 text-muted-foreground">
          Execute/review aksiyonları bu ilk dilimde kapalıdır.
        </p>
      </div>
      <div className="mt-5 space-y-3">
        {closureCases.length === 0 ? (
          <EmptyState title="Hesap kapatma kaydı yok." />
        ) : (
          closureCases.map((closureCase) => (
            <div
              className="rounded-lg border border-border bg-muted/40 p-4 text-sm"
              key={closureCase.closureCaseId}
            >
              <StatusBadge status={closureCase.status ?? "Unknown"} />
              <p className="mt-3 font-medium text-foreground">
                {shortGuid(closureCase.closureCaseId)}
              </p>
              <p className="mt-2 line-clamp-3 text-muted-foreground">
                {closureCase.internalReason || "Internal reason yok."}
              </p>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

function EventCard({ events }: { events: PlatformAbuseEvent[] }) {
  return (
    <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-foreground">
          Son abuse eventleri
        </h2>
        <p className="text-sm leading-6 text-muted-foreground">
          Raw details JSON bu overview ekranında gösterilmez.
        </p>
      </div>
      <div className="mt-5 space-y-3">
        {events.length === 0 ? (
          <EmptyState title="Kötüye kullanım olayı yok." />
        ) : (
          events.slice(0, 8).map((event) => (
            <div
              className="rounded-lg border border-border bg-muted/40 p-4 text-sm"
              key={event.eventId}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge status={event.severity ?? "Unknown"} />
                <span className="font-mono text-xs text-muted-foreground">
                  {shortGuid(event.eventId)}
                </span>
              </div>
              <p className="mt-3 font-medium text-foreground">
                {event.eventType ?? "Event"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                User:{" "}
                <Link
                  className="font-mono underline underline-offset-2 hover:text-foreground"
                  href={`/platform/abuse/kullanici/${event.userAccountId}`}
                >
                  {shortGuid(event.userAccountId)}
                </Link>{" "}
                · {formatUtcDateTime(event.occurredAtUtc)}
              </p>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

function getTargetTypeCopy(targetType?: string | null) {
  if (targetType === "UserStrike") {
    return "Uyarı";
  }

  if (targetType === "UserSanction") {
    return "Yaptırım";
  }

  if (targetType === "AccountClosureCase") {
    return "Hesap kapatma";
  }

  return targetType ?? "Kayıt";
}

function formatUtcDateTime(value?: string | null) {
  if (!value) {
    return "Zaman yok";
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
    return "Bilgi yok";
  }

  return `${value.slice(0, 8)}...`;
}
