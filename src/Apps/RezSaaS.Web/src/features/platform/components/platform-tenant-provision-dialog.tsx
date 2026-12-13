"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiClient } from "@/shared/api/client";
import { readApiErrorCode } from "@/shared/api/error-code";
import { Button } from "@/shared/ui/button";
import { BUSINESS_CATEGORIES } from "@/shared/data/business-categories";
import { DialogFormPanel, DialogOverlay } from "@/shared/ui/dialog";

const slugMaxLength = 64;
const emailMaxLength = 256;
// Mirrors the backend SlugRule (BuildingBlocks.Text.SlugRule) after trim + lowercase.
const slugPattern = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const nameMaxLength = 200;

// Business.CategoryKey is free text in the backend but public discovery filters by it,
// so the dialog offers the single curated list shared with /kesfet.

type PlatformTenantProvisionDialogProps = {
  onDismiss: () => void;
};

export function PlatformTenantProvisionDialog({
  onDismiss
}: PlatformTenantProvisionDialogProps) {
  const router = useRouter();
  const [slug, setSlug] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [categoryKey, setCategoryKey] = useState<string>(BUSINESS_CATEGORIES[0].key);
  const [ownerEmail, setOwnerEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ ownerMaskedEmail: string | null } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 3600);
  }

  async function handleProvision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const normalizedSlug = slug.trim().toLowerCase();
    const normalizedEmail = ownerEmail.trim();

    if (!normalizedSlug) {
      showToast("Bağlantı adı zorunlu.");
      return;
    }

    if (!slugPattern.test(normalizedSlug)) {
      setError("Bağlantı adı yalnız küçük harf, rakam ve tire içerebilir; tireyle başlayıp bitemez.");
      return;
    }

    if (!displayName.trim()) {
      showToast("İşletme adı zorunlu.");
      return;
    }

    if (!normalizedEmail) {
      showToast("İşletme sahibinin e-postası zorunlu.");
      return;
    }

    if (!categoryKey.trim()) {
      showToast("Kategori zorunlu.");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const result = await apiClient.POST("/api/admin/tenants", {
        body: {
          slug: normalizedSlug,
          displayName: displayName.trim(),
          ownerEmail: normalizedEmail,
          // Provisioning artik salonun public kimligini (Business) de olusturuyor.
          // Bu alan olmadan backend 400 doner: Business.CategoryKey zorunlu bir invariant.
          categoryKey
        }
      });

      if (!result.response.ok) {
        setError(
          getProvisionErrorCopy(result.response.status, readApiErrorCode(result.error))
        );
        return;
      }

      setSuccess({ ownerMaskedEmail: result.data?.ownerMaskedEmail ?? null });
      router.refresh();
    } catch {
      showToast("İşletme şu anda açılamadı. Tekrar dene.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (success) {
    return (
      <DialogOverlay onEscapeKeyDown={onDismiss}>
        <DialogFormPanel
          onSubmit={(event) => {
            event.preventDefault();
            onDismiss();
          }}
        >
          <div className="space-y-4" role="status">
            <h2 className="text-3xl font-semibold tracking-[-0.06em] text-[var(--rs-ink)]">
              İşletme açıldı
            </h2>
            <p className="text-sm leading-7 text-[var(--rs-muted)]">
              {success.ownerMaskedEmail
                ? `${success.ownerMaskedEmail} hesabı işletme sahibi olarak eklendi. Sahip giriş yaptığında işletme paneline yönlendirilir.`
                : "İşletme sahibi eklendi. Sahip giriş yaptığında işletme paneline yönlendirilir."}
            </p>
          </div>
          <div className="mt-6 flex justify-end">
            <Button type="submit" variant="primary">
              Kapat
            </Button>
          </div>
        </DialogFormPanel>
      </DialogOverlay>
    );
  }

  return (
    <DialogOverlay onEscapeKeyDown={onDismiss}>
      <DialogFormPanel onSubmit={(event) => void handleProvision(event)}>
        <div className="space-y-4">
          <h2 className="text-3xl font-semibold tracking-[-0.06em] text-[var(--rs-ink)]">
            Yeni işletme aç
          </h2>
          <p className="text-sm leading-7 text-[var(--rs-muted)]">
            İşletme sahibinin önce RezSaaS&apos;a kayıt olmuş ve e-postasını
            doğrulamış olması gerekir.
          </p>
        </div>

        <div className="mt-6 grid gap-4">
          <label className="grid gap-2 text-sm font-medium text-[var(--rs-ink)]">
            Bağlantı adı
            <input
              className="min-h-12 rounded-2xl border border-[var(--rs-border)] bg-[var(--rs-surface)] px-4 text-sm text-[var(--rs-ink)] outline-none transition focus:border-[var(--rs-accent)] focus:ring-4 focus:ring-[rgba(99_102_241_/_0.18)]"
              maxLength={slugMaxLength}
              onChange={(event) => setSlug(event.target.value.toLowerCase())}
              pattern="[a-z0-9](?:[a-z0-9\-]{0,62}[a-z0-9])?"
              placeholder="ornek-salon"
              required
              type="text"
              value={slug}
            />
            <span className="text-xs text-[var(--rs-muted)]">
              İşletme sayfasının adresinde görünür (rezsaas.com/isletme/…). Yalnız küçük harf, rakam ve tire; tireyle başlayıp bitemez. {slug.length}/{slugMaxLength}
            </span>
          </label>

          <label className="grid gap-2 text-sm font-medium text-[var(--rs-ink)]">
            İşletme adı
            <input
              className="min-h-12 rounded-2xl border border-[var(--rs-border)] bg-[var(--rs-surface)] px-4 text-sm text-[var(--rs-ink)] outline-none transition focus:border-[var(--rs-accent)] focus:ring-4 focus:ring-[rgba(99_102_241_/_0.18)]"
              maxLength={nameMaxLength}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder="Örnek Salon"
              required
              type="text"
              value={displayName}
            />
          </label>

          <label className="grid gap-2 text-sm font-medium text-[var(--rs-ink)]">
            Kategori
            <select
              className="min-h-12 rounded-2xl border border-[var(--rs-border)] bg-[var(--rs-surface)] px-4 text-sm text-[var(--rs-ink)] outline-none transition focus:border-[var(--rs-accent)] focus:ring-4 focus:ring-[rgba(99_102_241_/_0.18)]"
              onChange={(event) => setCategoryKey(event.target.value)}
              required
              value={categoryKey}
            >
              {BUSINESS_CATEGORIES.map((category) => (
                <option key={category.key} value={category.key}>
                  {category.label}
                </option>
              ))}
            </select>
            <span className="text-xs text-[var(--rs-muted)]">
              İşletmenin Keşfet sayfasında hangi kategoride listeleneceğini belirler.
            </span>
          </label>

          <label className="grid gap-2 text-sm font-medium text-[var(--rs-ink)]">
            İşletme sahibinin e-postası
            <input
              autoComplete="off"
              className="min-h-12 rounded-2xl border border-[var(--rs-border)] bg-[var(--rs-surface)] px-4 text-sm text-[var(--rs-ink)] outline-none transition focus:border-[var(--rs-accent)] focus:ring-4 focus:ring-[rgba(99_102_241_/_0.18)]"
              maxLength={emailMaxLength}
              onChange={(event) => setOwnerEmail(event.target.value)}
              placeholder="sahip@ornek.com"
              required
              type="email"
              value={ownerEmail}
            />
            <span className="text-xs text-[var(--rs-muted)]">
              Sahibin RezSaaS&apos;a kayıtlı ve doğrulanmış e-postası
            </span>
          </label>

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
            disabled={isSubmitting || !slug.trim() || !displayName.trim() || !ownerEmail.trim()}
            type="submit"
            variant="primary"
          >
            {isSubmitting ? "Açılıyor..." : "İşletmeyi aç"}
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

function getProvisionErrorCopy(status: number, errorCode: string | null) {
  switch (errorCode) {
    case "OWNER_ACCOUNT_NOT_FOUND":
      return ownerNotFoundCopy;
    case "TENANT_SLUG_ALREADY_EXISTS":
      return slugTakenCopy;
    case "ADMIN_TENANT_PROVISIONING_INVALID":
    case "TENANT_PROVISIONING_INVALID":
    case "INVALID_REQUEST_BODY":
      return "Bilgileri kontrol et; bağlantı adı, işletme adı veya e-posta geçerli değil.";
    default:
      break;
  }
  if (status === 400) {
    return "Bilgileri kontrol et; bazı alanlar geçerli değil.";
  }
  if (status === 401) {
    return "Oturumun düşmüş görünüyor. Tekrar giriş yap.";
  }
  if (status === 403) {
    return "Bu işlem için ek güvenlik doğrulaması gerekiyor. Doğrulamayı yenileyip tekrar dene.";
  }
  if (status === 404) {
    return ownerNotFoundCopy;
  }
  if (status === 409) {
    return slugTakenCopy;
  }
  if (status === 422) {
    return "İşletme bu bilgilerle açılamadı. Sahibin hesabının aktif olduğunu kontrol et.";
  }
  if (status === 429) {
    return "Çok sık deneme yaptın, biraz bekleyip tekrar dene.";
  }
  return "İşletme açılamadı.";
}

const ownerNotFoundCopy =
  "Bu e-postayla aktif bir kullanıcı bulunamadı. Sahibin önce RezSaaS'a kayıt olup e-postasını doğrulaması gerekiyor.";
const slugTakenCopy = "Bu bağlantı adı zaten kullanılıyor. Başka bir bağlantı adı seç.";
