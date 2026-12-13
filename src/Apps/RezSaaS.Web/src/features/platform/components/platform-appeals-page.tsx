"use client";

import Link from "next/link";
import { useState } from "react";
import type {
  PlatformAppeal,
  PlatformAppealsFilters,
  PlatformAppealsOverview,
  PlatformClosureCase
} from "@/features/platform/api/get-platform-appeals-overview";
import {
  PlatformAppealAcceptDialog,
  PlatformAppealRejectDialog
} from "@/features/platform/components/platform-appeal-review-dialog";
import { PlatformClosureProposalDialog } from "@/features/platform/components/platform-closure-proposal-dialog";
import {
  PlatformClosureApproveDialog,
  PlatformClosureRejectDialog,
  PlatformClosureExecuteDialog
} from "@/features/platform/components/platform-closure-review-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { routes } from "@/shared/config/routes";
import { EmptyState } from "@/shared/ui/empty-state";
import { StatusBadge } from "@/shared/ui/status-badge";

type PlatformAppealsPageProps = {
  overview: PlatformAppealsOverview;
};

const appealStatusFilters = [
  { label: "Hepsi", value: undefined },
  { label: "İncelemede", value: "PendingReview" },
  { label: "Kabul edildi", value: "Accepted" },
  { label: "Reddedildi", value: "Rejected" }
];

const closureStatusFilters = [
  { label: "Hepsi", value: undefined },
  { label: "Onay bekliyor", value: "PendingApproval" },
  { label: "Onaylandı", value: "Approved" },
  { label: "İşleniyor", value: "Executing" },
  { label: "Tamamlandı", value: "Executed" },
  { label: "İtirazla kapandı", value: "CancelledByAppeal" },
  { label: "Reddedildi", value: "Rejected" }
];

export function PlatformAppealsPage({
  overview
}: PlatformAppealsPageProps) {
  const [acceptAppealId, setAcceptAppealId] = useState<string | null>(null);
  const [rejectAppealId, setRejectAppealId] = useState<string | null>(null);
  const [proposeClosureForUser, setProposeClosureForUser] = useState<string | null>(null);
  const [approveClosureCase, setApproveClosureCase] = useState<PlatformClosureCase | null>(null);
  const [rejectClosureCase, setRejectClosureCase] = useState<PlatformClosureCase | null>(null);
  const [executeClosureCase, setExecuteClosureCase] = useState<PlatformClosureCase | null>(null);
  const pendingAppealCount = overview.appeals.filter(
    (appeal) => appeal.status === "PendingReview"
  ).length;
  const activeClosureCount = overview.closureCases.filter((closureCase) =>
    ["PendingApproval", "Approved", "Executing"].includes(
      closureCase.status ?? ""
    )
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Platform · Güven ve güvenlik"
        title="İtiraz ve kapatma kuyruğu"
        description="İtiraz kabul/red, closure proposal, ikinci admin onayı, red ve execute mutasyonları buradan yürütülür. Reason zorunludur; internal reason yalnız platform yüzeyinde görünür."
      />

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard label="İtiraz" value={overview.appeals.length} />
        <MetricCard label="Bekleyen" value={pendingAppealCount} />
        <MetricCard label="Closure" value={overview.closureCases.length} />
        <MetricCard label="Aktif vaka" value={activeClosureCount} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[20rem_1fr]">
        <aside className="space-y-6">
          <AppealFilters filters={overview.filters} />
          <SafetyCard />
        </aside>

        <section className="space-y-6">
          {overview.detailNotice ? (
            <Alert className="border-[var(--rs-warning-border)] bg-[var(--rs-warning-soft)]">
              <AlertTitle>Detay uyarısı</AlertTitle>
              <AlertDescription>{overview.detailNotice}</AlertDescription>
            </Alert>
          ) : null}

          <div className="grid gap-6 xl:grid-cols-2">
            <AppealList
              appeals={overview.appeals}
              filters={overview.filters}
              selectedAppealId={overview.selectedAppeal?.appealId}
            />
            <ClosureCaseList
              closureCases={overview.closureCases}
              filters={overview.filters}
              selectedClosureCaseId={
                overview.selectedClosureCase?.closureCaseId
              }
            />
          </div>

          <DetailGrid
            appeal={overview.selectedAppeal}
            closureCase={overview.selectedClosureCase}
            onAcceptAppeal={(appealId) => setAcceptAppealId(appealId)}
            onRejectAppeal={(appealId) => setRejectAppealId(appealId)}
            onProposeClosure={(userAccountId) => setProposeClosureForUser(userAccountId)}
            onApproveClosure={(cc) => setApproveClosureCase(cc)}
            onRejectClosure={(cc) => setRejectClosureCase(cc)}
            onExecuteClosure={(cc) => setExecuteClosureCase(cc)}
          />
        </section>
      </div>

      {acceptAppealId ? (
        <PlatformAppealAcceptDialog
          appealId={acceptAppealId}
          onDismiss={() => setAcceptAppealId(null)}
        />
      ) : null}

      {rejectAppealId ? (
        <PlatformAppealRejectDialog
          appealId={rejectAppealId}
          onDismiss={() => setRejectAppealId(null)}
        />
      ) : null}

      {proposeClosureForUser ? (
        <PlatformClosureProposalDialog
          onDismiss={() => setProposeClosureForUser(null)}
          userAccountId={proposeClosureForUser}
        />
      ) : null}

      {approveClosureCase ? (
        <PlatformClosureApproveDialog
          closureCase={approveClosureCase}
          onDismiss={() => setApproveClosureCase(null)}
        />
      ) : null}

      {rejectClosureCase ? (
        <PlatformClosureRejectDialog
          closureCase={rejectClosureCase}
          onDismiss={() => setRejectClosureCase(null)}
        />
      ) : null}

      {executeClosureCase ? (
        <PlatformClosureExecuteDialog
          closureCase={executeClosureCase}
          onDismiss={() => setExecuteClosureCase(null)}
        />
      ) : null}
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
      <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-3 font-serif text-3xl font-normal tracking-tight text-foreground">
        {value}
      </p>
    </div>
  );
}

