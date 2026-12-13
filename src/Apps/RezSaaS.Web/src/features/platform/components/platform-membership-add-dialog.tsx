"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiClient } from "@/shared/api/client";
import { Button } from "@/shared/ui/button";
import { DialogFormPanel, DialogOverlay } from "@/shared/ui/dialog";

type PlatformMembershipAddDialogProps = {
  onDismiss: () => void;
  tenantId: string;
  tenantName?: string | null;
};

// MVP (docs/29, K1): the platform only adds tenant-wide business owners.
// BranchManager / Staff memberships are intentionally not offered here.
const ownerRole = "BusinessOwner";

export function PlatformMembershipAddDialog({
  onDismiss,
  tenantId,
  tenantName
}: PlatformMembershipAddDialogProps) {
  const router = useRouter();
  const [userAccountId, setUserAccountId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!userAccountId.trim()) {
      setError("Kullanıcı kimliği zorunlu.");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const result = await apiClient.POST(
        "/api/admin/tenants/{tenantId}/memberships",
        {
          body: {
            userAccountId: userAccountId.trim(),
            role: ownerRole
          },
          params: {
            path: { tenantId }
          }
        }
      );

      if (!result.response.ok) {
        setError(getMembershipErrorCopy(result.response.status));
        return;
      }

      onDismiss();
      router.refresh();
    } catch {
      setError("İşletme sahibi şu anda eklenemedi. Tekrar dene.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <DialogOverlay onEscapeKeyDown={onDismiss}>
      <DialogFormPanel onSubmit={(event) => void handleAdd(event)}>
        <div className="space-y-4">
          <h2 className="text-3xl font-semibold tracking-[-0.06em] text-[var(--rs-ink)]">
            İşletme sahibi ekle
          </h2>
          <p className="text-sm leading-7 text-[var(--rs-muted)]">
            {tenantName ? `${tenantName} için ` : ""}eklenen kişi tüm şubeleri
            yönetir. Kişinin aktif bir RezSaaS hesabı olmalı.
          </p>
        </div>

        <div className="mt-6 grid gap-4">
          <label className="grid gap-2 text-sm font-medium text-[var(--rs-ink)]">
            Kullanıcı kimliği
            <input
              className="min-h-12 rounded-2xl border border-[var(--rs-border)] bg-[var(--rs-surface)] px-4 font-mono text-sm text-[var(--rs-ink)] outline-none transition focus:border-[var(--rs-accent)] focus:ring-4 focus:ring-[rgba(99_102_241_/_0.18)]"
              onChange={(event) => setUserAccountId(event.target.value)}
              placeholder="00000000-0000-0000-0000-000000000000"
              required
              type="text"
              value={userAccountId}
            />
          </label>

          <p className="rounded-2xl border border-[var(--rs-border)] bg-[var(--rs-surface-muted)] px-4 py-3 text-sm text-[var(--rs-ink)]">
            Rol: <span className="font-medium">İşletme sahibi</span>
          </p>

          {error ? (
            <p
              className="rounded-2xl border border-[var(--rs-warning-border)] bg-[var(--rs-warning-soft)] px-4 py-3 text-sm text-[var(--rs-warning)]"
              role="alert"
            >
              {error}
            </p>
          ) : null}
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Button disabled={isSubmitting} onClick={onDismiss} type="button" variant="secondary">
            Vazgeç
          </Button>
          <Button
            disabled={isSubmitting || !userAccountId.trim()}
            type="submit"
            variant="primary"
          >
            {isSubmitting ? "Ekleniyor..." : "İşletme sahibi ekle"}
          </Button>
        </div>
      </DialogFormPanel>
    </DialogOverlay>
  );
}

function getMembershipErrorCopy(status: number) {
  if (status === 400) {
    return "Kullanıcı kimliğini kontrol et; geçerli görünmüyor.";
  }
  if (status === 401) {
    return "Oturumun düşmüş görünüyor. Tekrar giriş yap.";
  }
  if (status === 403) {
    return "Bu işlem için ek güvenlik doğrulaması gerekiyor. Doğrulamayı yenileyip tekrar dene.";
  }
  if (status === 404) {
    return "İşletme veya kullanıcı bulunamadı.";
  }
  if (status === 409) {
    return "Bu kullanıcı zaten bu işletmenin üyesi.";
  }
  if (status === 422) {
    return "Bu kullanıcı işletmeye eklenemiyor. Hesabın aktif olduğunu kontrol et.";
  }
  if (status === 429) {
    return "Çok sık deneme yaptın, biraz bekleyip tekrar dene.";
  }
  return "İşletme sahibi eklenemedi.";
}
