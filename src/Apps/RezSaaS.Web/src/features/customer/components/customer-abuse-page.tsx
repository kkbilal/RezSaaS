"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  CustomerAbuseAppeal,
  CustomerAbuseOverview,
  CustomerClosureCase,
  CustomerSanction,
  CustomerStrike
} from "@/features/customer/api/get-abuse-overview";
import { apiClient } from "@/shared/api/client";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { StatusBadge } from "@/shared/ui/status-badge";
import { PageHeader } from "@/components/ui/page-header";

type AppealTargetType = "UserStrike" | "UserSanction" | "AccountClosureCase";

type AppealTarget = {
  description: string;
  existingAppeal?: CustomerAbuseAppeal;
  targetId: string;
  targetType: AppealTargetType;
  title: string;
};

type AppealDraft = {
  statement: string;
  target: AppealTarget;
};

type CustomerAbusePageProps = {
  overview: CustomerAbuseOverview;
};

export function CustomerAbusePage({
  overview
}: CustomerAbusePageProps) {
  const router = useRouter();
  const [appeals, setAppeals] = useState<CustomerAbuseAppeal[]>(
    overview.appeals ?? []
  );
  const [draft, setDraft] = useState<AppealDraft | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const sanctions = useMemo(() => overview.sanctions ?? [], [overview.sanctions]);
  const strikes = useMemo(() => overview.strikes ?? [], [overview.strikes]);
  const closureCases = useMemo(
    () => overview.closureCases ?? [],
    [overview.closureCases]
  );
  const targets = useMemo(
    () => buildAppealTargets(strikes, sanctions, closureCases, appeals),
    [appeals, closureCases, sanctions, strikes]
  );
  const activeSanctionCount = sanctions.filter((sanction) => sanction.isActive).length;
  const activeStrikeCount = strikes.filter(isActiveStrike).length;
  const pendingAppealCount = appeals.filter(
    (appeal) => appeal.status === "PendingReview"
  ).length;

  function openAppeal(target: AppealTarget) {
    if (target.existingAppeal) {
      showToast("Bu kayıt için itiraz kaydı zaten var.");
      return;
    }

    setDraft({
      statement: "",
      target
    });
  }

  async function submitAppeal() {
    if (!draft) {
      return;
    }

    const statement = draft.statement.trim();

    if (statement.length === 0) {
      showToast("İtiraz açıklaması boş olamaz.");
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await apiClient.POST("/api/customer/abuse/appeals", {
        body: {
          statement,
          targetId: draft.target.targetId,
          targetType: draft.target.targetType
        }
      });

      if (!result.response.ok || !result.data) {
        showToast(getAppealErrorCopy(result.response.status));
        return;
      }

      setAppeals((current) => mergeAppeal(current, result.data));
      setDraft(null);
      showToast("İtiraz kaydı oluşturuldu ve incelemeye alındı.");
      router.refresh();
    } catch {
      showToast("İtiraz şu anda gönderilemedi. Lütfen tekrar dene.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 3200);
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8">
      <PageHeader
        eyebrow="Hesabım"
        title="İtirazlar ve güvenlik durumu"
        description="Yalnızca kendi uyarı, aktif yaptırım veya hesap kapatma kayıtlarına itiraz açabilirsin. İç inceleme nedeni, admin kimliği veya gizli abuse detayı bu yüzeyde gösterilmez."
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard label="Aktif yaptırım" value={activeSanctionCount} />
        <MetricCard label="Aktif uyarı" value={activeStrikeCount} />
        <MetricCard label="Açık itiraz" value={pendingAppealCount} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <section className="space-y-4">
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold tracking-tight text-foreground">
              İtiraz açılabilir kayıtlar
            </h2>
            <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
              Uygunluk nihai olarak backend tarafından kontrol edilir; süre dolmuş
              veya uygun olmayan hedefler güvenli hata döndürür.
            </p>
          </div>

          {targets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card">
              <EmptyState
                title="Şu anda itiraz açılabilir kayıt yok"
                description="Aktif yaptırım, geçerli uyarı veya uygun hesap kapatma vakası oluşursa burada görünür."
              />
            </div>
          ) : (
            <div className="grid gap-4">
              {targets.map((target) => (
                <AppealTargetCard
                  key={`${target.targetType}-${target.targetId}`}
                  onAppeal={() => openAppeal(target)}
                  target={target}
                />
              ))}
            </div>
          )}
        </section>

        <aside className="space-y-6">
          <SafeScopeCard />
          <AppealHistoryCard appeals={appeals} />
          <ClosureCasesCard closureCases={closureCases} />
        </aside>
      </div>

      {draft ? (
        <AppealDialog
          draft={draft}
          isSubmitting={isSubmitting}
          onCancel={() => setDraft(null)}
          onStatementChange={(statement) =>
            setDraft((current) =>
              current
                ? {
                    ...current,
                    statement
                  }
                : current
            )
          }
          onSubmit={() => void submitAppeal()}
        />
      ) : null}

      {toast ? (
        <div className="fixed bottom-5 left-1/2 z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 rounded-full border border-border bg-card px-5 py-3 text-sm text-foreground shadow-xs">
          {toast}
        </div>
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
      <p className="mt-3 font-serif text-4xl font-normal tracking-tight text-foreground">
        {value}
      </p>
    </div>
  );
}

function AppealTargetCard({
  onAppeal,
  target
}: {
  onAppeal: () => void;
  target: AppealTarget;
}) {
  return (
    <article className="rounded-xl border border-border bg-card p-5 shadow-xs sm:p-6">
      <div className="grid gap-5 lg:grid-cols-[1fr_auto] lg:items-start">
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
              {getTargetTypeCopy(target.targetType)}
            </span>
            {target.existingAppeal ? (
              <StatusBadge status={target.existingAppeal.status ?? "PendingReview"} />
            ) : null}
          </div>
          <h3 className="text-lg font-semibold tracking-tight text-foreground">
            {target.title}
          </h3>
          <p className="text-sm leading-6 text-muted-foreground">
            {target.description}
          </p>
          <p className="font-mono text-xs text-muted-foreground">
            Kayıt: {shortGuid(target.targetId)}
          </p>
        </div>

        <Button
          className="min-h-11 lg:w-auto"
          disabled={Boolean(target.existingAppeal)}
          onClick={onAppeal}
          type="button"
          variant={target.existingAppeal ? "secondary" : "primary"}
        >
          {target.existingAppeal ? "İtiraz kaydı var" : "İtiraz aç"}
        </Button>
      </div>
    </article>
  );
}

function SafeScopeCard() {
  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-xs sm:p-6">
      <h2 className="text-base font-semibold tracking-tight text-foreground">
        Güvenli kapsam
      </h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Bu ekran yalnızca sana ait customer kayıtlarını gösterir. İşletme yetkilisi
        veya platform iç notu burada paylaşılmaz.
      </p>
      <div className="mt-4 space-y-3">
        <p className="rounded-lg border border-border bg-muted/40 p-3 text-sm leading-6 text-muted-foreground">
          Açık itiraz limiti ve itiraz penceresi backend tarafından korunur.
        </p>
        <p className="rounded-lg border border-border bg-muted/40 p-3 text-sm leading-6 text-muted-foreground">
          Kabul edilen itiraz ilgili strike, yaptırım veya closure case kaydını
          güvenli workflow içinde düzeltir.
        </p>
      </div>
    </section>
  );
}

function AppealHistoryCard({ appeals }: { appeals: CustomerAbuseAppeal[] }) {
  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-xs sm:p-6">
      <h2 className="text-base font-semibold tracking-tight text-foreground">
        İtiraz geçmişi
      </h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        İnceleme sonucu varsa yalnızca güvenli durum bilgisi gösterilir.
      </p>

      <div className="mt-4 space-y-3">
        {appeals.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border bg-muted/40 p-3 text-sm text-muted-foreground">
            Henüz itiraz kaydı yok.
          </p>
        ) : (
          appeals.map((appeal) => (
            <div
              className="rounded-lg border border-border bg-background p-3 text-sm"
              key={appeal.appealId ?? `${appeal.targetType}-${appeal.targetId}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge status={appeal.status ?? "PendingReview"} />
                <span className="font-mono text-xs text-muted-foreground">
                  {shortGuid(appeal.appealId)}
                </span>
              </div>
              <p className="mt-3 font-medium text-foreground">
                {getTargetTypeCopy(appeal.targetType)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Oluşturma: {formatUtcDateTime(appeal.createdAtUtc)}
              </p>
              {appeal.reviewedAtUtc ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  İnceleme: {formatUtcDateTime(appeal.reviewedAtUtc)}
                </p>
              ) : null}
            </div>
          ))
        )}
      </div>
    </section>
  );
}

function ClosureCasesCard({
  closureCases
}: {
  closureCases: CustomerClosureCase[];
}) {
  if (closureCases.length === 0) {
    return null;
  }

  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-xs sm:p-6">
      <h2 className="text-base font-semibold tracking-tight text-foreground">
        Hesap kapatma bildirimleri
      </h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Bu bölüm yalnızca müşteriye gösterilebilir güvenli notice metnini taşır.
      </p>
      <div className="mt-4 space-y-3">
        {closureCases.map((closureCase) => (
          <div
            className="rounded-lg border border-border bg-background p-3 text-sm"
            key={closureCase.closureCaseId}
          >
            <StatusBadge status={closureCase.status ?? "Unknown"} />
            <p className="mt-3 leading-6 text-muted-foreground">
              {closureCase.customerNotice ?? "Müşteri notice metni bekleniyor."}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Öneri: {formatUtcDateTime(closureCase.proposedAtUtc)}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

function AppealDialog({
  draft,
  isSubmitting,
  onCancel,
  onStatementChange,
  onSubmit
}: {
  draft: AppealDraft;
  isSubmitting: boolean;
  onCancel: () => void;
  onStatementChange: (statement: string) => void;
  onSubmit: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/70 p-4 backdrop-blur-sm">
      <section className="w-full max-w-2xl rounded-xl border border-border bg-card p-6 shadow-xs">
        <div className="space-y-3">
          <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
            {getTargetTypeCopy(draft.target.targetType)}
          </span>
          <h2 className="font-serif text-2xl font-normal tracking-tight text-foreground">
            İtiraz açıklaması
          </h2>
          <p className="text-sm leading-6 text-muted-foreground">
            {draft.target.title}. Kişisel iletişim bilgisi, şifre, ödeme bilgisi
            veya gereksiz hassas detay paylaşma.
          </p>
        </div>

        <div className="mt-6 space-y-2">
          <label
            className="block text-sm font-medium text-foreground"
            htmlFor="appeal-statement"
          >
            Açıklama
          </label>
          <textarea
            className="min-h-40 w-full resize-y rounded-lg border border-border bg-background px-3 py-2.5 text-sm leading-6 text-foreground outline-none transition focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
            id="appeal-statement"
            maxLength={1000}
            onChange={(event) => onStatementChange(event.target.value)}
            placeholder="Bu kararın neden tekrar incelenmesi gerektiğini kısa ve net anlat."
            value={draft.statement}
          />
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Button
            className="min-h-11"
            disabled={isSubmitting}
            onClick={onCancel}
            type="button"
            variant="secondary"
          >
            Geri dön
          </Button>
          <Button
            className="min-h-11"
            disabled={isSubmitting}
            onClick={onSubmit}
            type="button"
          >
            {isSubmitting ? "Gönderiliyor" : "İtirazı gönder"}
          </Button>
        </div>
      </section>
    </div>
  );
}

function buildAppealTargets(
  strikes: CustomerStrike[],
  sanctions: CustomerSanction[],
  closureCases: CustomerClosureCase[],
  appeals: CustomerAbuseAppeal[]
): AppealTarget[] {
  const strikeTargets = strikes.filter(isActiveStrike).map((strike) => ({
    description: `Geçerlilik: ${formatUtcDateTime(strike.issuedAtUtc)} - ${formatUtcDateTime(
      strike.expiresAtUtc
    )}`,
    existingAppeal: findExistingAppeal(appeals, "UserStrike", strike.strikeId),
    targetId: strike.strikeId ?? "",
    targetType: "UserStrike" as const,
    title: `Uyarı kodu: ${strike.reasonCode ?? "Belirtilmedi"}`
  }));

  const sanctionTargets = sanctions
    .filter((sanction) => sanction.isActive)
    .map((sanction) => ({
      description: `Başlangıç: ${formatUtcDateTime(
        sanction.startsAtUtc
      )}. Bitiş: ${formatUtcDateTime(sanction.endsAtUtc)}`,
      existingAppeal: findExistingAppeal(
        appeals,
        "UserSanction",
        sanction.sanctionId
      ),
      targetId: sanction.sanctionId ?? "",
      targetType: "UserSanction" as const,
      title: `Aktif yaptırım: ${sanction.type ?? "Belirtilmedi"}`
    }));

  const closureTargets = closureCases
    .filter((closureCase) =>
      ["PendingApproval", "Approved"].includes(closureCase.status ?? "")
    )
    .map((closureCase) => ({
      description:
        closureCase.customerNotice ??
        "Hesap kapatma vakası için müşteri bildirimi bekleniyor.",
      existingAppeal: findExistingAppeal(
        appeals,
        "AccountClosureCase",
        closureCase.closureCaseId
      ),
      targetId: closureCase.closureCaseId ?? "",
      targetType: "AccountClosureCase" as const,
      title: `Hesap kapatma vakası: ${closureCase.status ?? "Bilinmiyor"}`
    }));

  return [...sanctionTargets, ...strikeTargets, ...closureTargets].filter(
    (target) => target.targetId.length > 0
  );
}

function findExistingAppeal(
  appeals: CustomerAbuseAppeal[],
  targetType: string,
  targetId?: string | null
) {
  if (!targetId) {
    return undefined;
  }

  return appeals.find(
    (appeal) => appeal.targetType === targetType && appeal.targetId === targetId
  );
}

function mergeAppeal(
  currentAppeals: CustomerAbuseAppeal[],
  nextAppeal: CustomerAbuseAppeal
) {
  const nextAppealId = nextAppeal.appealId;
  const existingIndex = currentAppeals.findIndex(
    (appeal) =>
      (nextAppealId && appeal.appealId === nextAppealId) ||
      (appeal.targetType === nextAppeal.targetType &&
        appeal.targetId === nextAppeal.targetId)
  );

  if (existingIndex === -1) {
    return [nextAppeal, ...currentAppeals];
  }

  return currentAppeals.map((appeal, index) =>
    index === existingIndex ? nextAppeal : appeal
  );
}

function isActiveStrike(strike: CustomerStrike) {
  if (strike.revokedAtUtc || !strike.expiresAtUtc) {
    return false;
  }

  const expires = new Date(strike.expiresAtUtc).getTime();

  return !Number.isNaN(expires) && expires > Date.now();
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

function getAppealErrorCopy(status: number) {
  if (status === 401) {
    return "Oturum doğrulanamadı. Lütfen yeniden giriş yap.";
  }

  if (status === 404) {
    return "İtiraz hedefi bulunamadı veya bu hesapla görüntülenemiyor.";
  }

  if (status === 409) {
    return "Bu kayıt için itiraz penceresi kapalı olabilir veya açık itiraz limitine ulaşıldı.";
  }

  if (status === 429) {
    return "Çok kısa sürede fazla itiraz denemesi yapıldı. Lütfen sonra tekrar dene.";
  }

  return "İtiraz gönderilemedi. Lütfen tekrar dene.";
}