function AppealFilters({ filters }: { filters: PlatformAppealsFilters }) {
  return (
    <Card className="gap-5 py-5">
      <CardHeader className="px-5">
        <CardTitle>İnceleme filtresi</CardTitle>
        <CardDescription>
          Kullanıcıya ve duruma göre süz.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6 px-5">
        <form action={routes.platform.appeals} className="space-y-4">
          {filters.appealStatus ? (
            <input name="appealStatus" type="hidden" value={filters.appealStatus} />
          ) : null}
          {filters.closureStatus ? (
            <input
              name="closureStatus"
              type="hidden"
              value={filters.closureStatus}
            />
          ) : null}
          <div className="space-y-2">
            <Label htmlFor="userAccountId">Kullanıcı hesabı</Label>
            <Input
              className="h-11 font-mono"
              defaultValue={filters.userAccountId ?? ""}
              id="userAccountId"
              name="userAccountId"
              placeholder="Kullanıcı kimliği"
              type="search"
            />
          </div>
          <Button className="w-full" type="submit">
            Filtrele
          </Button>
        </form>

        <FilterGroup
          activeValue={filters.appealStatus}
          filters={filters}
          items={appealStatusFilters}
          kind="appealStatus"
          label="İtiraz durumu"
        />
        <FilterGroup
          activeValue={filters.closureStatus}
          filters={filters}
          items={closureStatusFilters}
          kind="closureStatus"
          label="Closure durumu"
        />
      </CardContent>
    </Card>
  );
}

