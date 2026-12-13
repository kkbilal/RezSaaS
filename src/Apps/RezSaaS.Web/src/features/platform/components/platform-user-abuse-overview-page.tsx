"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type {
  PlatformUserAbuseOverview,
  PlatformUserSanction,
  PlatformUserStrike
} from "@/features/platform/api/get-platform-user-abuse-overview";
import { PlatformSanctionApplyDialog } from "@/features/platform/components/platform-sanction-apply-dialog";
import { apiClient } from "@/shared/api/client";
import { Button } from "@/shared/ui/button";
import {
  DialogFormPanel,
  DialogOverlay
} from "@/shared/ui/dialog";
import { EmptyState } from "@/shared/ui/empty-state";
import { StatusBadge } from "@/shared/ui/status-badge";
import { PageHeader } from "@/components/ui/page-header";

type PlatformUserAbuseOverviewPageProps = {
  overview: PlatformUserAbuseOverview;
};

export function PlatformUserAbuseOverviewPage({
  overview
}: PlatformUserAbuseOverviewPageProps) {
  const [showSanctionApply, setShowSanctionApply] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<{
    kind: "strike";
    strike: PlatformUserStrike;
  } | {
    kind: "sanction";
    sanction: PlatformUserSanction;
  } | null>(null);

  const activeStrikes = overview.strikes.filter((s) => s.isActive);
  const activeSanctions = overview.sanctions.filter((s) => s.isActive);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <PageHeader
        eyebrow="Platform · Kullanıcı incelemesi"
        title={shortGuid(overview.userAccountId)}
        description="Kullanıcının bildirimleri, ihlal kayıtları ve ceza geçmişi."
        actions={
          <Button onClick={() => setShowSanctionApply(true)} variant="danger">
            Yaptırım uygula
          </Button>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">
            Risk seviyesi
          </p>
          <div className="mt-3">
            {overview.risk ? (
              <StatusBadge status={overview.risk.level ?? "Unknown"} />
            ) : (
              <span className="text-sm text-muted-foreground">Bilgi yok</span>
            )}
          </div>
        </div>

        <StatTile
          label="Aktif strike"
          value={overview.risk?.activeStrikeCount ?? activeStrikes.length}
          hint={`${overview.strikes.length} toplam kayıt`}
        />
        <StatTile
          label="Aktif yaptırım"
          value={activeSanctions.length}
          hint={`${overview.sanctions.length} toplam kayıt`}
        />
        <StatTile
          label="İşletme bildirimi"
          value={overview.reports.length}
          hint={`${overview.events.length} event kaydı`}
        />
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-foreground">
              Strike kayıtları
            </h2>
            <p className="text-sm text-muted-foreground">
              {activeStrikes.length > 0
                ? `${activeStrikes.length} aktif strike`
                : "Aktif strike yok"}
            </p>
          </div>
          <div className="mt-5 space-y-3">
            {overview.strikes.length === 0 ? (
              <EmptyState
                className="py-8"
                title="Strike kaydı yok"
                description="Bu kullanıcı için henüz strike verilmemiş."
              />
            ) : (
              overview.strikes.map((strike) => (
                <StrikeCard
                  key={strike.strikeId}
                  onRevoke={() =>
                    setRevokeTarget({ kind: "strike", strike })
                  }
                  strike={strike}
                />
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-foreground">
              Yaptırım kayıtları
            </h2>
            <p className="text-sm text-muted-foreground">
              {activeSanctions.length > 0
                ? `${activeSanctions.length} aktif yaptırım`
                : "Aktif yaptırım yok"}
            </p>
          </div>
          <div className="mt-5 space-y-3">
            {overview.sanctions.length === 0 ? (
              <EmptyState
                className="py-8"
                title="Yaptırım kaydı yok"
                description="Bu kullanıcı için henüz yaptırım uygulanmamış."
              />
            ) : (
              overview.sanctions.map((sanction) => (
                <SanctionCard
                  key={sanction.sanctionId}
                  onRevoke={() =>
                    setRevokeTarget({
                      kind: "sanction",
                      sanction
                    })
                  }
                  sanction={sanction}
                />
              ))
            )}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-foreground">
            Abuse raporları
          </h2>
          <p className="text-sm text-muted-foreground">
            {overview.reports.length} kayıt
          </p>
        </div>
        <div className="mt-5 space-y-3">
          {overview.reports.length === 0 ? (
            <EmptyState
              className="py-8"
              title="Rapor kaydı yok"
              description="Bu kullanıcı için gönderilmiş işletme bildirimi yok."
            />
          ) : (
            overview.reports.map((report) => (
              <div
                className="rounded-lg border border-border bg-background p-4 text-sm transition-colors hover:bg-muted/50"
                key={report.reportId}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge status={report.status ?? "PendingReview"} />
                  <span className="font-mono text-xs text-muted-foreground">
                    {shortGuid(report.reportId)}
                  </span>
                </div>
                <p className="mt-3 font-medium text-foreground">
                  {report.reasonCode ?? "Bilgi yok"}
                </p>
                <p className="mt-2 leading-6 text-muted-foreground">
                  {report.note || "Not girilmemiş."}
                </p>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-foreground">
            Abuse event geçmişi
          </h2>
          <p className="text-sm text-muted-foreground">Son 10 kayıt</p>
        </div>
        <div className="mt-5 space-y-3">
          {overview.events.length === 0 ? (
            <EmptyState
              className="py-8"
              title="Event kaydı yok"
              description="Bu kullanıcı için kötüye kullanım olayı yok."
            />
          ) : (
            overview.events.slice(0, 10).map((event) => (
              <div
                className="rounded-lg border border-border bg-background p-4 text-sm transition-colors hover:bg-muted/50"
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
                  {formatUtcDateTime(event.occurredAtUtc)}
                </p>
              </div>
            ))
          )}
        </div>
      </section>

      {showSanctionApply ? (
        <PlatformSanctionApplyDialog
          onDismiss={() => setShowSanctionApply(false)}
          userAccountId={overview.userAccountId}
        />
      ) : null}

      {revokeTarget?.kind === "strike" ? (
        <PlatformStrikeRevokeDialog
          onDismiss={() => setRevokeTarget(null)}
          strike={revokeTarget.strike}
          userAccountId={overview.userAccountId}
        />
      ) : null}

      {revokeTarget?.kind === "sanction" ? (
        <PlatformSanctionRevokeDialog
          onDismiss={() => setRevokeTarget(null)}
          sanction={revokeTarget.sanction}
          userAccountId={overview.userAccountId}
        />
      ) : null}
    </div>
  );
}

function StatTile({
  hint,
  label,
  value
}: {
  hint?: string;
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
      <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-2 font-serif text-3xl font-normal tracking-tight text-foreground">
        {value}
      </p>
      {hint ? (
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

function StrikeCard({
  onRevoke,
  strike
}: {
  onRevoke: () => void;
  strike: PlatformUserStrike;
}) {
  return (
    <div className="rounded-lg border border-border bg-background p-4 text-sm transition-colors hover:bg-muted/50">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusBadge status={strike.isActive ? "Active" : "Revoked"} />
        <span className="font-mono text-xs text-muted-foreground">
          {shortGuid(strike.strikeId)}
        </span>
      </div>
      <p className="mt-3 font-medium text-foreground">
        {strike.reasonCode ?? "Bilgi yok"}
      </p>
      <div className="mt-2 grid gap-1 text-xs text-muted-foreground">
        <span>Oluşturma: {formatUtcDateTime(strike.issuedAtUtc)}</span>
        <span>Bitiş: {formatUtcDateTime(strike.expiresAtUtc)}</span>
        {strike.revokedAtUtc ? (
          <span>
            Geri alınma: {formatUtcDateTime(strike.revokedAtUtc)} ·{" "}
            {strike.revocationReason}
          </span>
        ) : null}
      </div>
      {strike.isActive ? (
        <Button className="mt-3" onClick={onRevoke} variant="ghost" size="sm">
          Geri al
        </Button>
      ) : null}
    </div>
  );
}

function SanctionCard({
  onRevoke,
  sanction
}: {
  onRevoke: () => void;
  sanction: PlatformUserSanction;
}) {
  return (
    <div className="rounded-lg border border-border bg-background p-4 text-sm transition-colors hover:bg-muted/50">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusBadge status={sanction.type ?? "Unknown"} />
        <StatusBadge status={sanction.isActive ? "Active" : "Revoked"} />
      </div>
      <p className="mt-3 font-medium text-foreground">
        {sanction.reason ?? "Bilgi yok"}
      </p>
      <div className="mt-2 grid gap-1 text-xs text-muted-foreground">
        <span>Başlangıç: {formatUtcDateTime(sanction.startsAtUtc)}</span>
        {sanction.endsAtUtc ? (
          <span>Bitiş: {formatUtcDateTime(sanction.endsAtUtc)}</span>
        ) : null}
        {sanction.revokedAtUtc ? (
          <span>
            Geri alınma: {formatUtcDateTime(sanction.revokedAtUtc)} ·{" "}
            {sanction.revocationReason}
          </span>
        ) : null}
      </div>
      {sanction.isActive ? (
        <Button className="mt-3" onClick={onRevoke} variant="ghost" size="sm">
          Geri al
        </Button>
      ) : null}
    </div>
  );
}

function PlatformStrikeRevokeDialog({
  onDismiss,
  strike,
  userAccountId
}: {
  onDismiss: () => void;
  strike: PlatformUserStrike;
  userAccountId: string;
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 3600);
  }

  async function handleRevoke(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!reason.trim()) {
      showToast("Geri alma nedeni zorunludur.");
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await apiClient.POST(
        "/api/admin/abuse/users/{userAccountId}/strikes/{strikeId}/revoke",
        {
          body: { reason: reason.trim() },
          params: {
            path: {
              userAccountId,
              strikeId: strike.strikeId ?? "",
            }
          }
        }
      );

      if (!result.response.ok) {
        showToast(getRevokeErrorCopy(result.response.status));
        return;
      }

      onDismiss();
      showToast("Strike geri alındı.");
      router.refresh();
    } catch {
      showToast("Strike geri alma şu anda uygulanamadı.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <DialogOverlay onEscapeKeyDown={onDismiss}>
      <DialogFormPanel onSubmit={(event) => void handleRevoke(event)}>
        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-foreground">
            Strike geri al
          </h2>
          <p className="text-sm leading-6 text-muted-foreground">
            Strike: {shortGuid(strike.strikeId)} · {strike.reasonCode}
          </p>
        </div>
        <div className="mt-6 grid gap-4">
          <div className="grid gap-2">
            <label
              htmlFor="strike-revoke-reason"
              className="text-sm font-medium text-foreground"
            >
              Geri alma nedeni
            </label>
            <textarea
              id="strike-revoke-reason"
              className="min-h-32 rounded-lg border border-border bg-background px-4 py-3 text-sm leading-6 text-foreground outline-none transition focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
              maxLength={300}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Geri alma gerekçesini yaz."
              required
              value={reason}
            />
          </div>
        </div>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Button disabled={isSubmitting} onClick={onDismiss} type="button" variant="secondary">
            Vazgeç
          </Button>
          <Button disabled={isSubmitting || !reason.trim()} type="submit" variant="secondary">
            {isSubmitting ? "Geri alınıyor" : "Strike geri al"}
          </Button>
        </div>
      </DialogFormPanel>
      {toast ? (
        <div className="fixed bottom-5 left-1/2 z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 rounded-full border border-border bg-card px-5 py-3 text-sm text-foreground shadow-sm">
          {toast}
        </div>
      ) : null}
    </DialogOverlay>
  );
}

function PlatformSanctionRevokeDialog({
  onDismiss,
  sanction,
  userAccountId
}: {
  onDismiss: () => void;
  sanction: PlatformUserSanction;
  userAccountId: string;
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 3600);
  }

  async function handleRevoke(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!reason.trim()) {
      showToast("Geri alma nedeni zorunludur.");
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await apiClient.POST(
        "/api/admin/abuse/users/{userAccountId}/sanctions/{sanctionId}/revoke",
        {
          body: { reason: reason.trim() },
          params: {
            path: {
              sanctionId: sanction.sanctionId ?? "",
              userAccountId
            }
          }
        }
      );

      if (!result.response.ok) {
        showToast(getRevokeErrorCopy(result.response.status));
        return;
      }

      onDismiss();
      showToast("Yaptırım geri alındı.");
      router.refresh();
    } catch {
      showToast("Yaptırım geri alma şu anda uygulanamadı.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <DialogOverlay onEscapeKeyDown={onDismiss}>
      <DialogFormPanel onSubmit={(event) => void handleRevoke(event)}>
        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-foreground">
            Yaptırım geri al
          </h2>
          <p className="text-sm leading-6 text-muted-foreground">
            {sanction.type}: {sanction.reason}
          </p>
        </div>
        <div className="mt-6 grid gap-4">
          <div className="grid gap-2">
            <label
              htmlFor="sanction-revoke-reason"
              className="text-sm font-medium text-foreground"
            >
              Geri alma nedeni
            </label>
            <textarea
              id="sanction-revoke-reason"
              className="min-h-32 rounded-lg border border-border bg-background px-4 py-3 text-sm leading-6 text-foreground outline-none transition focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
              maxLength={300}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Geri alma gerekçesini yaz."
              required
              value={reason}
            />
          </div>
        </div>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Button disabled={isSubmitting} onClick={onDismiss} type="button" variant="secondary">
            Vazgeç
          </Button>
          <Button disabled={isSubmitting || !reason.trim()} type="submit" variant="secondary">
            {isSubmitting ? "Geri alınıyor" : "Yaptırımı geri al"}
          </Button>
        </div>
      </DialogFormPanel>
      {toast ? (
        <div className="fixed bottom-5 left-1/2 z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 rounded-full border border-border bg-card px-5 py-3 text-sm text-foreground shadow-sm">
          {toast}
        </div>
      ) : null}
    </DialogOverlay>
  );
}

function getRevokeErrorCopy(status: number) {
  if (status === 400) {
    return "Geri alma isteği geçerli değil.";
  }
  if (status === 401) {
    return "Oturumun düşmüş görünüyor. Tekrar giriş yap.";
  }
  if (status === 403) {
    return "Bu işlem için ek güvenlik doğrulaması gerekiyor. Doğrulamayı yenileyip tekrar dene.";
  }
  if (status === 404) {
    return "Kayıt bulunamadı.";
  }
  if (status === 409) {
    return "Kayıt zaten geri alınmış olabilir.";
  }
  if (status === 422) {
    return "Bu işlem kurallar gereği uygulanamıyor.";
  }
  if (status === 429) {
    return "Çok sık deneme yaptın, biraz bekleyip tekrar dene.";
  }
  return "Geri alma uygulanamadı.";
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
