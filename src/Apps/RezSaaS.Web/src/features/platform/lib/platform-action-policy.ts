export type PlatformTenantLifecycleAction = "close" | "reactivate" | "suspend";

export type PlatformTenantLifecycleInput = {
  displayName?: string | null;
  slug?: string | null;
  status?: string | null;
  tenantId?: string | null;
};

export type TenantLifecycleActionDraft = {
  confirmation: string;
  reason: string;
};

export type TenantLifecycleActionConfig = {
  confirmPhrase: string;
  description: string;
  isDangerous: boolean;
  label: string;
  title: string;
};

export type TenantLifecycleValidationResult = {
  errors: string[];
  normalizedReason: string;
};

export const tenantLifecycleReasonMaxLength = 300;

export function getTenantLifecycleActionConfig(
  action: PlatformTenantLifecycleAction,
  tenant: PlatformTenantLifecycleInput
): TenantLifecycleActionConfig {
  const tenantName = getTenantDisplayName(tenant);
  const tenantSlug = getTenantConfirmationSlug(tenant);

  if (action === "suspend") {
    return {
      confirmPhrase: tenantSlug,
      description:
        "Askıdaki işletme keşifte görünmez, yeni talep alamaz ve panel işlemleri durur; müşteriler mevcut taleplerini görmeye devam eder.",
      isDangerous: true,
      label: "Askıya al",
      title: `${tenantName} işletmesini askıya al`
    };
  }

  if (action === "reactivate") {
    return {
      confirmPhrase: tenantSlug,
      description:
        "Yalnız askıdaki işletme yeniden etkinleştirilebilir. Kapatılan işletme yeniden açılamaz.",
      isDangerous: false,
      label: "Yeniden etkinleştir",
      title: `${tenantName} işletmesini yeniden etkinleştir`
    };
  }

  return {
    confirmPhrase: `KAPAT ${tenantSlug}`,
    description:
      "Kapatma geri alınamaz. İşletme keşiften kalkar, yeni talep alamaz ve panel işlemleri kalıcı olarak durur.",
    isDangerous: true,
    label: "Kalıcı kapat",
    title: `${tenantName} işletmesini kalıcı kapat`
  };
}

export function getTenantLifecycleActionAvailability(
  action: PlatformTenantLifecycleAction,
  tenant: PlatformTenantLifecycleInput
) {
  const status = tenant.status ?? "Unknown";

  if (action === "suspend") {
    return status === "Active"
      ? null
      : "Yalnız aktif işletme askıya alınabilir.";
  }

  if (action === "reactivate") {
    return status === "Suspended"
      ? null
      : "Yalnız askıdaki işletme yeniden etkinleştirilebilir.";
  }

  return status === "Closed" ? "Kapatılan işletme yeniden açılamaz." : null;
}

export function validateTenantLifecycleActionDraft(
  action: PlatformTenantLifecycleAction,
  tenant: PlatformTenantLifecycleInput,
  draft: TenantLifecycleActionDraft
): TenantLifecycleValidationResult {
  const errors: string[] = [];
  const normalizedReason = normalizeReason(draft.reason);
  const availabilityError = getTenantLifecycleActionAvailability(action, tenant);
  const config = getTenantLifecycleActionConfig(action, tenant);

  if (availabilityError) {
    errors.push(availabilityError);
  }

  if (normalizedReason.length === 0) {
    errors.push("Operasyon nedeni zorunlu.");
  }

  if (normalizedReason.length > tenantLifecycleReasonMaxLength) {
    errors.push(`Operasyon nedeni ${tenantLifecycleReasonMaxLength} karakteri aşamaz.`);
  }

  if (containsSensitiveOperationalText(normalizedReason)) {
    errors.push("Operasyon nedeni e-posta, telefon, token, parola veya secret içermemeli.");
  }

  if (draft.confirmation.trim() !== config.confirmPhrase) {
    errors.push(`Onay metni tam olarak '${config.confirmPhrase}' olmalı.`);
  }

  return {
    errors,
    normalizedReason
  };
}

export function normalizeReason(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function getTenantDisplayName(tenant: PlatformTenantLifecycleInput) {
  return tenant.displayName?.trim() || tenant.slug?.trim() || "Seçili";
}

function getTenantConfirmationSlug(tenant: PlatformTenantLifecycleInput) {
  return tenant.slug?.trim() || tenant.tenantId?.trim() || "isletme";
}

function containsSensitiveOperationalText(value: string) {
  const lowerValue = value.toLocaleLowerCase("tr-TR");

  if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(value)) {
    return true;
  }

  if (/(api[-_ ]?key|authorization|bearer|otp|parola|password|secret|token)/i.test(lowerValue)) {
    return true;
  }

  const digitCount = value.replace(/\D/g, "").length;

  return digitCount >= 10;
}