function FilterGroup({
  activeValue,
  filters,
  items,
  kind,
  label
}: {
  activeValue?: string;
  filters: PlatformAppealsFilters;
  items: { label: string; value?: string }[];
  kind: "appealStatus" | "closureStatus";
  label: string;
}) {
  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
        {label}
      </p>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => {
          const active =
            activeValue === item.value || (!activeValue && !item.value);

          return (
            <Link
              className={
                active
                  ? "rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
                  : "rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-muted/50 hover:text-foreground"
              }
              href={buildAppealsHref({
                ...filters,
                appealId: undefined,
                closureCaseId: undefined,
                [kind]: item.value
              })}
              key={item.label}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function SafetyCard() {
  return (
    <Card className="gap-5 py-5">
      <CardHeader className="px-5">
        <CardTitle>Karar kapısı</CardTitle>
        <CardDescription>
          Bu ekran platform-global çalışır ve tenant header göndermez.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-3 px-5">
        <RuleLine text="Accept/reject, closure approve/reject ve execute mutationları açıldı." />
        <RuleLine text="Hesap kapatma için iki farklı platform yöneticisinin onayı, müşteriye ulaşmış bildirim ve dolmuş itiraz süresi gerekir." />
        <RuleLine text="Internal reason yalnız platform yüzeyinde görünür; müşteri yüzeyine CustomerNotice gider." />
      </CardContent>
    </Card>
  );
}

function RuleLine({ text }: { text: string }) {
  return (
    <p className="rounded-lg border border-border bg-muted/40 p-3 text-sm leading-6 text-muted-foreground">
      {text}
    </p>
  );
}

function AppealList({
  appeals,
  filters,
  selectedAppealId
}: {
  appeals: PlatformAppeal[];
  filters: PlatformAppealsFilters;
  selectedAppealId?: string;
}) {
  return (
    <Card className="gap-5 py-5">
      <CardHeader className="px-5">
        <CardTitle>İtiraz kuyruğu</CardTitle>
        <CardDescription>
          Müşteri beyanı ve review sonucu aynı kayıt üzerinde izlenir.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-5">
        {appeals.length === 0 ? (
          <EmptyState title="Bu filtreyle itiraz bulunamadı." />
        ) : (
          <div className="grid gap-3">
            {appeals.map((appeal) => (
              <Link
                className={
                  selectedAppealId === appeal.appealId
                    ? "rounded-xl border border-primary bg-muted/40 p-4 shadow-xs"
                    : "rounded-xl border border-border bg-card p-4 transition hover:bg-muted/50"
                }
                href={buildAppealsHref({
                  ...filters,
                  appealId: appeal.appealId,
                  closureCaseId: undefined
                })}
                key={appeal.appealId}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <StatusBadge status={appeal.status ?? "Unknown"} />
                  <span className="font-mono text-xs text-muted-foreground">
                    {shortGuid(appeal.appealId)}
                  </span>
                </div>
                <h3 className="mt-4 text-base font-semibold tracking-tight text-foreground">
                  {getTargetTypeCopy(appeal.targetType)} ·{" "}
                  {shortGuid(appeal.targetId)}
                </h3>
                <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">
                  {appeal.statement || "Müşteri beyanı yok."}
                </p>
                <p className="mt-3 text-xs text-muted-foreground">
                  Kullanıcı:{" "}
                  <Link
                    className="font-mono underline underline-offset-2 hover:text-foreground"
                    href={`/platform/abuse/kullanici/${appeal.userAccountId}`}
                  >
                    {shortGuid(appeal.userAccountId)}
                  </Link>
                </p>
              </Link>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ClosureCaseList({
  closureCases,
  filters,
  selectedClosureCaseId
}: {
  closureCases: PlatformClosureCase[];
  filters: PlatformAppealsFilters;
  selectedClosureCaseId?: string;
}) {
  return (
    <Card className="gap-5 py-5">
      <CardHeader className="px-5">
        <CardTitle>Hesap kapatma vakaları</CardTitle>
        <CardDescription>
          Kalıcı hesap kapatma saga durumları ve mutasyonları.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-5">
        {closureCases.length === 0 ? (
          <EmptyState title="Bu filtreyle hesap kapatma vakası bulunamadı." />
        ) : (
          <div className="grid gap-3">
            {closureCases.map((closureCase) => (
              <Link
                className={
                  selectedClosureCaseId === closureCase.closureCaseId
                    ? "rounded-xl border border-primary bg-muted/40 p-4 shadow-xs"
                    : "rounded-xl border border-border bg-card p-4 transition hover:bg-muted/50"
                }
                href={buildAppealsHref({
                  ...filters,
                  appealId: undefined,
                  closureCaseId: closureCase.closureCaseId
                })}
                key={closureCase.closureCaseId}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <StatusBadge status={closureCase.status ?? "Unknown"} />
                  <span className="font-mono text-xs text-muted-foreground">
                    {shortGuid(closureCase.closureCaseId)}
                  </span>
                </div>
                <h3 className="mt-4 text-base font-semibold tracking-tight text-foreground">
                  Kullanıcı ·{" "}
                  <Link
                    className="font-mono underline underline-offset-2 hover:text-muted-foreground"
                    href={`/platform/abuse/kullanici/${closureCase.userAccountId}`}
                  >
                    {shortGuid(closureCase.userAccountId)}
                  </Link>
                </h3>
                <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">
                  {closureCase.internalReason || "Internal reason yok."}
                </p>
              </Link>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function DetailGrid({
  appeal,
  closureCase,
  onAcceptAppeal,
  onRejectAppeal,
  onProposeClosure,
  onApproveClosure,
  onRejectClosure,
  onExecuteClosure
}: {
  appeal: PlatformAppeal | null;
  closureCase: PlatformClosureCase | null;
  onAcceptAppeal: (appealId: string) => void;
  onRejectAppeal: (appealId: string) => void;
  onProposeClosure: (userAccountId: string) => void;
  onApproveClosure: (closureCase: PlatformClosureCase) => void;
  onRejectClosure: (closureCase: PlatformClosureCase) => void;
  onExecuteClosure: (closureCase: PlatformClosureCase) => void;
}) {
  if (!appeal && !closureCase) {
    return (
      <Card className="border-dashed">
        <CardContent>
          <EmptyState
            title="Detay seçilmedi"
            description="Listeden bir itiraz veya hesap kapatma vakası seçtiğinde ayrıntılar burada görünür."
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      {appeal ? (
        <AppealDetailCard
          appeal={appeal}
          onAccept={() => appeal.appealId && onAcceptAppeal(appeal.appealId)}
          onReject={() => appeal.appealId && onRejectAppeal(appeal.appealId)}
        />
      ) : null}
      {closureCase ? (
        <ClosureDetailCard
          closureCase={closureCase}
          onProposeClosure={() =>
            closureCase.userAccountId &&
            onProposeClosure(closureCase.userAccountId)
          }
          onApprove={() => onApproveClosure(closureCase)}
          onReject={() => onRejectClosure(closureCase)}
          onExecute={() => onExecuteClosure(closureCase)}
        />
      ) : null}
    </div>
  );
}

function AppealDetailCard({
  appeal,
  onAccept,
  onReject
}: {
  appeal: PlatformAppeal;
  onAccept: () => void;
  onReject: () => void;
}) {
  const isPending = appeal.status === "PendingReview";

  return (
    <Card className="gap-5 py-5">
      <CardHeader className="px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <CardTitle>İtiraz detayı</CardTitle>
            <CardDescription>
              {getTargetTypeCopy(appeal.targetType)} ·{" "}
              {shortGuid(appeal.targetId)}
            </CardDescription>
          </div>
          <StatusBadge status={appeal.status ?? "Unknown"} />
        </div>
      </CardHeader>

      <CardContent className="space-y-5 px-5">
        <div className="grid gap-3 md:grid-cols-2">
          <InfoBox label="Appeal" value={shortGuid(appeal.appealId)} />
          <InfoBox label="User" value={shortGuid(appeal.userAccountId)} />
          <InfoBox label="Created" value={formatUtcDateTime(appeal.createdAtUtc)} />
          <InfoBox
            label="Reviewed"
            value={formatUtcDateTime(appeal.reviewedAtUtc)}
          />
        </div>

        <TextBlock label="Müşteri beyanı" value={appeal.statement} />
        <TextBlock label="Review reason" value={appeal.reviewReason} />

        {isPending ? (
          <div className="flex flex-wrap gap-3">
            <Button onClick={onAccept}>İtirazı kabul et</Button>
            <Button onClick={onReject} variant="outline">
              İtirazı reddet
            </Button>
          </div>
        ) : (
          <p className="rounded-lg border border-border bg-muted/40 p-4 text-sm leading-6 text-muted-foreground">
            Kabul edilen itiraz strike/sanction revoke eder veya closure
            case&apos;i `CancelledByAppeal` durumuna taşır.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function ClosureDetailCard({
  closureCase,
  onProposeClosure,
  onApprove,
  onReject,
  onExecute
}: {
  closureCase: PlatformClosureCase;
  onProposeClosure: () => void;
  onApprove: () => void;
  onReject: () => void;
  onExecute: () => void;
}) {
  const status = closureCase.status;
  const canApprove = status === "PendingApproval";
  const canReject = status === "PendingApproval" || status === "Approved";
  const canExecute = status === "Approved";

  return (
    <Card className="gap-5 py-5">
      <CardHeader className="px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <CardTitle>Hesap kapatma ayrıntısı</CardTitle>
            <CardDescription>
              Kullanıcı · {shortGuid(closureCase.userAccountId)}
            </CardDescription>
          </div>
          <StatusBadge status={status ?? "Unknown"} />
        </div>
      </CardHeader>

      <CardContent className="space-y-5 px-5">
        <div className="grid gap-3 md:grid-cols-2">
          <InfoBox
            label="Closure"
            value={shortGuid(closureCase.closureCaseId)}
          />
          <InfoBox
            label="Proposed by"
            value={shortGuid(closureCase.proposedByUserAccountId)}
          />
          <InfoBox
            label="Notice delivered"
            value={formatUtcDateTime(closureCase.customerNoticeDeliveredAtUtc)}
          />
          <InfoBox
            label="Execution eligible"
            value={formatUtcDateTime(closureCase.eligibleForExecutionAtUtc)}
          />
          <InfoBox
            label="Decided"
            value={formatUtcDateTime(closureCase.decidedAtUtc)}
          />
          <InfoBox
            label="Executed"
            value={formatUtcDateTime(closureCase.executedAtUtc)}
          />
        </div>

        <TextBlock label="Internal reason" value={closureCase.internalReason} />
        <TextBlock label="Customer notice" value={closureCase.customerNotice} />
        <TextBlock label="Decision reason" value={closureCase.decisionReason} />

        <div className="flex flex-wrap gap-3">
          {canApprove ? (
            <Button onClick={onApprove} variant="destructive">
              Closure onayla
            </Button>
          ) : null}
          {canReject ? (
            <Button onClick={onReject} variant="outline">
              Closure reddet
            </Button>
          ) : null}
          {canExecute ? (
            <Button onClick={onExecute} variant="destructive">
              Execution başlat
            </Button>
          ) : null}
          <Button onClick={onProposeClosure} variant="outline">
            Yeni closure öner
          </Button>
        </div>

        <p className="rounded-lg border border-border bg-muted/40 p-4 text-sm leading-6 text-muted-foreground">
          Execute için `Approved` vaka, teslim edilmiş notice, dolmuş itiraz
          penceresi, açık itiraz olmaması ve execution anında tekrar hesaplanan
          High risk gerekir.
        </p>
      </CardContent>
    </Card>
  );
}

function InfoBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-muted/40 p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-2 break-all font-mono text-sm font-medium text-foreground">
        {value}
      </p>
    </div>
  );
}

function TextBlock({
  label,
  value
}: {
  label: string;
  value?: string | null;
}) {
  return (
    <div className="rounded-lg border border-border bg-muted/40 p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-foreground">
        {value || "Kayıt yok."}
      </p>
    </div>
  );
}

function buildAppealsHref(filters: PlatformAppealsFilters) {
  const params = new URLSearchParams();

  setParam(params, "userAccountId", filters.userAccountId);
  setParam(params, "appealStatus", filters.appealStatus);
  setParam(params, "closureStatus", filters.closureStatus);
  setParam(params, "appealId", filters.appealId);
  setParam(params, "closureCaseId", filters.closureCaseId);

  const query = params.toString();

  return query ? `${routes.platform.appeals}?${query}` : routes.platform.appeals;
}

function setParam(params: URLSearchParams, key: string, value?: string | null) {
  if (value) {
    params.set(key, value);
  }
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
