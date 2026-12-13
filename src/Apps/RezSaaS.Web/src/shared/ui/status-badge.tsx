import {
  Ban,
  CheckCheck,
  CheckCircle2,
  CircleDashed,
  CircleHelp,
  Clock,
  Loader2,
  PauseCircle,
  Repeat,
  Replace,
  ShieldAlert,
  Timer,
  UserRound,
  UserX,
  Wrench,
  XCircle,
  type LucideIcon
} from "lucide-react";

import { cn } from "@/shared/lib/cn";

/*
  TEK statu rozeti (research V2). Backend enum degeri -> Turkce metin + ikon + AA
  kontrastli yumusak renk. Renk TEK sinyal degildir: her rozet ikon + metin tasir.
  Bilinmeyen deger kullaniciya HAM gosterilmez; "Bilinmiyor" yazar.

  Kapsanan backend enumlari: AppointmentRequestStatus, AppointmentStatus, ServiceStatus,
  StaffMemberStatus, ResourceStatus, TenantStatus, TenantMembershipStatus/Role,
  AccountStatus, AbuseReportStatus, AbuseAppealStatus, AbuseEventSeverity, UserRiskLevel,
  UserSanctionType, AccountClosureCaseStatus, reconciliation saglik durumu ve mesaj/
  webhook teslim durumlari.
*/

type StatusTone = "pending" | "confirmed" | "declined" | "neutral" | "completed";

type StatusDefinition = {
  label: string;
  tone: StatusTone;
  icon: LucideIcon;
};

const statusMap: Record<string, StatusDefinition> = {
  // --- Talep / randevu (canonical metinler: docs/05) ---
  PendingApproval: { label: "Onay bekliyor", tone: "pending", icon: Clock },
  Approved: { label: "Onaylandı", tone: "confirmed", icon: CheckCircle2 },
  Confirmed: { label: "Onaylandı", tone: "confirmed", icon: CheckCircle2 },
  Declined: { label: "Reddedildi", tone: "declined", icon: XCircle },
  Expired: { label: "Süresi doldu", tone: "neutral", icon: Timer },
  Superseded: { label: "Başka talep seçildi", tone: "neutral", icon: Replace },
  CancelledByCustomer: { label: "Müşteri iptal etti", tone: "neutral", icon: Ban },
  Cancelled: { label: "İptal edildi", tone: "neutral", icon: Ban },
  Completed: { label: "Tamamlandı", tone: "completed", icon: CheckCheck },
  NoShow: { label: "Gelmedi", tone: "declined", icon: UserX },
  Rebooked: { label: "Yeniden planlandı", tone: "neutral", icon: Repeat },

  // --- Genel yasam dongusu (hizmet, personel, kaynak, isletme, uyelik, hesap) ---
  Active: { label: "Aktif", tone: "confirmed", icon: CheckCircle2 },
  Suspended: { label: "Askıda", tone: "pending", icon: PauseCircle },
  Closed: { label: "Kapalı", tone: "declined", icon: Ban },
  Archived: { label: "Arşivlendi", tone: "neutral", icon: CircleDashed },
  OutOfService: { label: "Hizmet dışı", tone: "pending", icon: Wrench },
  Revoked: { label: "Geri alındı", tone: "neutral", icon: Ban },

  // --- Uyelik rolleri ---
  BusinessOwner: { label: "İşletme sahibi", tone: "completed", icon: UserRound },
  BranchManager: { label: "Şube yöneticisi", tone: "neutral", icon: UserRound },
  Staff: { label: "Personel", tone: "neutral", icon: UserRound },

  // --- Abuse rapor / itiraz / kapatma ---
  PendingReview: { label: "İncelemede", tone: "pending", icon: Clock },
  Dismissed: { label: "Geçersiz sayıldı", tone: "neutral", icon: XCircle },
  Accepted: { label: "Kabul edildi", tone: "confirmed", icon: CheckCircle2 },
  Rejected: { label: "Reddedildi", tone: "declined", icon: XCircle },
  Executing: { label: "İşleniyor", tone: "pending", icon: Loader2 },
  Executed: { label: "Tamamlandı", tone: "completed", icon: CheckCheck },
  CancelledByAppeal: { label: "İtirazla kapandı", tone: "neutral", icon: Ban },

  // --- Risk / ciddiyet ---
  Normal: { label: "Normal", tone: "confirmed", icon: CheckCircle2 },
  Low: { label: "Düşük", tone: "confirmed", icon: CheckCircle2 },
  Monitor: { label: "İzlemede", tone: "pending", icon: Clock },
  Medium: { label: "Orta", tone: "pending", icon: ShieldAlert },
  Elevated: { label: "Yükselmiş", tone: "pending", icon: ShieldAlert },
  High: { label: "Yüksek", tone: "declined", icon: ShieldAlert },
  Critical: { label: "Kritik", tone: "declined", icon: ShieldAlert },

  // --- Yaptirim tipleri ---
  Warning: { label: "Uyarı", tone: "pending", icon: ShieldAlert },
  Cooldown: { label: "Bekleme süresi", tone: "pending", icon: Timer },
  TemporaryBan: { label: "Geçici yasak", tone: "declined", icon: Ban },
  PermanentClosure: { label: "Kalıcı kapatma", tone: "declined", icon: Ban },

  // --- Operasyon sagligi / teslim durumlari ---
  Healthy: { label: "Sağlıklı", tone: "confirmed", icon: CheckCircle2 },
  Degraded: { label: "Bozulmuş", tone: "pending", icon: ShieldAlert },
  Pending: { label: "Bekliyor", tone: "pending", icon: Clock },
  Processing: { label: "İşleniyor", tone: "pending", icon: Loader2 },
  Sent: { label: "Gönderildi", tone: "confirmed", icon: CheckCircle2 },
  Delivered: { label: "Teslim edildi", tone: "confirmed", icon: CheckCircle2 },
  Failed: { label: "Başarısız", tone: "declined", icon: XCircle },
  Paused: { label: "Duraklatıldı", tone: "neutral", icon: PauseCircle }
};

