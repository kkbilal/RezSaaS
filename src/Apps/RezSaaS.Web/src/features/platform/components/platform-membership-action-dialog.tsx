"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { PlatformTenantMembership } from "@/features/platform/api/get-platform-tenants-overview";
import { apiClient } from "@/shared/api/client";
import { foldTr } from "@/shared/lib/tr-text";
import { Button } from "@/shared/ui/button";
import { DialogFormPanel, DialogOverlay } from "@/shared/ui/dialog";

const reasonMaxLength = 300;

type PlatformMembershipActionDialogProps = {
  onDismiss: () => void;
  membership: PlatformTenantMembership;
  tenantId: string;
};

export function PlatformMembershipSuspendDialog({
  onDismiss,
  membership,
  tenantId
}: PlatformMembershipActionDialogProps) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 3600);
  }

  async function handleSuspend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!reason.trim()) {
      showToast("Askıya alma nedeni zorunlu.");
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await apiClient.POST(
        "/api/admin/tenants/{tenantId}/memberships/{membershipId}/suspend",
        {
          body: { reason: reason.trim() } as never,
          params: {
            path: {
              membershipId: membership.membershipId ?? "",
              tenantId
            }
          }
        }
      );

      if (!result.response.ok) {
        showToast(getMembershipErrorCopy(result.response.status));
        return;
      }

      onDismiss();
      showToast("Üyelik askıya alındı.");
      router.refresh();
    } catch {
      showToast("Üyelik şu anda askıya alınamadı. Tekrar dene.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <DialogOverlay onEscapeKeyDown={onDismiss}>
      <DialogFormPanel onSubmit={(event) => void handleSuspend(event)}>
        <div className="space-y-4">
          <h2 className="text-3xl font-semibold tracking-[-0.06em] text-[var(--rs-ink)]">
            Üyeliği askıya al
          </h2>
          <p className="text-sm leading-7 text-[var(--rs-muted)]">
            {roleLabel(membership.role)} · Kullanıcı {shortGuid(membership.userAccountId)}
          </p>
        </div>
        <div className="mt-6 grid gap-4">
          <label className="grid gap-2 text-sm font-medium text-[var(--rs-ink)]">
            Askıya alma nedeni
            <textarea
              className="min-h-32 rounded-2xl border border-[var(--rs-border)] bg-[var(--rs-surface)] px-4 py-3 text-sm leading-6 text-[var(--rs-ink)] outline-none transition focus:border-[var(--rs-accent)] focus:ring-4 focus:ring-[rgba(99_102_241_/_0.18)]"
              maxLength={reasonMaxLength}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Askıya alma gerekçesini yaz."
              required
              value={reason}
            />
          </label>
        </div>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Button disabled={isSubmitting} onClick={onDismiss} type="button" variant="secondary">
            Vazgeç
          </Button>
          <Button disabled={isSubmitting || !reason.trim()} type="submit" variant="secondary">
            {isSubmitting ? "Askıya alınıyor..." : "Askıya al"}
          </Button>
        </div>
      </DialogFormPanel>
      {toast ? (
        <div className="fixed bottom-5 left-1/2 z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 rounded-full border border-[var(--rs-border)] bg-[var(--rs-surface)] px-5 py-3 text-sm text-[var(--rs-ink)] shadow-[var(--rs-shadow-card)]">
          {toast}
        </div>
      ) : null}
    </DialogOverlay>
  );
}

export function PlatformMembershipRevokeDialog({
  onDismiss,
  membership,
  tenantId
}: PlatformMembershipActionDialogProps) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 3600);
  }

  const confirmPhrase = `GERİ AL ${shortGuid(membership.userAccountId)}`;
  // Turkce klavyede Shift+i "İ" uretir; "geri al", "GERİ AL" ve "GERI AL" hepsi kabul edilir.
  const isConfirmed =
    foldTr(confirmation).replace(/\s+/g, " ") === foldTr(confirmPhrase);

  async function handleRevoke(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!reason.trim()) {
      showToast("Gerekçe zorunlu.");
      return;
    }

    if (!isConfirmed) {
      showToast("Onay metni eşleşmiyor.");
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await apiClient.POST(
        "/api/admin/tenants/{tenantId}/memberships/{membershipId}/revoke",
        {
          body: { reason: reason.trim() } as never,
          params: {
            path: {
              membershipId: membership.membershipId ?? "",
              tenantId
            }
          }
        }
      );

      if (!result.response.ok) {
        showToast(getMembershipErrorCopy(result.response.status));
        return;
      }

      onDismiss();
      showToast("Üyelik geri alındı.");
      router.refresh();
    } catch {
      showToast("Üyelik şu anda geri alınamadı. Tekrar dene.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <DialogOverlay onEscapeKeyDown={onDismiss}>
      <DialogFormPanel onSubmit={(event) => void handleRevoke(event)}>
        <div className="space-y-4">
          <h2 className="text-3xl font-semibold tracking-[-0.06em] text-[var(--rs-ink)]">
            Üyeliği geri al
          </h2>
          <p className="text-sm leading-7 text-[var(--rs-muted)]">
            {roleLabel(membership.role)} · Kullanıcı {shortGuid(membership.userAccountId)} ·
            Bu işlem kalıcıdır; üyelik yeniden etkinleştirilemez.
          </p>
        </div>
        <div className="mt-6 grid gap-4">
          <label className="grid gap-2 text-sm font-medium text-[var(--rs-ink)]">
            Gerekçe
            <textarea
              className="min-h-32 rounded-2xl border border-[var(--rs-border)] bg-[var(--rs-surface)] px-4 py-3 text-sm leading-6 text-[var(--rs-ink)] outline-none transition focus:border-[var(--rs-accent)] focus:ring-4 focus:ring-[rgba(99_102_241_/_0.18)]"
              maxLength={reasonMaxLength}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Geri alma gerekçesini yaz."
              required
              value={reason}
            />
          </label>
          <label className="grid gap-2 text-sm font-medium text-[var(--rs-ink)]">
            Onay metni
            <input
              className="min-h-12 rounded-2xl border border-[var(--rs-border)] bg-[var(--rs-surface)] px-4 text-sm text-[var(--rs-ink)] outline-none transition focus:border-[var(--rs-accent)] focus:ring-4 focus:ring-[rgba(99_102_241_/_0.18)]"
              onChange={(event) => setConfirmation(event.target.value)}
              placeholder={confirmPhrase}
              value={confirmation}
            />
            <span className="text-xs text-[var(--rs-muted)]">
              Onaylamak için <code className="rounded bg-[var(--rs-surface-muted)] px-1.5 py-0.5 font-mono text-[var(--rs-ink)]">{confirmPhrase}</code> yaz (büyük/küçük harf fark etmez).
            </span>
          </label>
        </div>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Button disabled={isSubmitting} onClick={onDismiss} type="button" variant="secondary">
            Vazgeç
          </Button>
          <Button
            disabled={isSubmitting || !reason.trim() || !isConfirmed}
            type="submit"
            variant="danger"
          >
            {isSubmitting ? "Geri alınıyor..." : "Üyeliği geri al"}
          </Button>
        </div>
      </DialogFormPanel>
      {toast ? (
        <div className="fixed bottom-5 left-1/2 z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 rounded-full border border-[var(--rs-border)] bg-[var(--rs-surface)] px-5 py-3 text-sm text-[var(--rs-ink)] shadow-[var(--rs-shadow-card)]">
          {toast}
        </div>
      ) : null}
    </DialogOverlay>
  );
}

function getMembershipErrorCopy(status: number) {
  if (status === 400) {
    return "İstek geçerli değil.";
  }
  if (status === 401) {
    return "Oturumun düşmüş görünüyor. Tekrar giriş yap.";
  }
  if (status === 403) {
    return "Bu işlem için ek güvenlik doğrulaması gerekiyor. Doğrulamayı yenileyip tekrar dene.";
  }
  if (status === 404) {
    return "Üyelik veya işletme bulunamadı.";
  }
  if (status === 409) {
    return "İşletmenin son aktif sahibi askıya alınamaz veya geri alınamaz.";
  }
  if (status === 422) {
    return "Bu üyelik için işlem uygulanamıyor.";
  }
  if (status === 429) {
    return "Çok sık deneme yaptın, biraz bekleyip tekrar dene.";
  }
  return "İşlem uygulanamadı.";
}

const roleLabels: Record<string, string> = {
  BusinessOwner: "İşletme sahibi",
  BranchManager: "Şube yöneticisi",
  Staff: "Personel"
};

function roleLabel(role?: string | null) {
  return (role && roleLabels[role]) ?? "Bilinmeyen rol";
}

function shortGuid(value?: string | null) {
  if (!value) {
    return "Bilgi yok";
  }
  return `${value.slice(0, 8)}...`;
}