const unknownStatus: StatusDefinition = { label: "Bilinmiyor", tone: "neutral", icon: CircleHelp };

const toneClasses: Record<StatusTone, string> = {
  pending:
    "bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)] border-[color-mix(in_srgb,var(--status-pending-fg)_20%,transparent)]",
  confirmed:
    "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-fg)] border-[color-mix(in_srgb,var(--status-confirmed-fg)_20%,transparent)]",
  declined:
    "bg-[var(--status-declined-bg)] text-[var(--status-declined-fg)] border-[color-mix(in_srgb,var(--status-declined-fg)_20%,transparent)]",
  neutral:
    "bg-[var(--status-neutral-bg)] text-[var(--status-neutral-fg)] border-[color-mix(in_srgb,var(--status-neutral-fg)_20%,transparent)]",
  completed:
    "bg-[var(--status-completed-bg)] text-[var(--status-completed-fg)] border-[color-mix(in_srgb,var(--status-completed-fg)_20%,transparent)]"
};

function resolveStatus(status: string | null | undefined): StatusDefinition {
  if (!status) {
    return unknownStatus;
  }
  return (Object.hasOwn(statusMap, status) ? statusMap[status] : undefined) ?? unknownStatus;
}

/** Backend enum degerinin Turkce etiketi; bilinmeyen deger icin "Bilinmiyor". */
export function getStatusLabel(status: string | null | undefined): string {
  return resolveStatus(status).label;
}

export function StatusBadge({
  className,
  label,
  status
}: {
  className?: string;
  /** Audience-specific copy (e.g. customer view); tone and icon still follow status. */
  label?: string;
  status: string | null | undefined;
}) {
  const definition = resolveStatus(status);
  const Icon = definition.icon;

  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap",
        toneClasses[definition.tone],
        className
      )}
    >
      <Icon aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.25} />
      {label ?? definition.label}
    </span>
  );
}
