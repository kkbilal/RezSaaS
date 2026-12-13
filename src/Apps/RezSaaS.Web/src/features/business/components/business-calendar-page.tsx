"use client";

import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Repeat,
  UserX,
  XCircle,
  type LucideIcon
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import {
  describeAppointmentActions,
  getAppointmentStatus,
  type AppointmentOperationKind
} from "@/features/business/api/business-appointment-operations";
import type { BusinessAppointment } from "@/features/business/api/get-business-appointments";
import { OperationSurface } from "@/features/business/components/appointment-operation-surface";
import { useAppointmentOperations } from "@/features/business/hooks/use-appointment-operations";
import {
  formatWindow,
  getDurationMinutes,
  getServiceSummary
} from "@/features/business/lib/appointment-format";
import { shiftDayKey } from "@/features/business/lib/branch-day";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { PageHeader } from "@/components/ui/page-header";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle
} from "@/components/ui/sheet";
import { routes, withTenant } from "@/shared/config/routes";
import { useIsMobile } from "@/shared/hooks/use-mobile";
import { cn } from "@/shared/lib/cn";
import {
  formatBranchDateLabel,
  formatBranchTimeLabel,
  parseBranchDateTimeLocalValue
} from "@/shared/lib/date-time";
import { EmptyState } from "@/shared/ui/empty-state";
import { StatusBadge } from "@/shared/ui/status-badge";

/**
 * /panel/takvim -- kesinlesmis randevularin GUN takvimi.
 *
 * MVP: TEK EKSEN (personel), GUN gorunumu. Randevu operasyonlari ortak
 * useAppointmentOperations + OperationSurface uzerinden kosar.
 *
 * VERI SUNUCUDA cekilir: secili sube (?sube=) ve gun (?gun=YYYY-MM-DD) URL'de durur;
 * sunucu o subenin saat dilimindeki gun araligini pageSize 100 ile totalCount'a kadar
 * sayfalayarak getirir. Operasyon sonrasi router.refresh() listeyi tazeler.
 *
 * SAAT DILIMI: gun sinirlari ve saatler SECILI SUBENIN saat diliminde; tarayici saatine
 * sessizce cevrilmez.
 */

const UNASSIGNED_STAFF_KEY = "__unassigned__";
const clockTickMs = 30 * 1000;

export type CalendarBranch = {
  displayName: string;
  id: string;
  timeZoneId: string;
};

type BusinessCalendarPageProps = {
  appointments: ReadonlyArray<BusinessAppointment>;
  branches: ReadonlyArray<CalendarBranch>;
  dayKey: string | null;
  pendingCount: number | null;
  selectedBranchId: string | null;
  tenantId: string | null;
  todayKey: string | null;
};

/**
 * Statu gorunumu. RENK TEK SINYAL DEGILDIR: ikon + rozet metni her zaman durum adini
 * tasir; Gelmedi ayrica capraz desenle ayrisir.
 */
const statusVisual: Record<string, { accent: string; icon: LucideIcon; extra?: string }> = {
  Confirmed: { accent: "border-l-primary", icon: Clock },
  Completed: { accent: "border-l-emerald-600", extra: "opacity-80", icon: CheckCircle2 },
  Cancelled: { accent: "border-l-destructive", extra: "opacity-70", icon: XCircle },
  NoShow: {
    accent: "border-l-amber-600",
    extra:
      "bg-[repeating-linear-gradient(135deg,transparent_0_8px,color-mix(in_oklab,var(--muted)_80%,transparent)_8px_11px)]",
    icon: UserX
  },
  Rebooked: { accent: "border-l-muted-foreground", extra: "opacity-70", icon: Repeat }
};

function visualFor(status: string) {
  return statusVisual[status] ?? { accent: "border-l-border", icon: Clock };
}

function subscribeToClock(onStoreChange: () => void) {
  const intervalId = window.setInterval(onStoreChange, clockTickMs);
  return () => window.clearInterval(intervalId);
}

function getClockSnapshot() {
  return Math.floor(Date.now() / clockTickMs) * clockTickMs;
}

function getServerClockSnapshot(): number | null {
  return null;
}

function buildCalendarHref(
  dayKey: string | null,
  branchId: string | null,
  tenantId: string | null
) {
  const params = new URLSearchParams();

  if (dayKey) {
    params.set("gun", dayKey);
  }

  if (branchId) {
    params.set("sube", branchId);
  }

  if (tenantId) {
    params.set("tenantId", tenantId);
  }

  const query = params.toString();
  return query ? `${routes.business.calendar}?${query}` : routes.business.calendar;
}

export function BusinessCalendarPage({
  appointments,
  branches,
  dayKey,
  pendingCount,
  selectedBranchId,
  tenantId,
  todayKey
}: BusinessCalendarPageProps) {
  const isMobile = useIsMobile();
  const router = useRouter();
  const [isNavigating, startNavigation] = useTransition();
  const ops = useAppointmentOperations(tenantId);
  // Mount sonrasi baslayan duvar saati (hydration uyusmazligi olmasin diye sunucuda null).
  const nowMs = useSyncExternalStore(
    subscribeToClock,
    getClockSnapshot,
    getServerClockSnapshot
  );
  // Detay yuzeyinde acik olan randevunun kimligi (operasyon secimi buradan yapilir).
  const [detailAppointmentId, setDetailAppointmentId] = useState<string | null>(
    null
  );

  const selectedBranch =
    branches.find((branch) => branch.id === selectedBranchId) ?? null;
  const timeZoneId = selectedBranch?.timeZoneId ?? null;
  const isToday = dayKey !== null && dayKey === todayKey;
  const dayStartUtc =
    dayKey && timeZoneId
      ? parseBranchDateTimeLocalValue(`${dayKey}T12:00`, timeZoneId)
      : null;

  const dayAppointments = useMemo(
    () =>
      appointments
        .map((appointment) => {
          const override = appointment.appointmentId
            ? ops.statusOverrides[appointment.appointmentId]
            : undefined;
          return override ? { ...appointment, status: override } : appointment;
        })
        .sort((left, right) =>
          (left.startUtc ?? "").localeCompare(right.startUtc ?? "")
        ),
    [appointments, ops.statusOverrides]
  );

  // TEK EKSEN: personel. Her personel bir sutun; atanmamislar sona.
  const staffColumns = useMemo(
    () => groupByStaff(dayAppointments),
    [dayAppointments]
  );

  const detailAppointment = useMemo(
    () =>
      dayAppointments.find(
        (appointment) => appointment.appointmentId === detailAppointmentId
      ) ?? null,
    [dayAppointments, detailAppointmentId]
  );

  function navigate(nextDayKey: string | null, nextBranchId: string | null) {
    startNavigation(() => {
      router.push(buildCalendarHref(nextDayKey, nextBranchId, tenantId), {
        scroll: false
      });
    });
  }

  function selectOperation(
    appointment: BusinessAppointment,
    kind: AppointmentOperationKind
  ) {
    // Once detay yuzeyini kapat, sonra operasyon taslagini ac (ust uste binmesin).
    setDetailAppointmentId(null);
    ops.openOperation(appointment, kind);
  }

  if (!selectedBranch || !timeZoneId || !dayKey) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Gün takvimi" title="Takvim" />
        <Card>
          <CardContent className="px-0">
            <EmptyState
              action={
                <Button asChild className="min-h-11">
                  <Link href={withTenant(routes.business.branches, tenantId)}>Şube ekle</Link>
                </Button>
              }
              description="Takvim, şubenin saat dilimine göre çizilir. Önce saat dilimi tanımlı bir şube ekle."
              icon={<CalendarDays aria-hidden className="size-6" />}
              title="Henüz şube yok"
            />
          </CardContent>
        </Card>
      </div>
    );
  }

  const nowUtc = nowMs === null ? null : new Date(nowMs).toISOString();
  const nowLabel = nowUtc ? formatBranchTimeLabel(nowUtc, timeZoneId) : null;
  const showNowLine = isToday && nowUtc !== null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isToday ? "Bugün" : "Gün takvimi"}
        title={formatBranchDateLabel(dayStartUtc ?? `${dayKey}T12:00:00Z`, timeZoneId)}
        description={
          <>
            {selectedBranch.displayName} · saatler{" "}
            <strong className="font-medium text-foreground">şube saatine</strong> (
            {timeZoneId}) göre gösterilir — cihazının saatine çevrilmez.
          </>
        }
        actions={
          <>
            <Button
              aria-label="Önceki gün"
              className="min-h-11"
              onClick={() => navigate(shiftDayKey(dayKey, -1), selectedBranch.id)}
              variant="outline"
            >
              <ChevronLeft aria-hidden className="size-4" />
              Önceki gün
            </Button>
            <Button
              aria-pressed={isToday}
              className="min-h-11"
              onClick={() => navigate(todayKey, selectedBranch.id)}
              variant="secondary"
            >
              Bugün
            </Button>
            <Button
              aria-label="Sonraki gün"
              className="min-h-11"
              onClick={() => navigate(shiftDayKey(dayKey, 1), selectedBranch.id)}
              variant="outline"
            >
              Sonraki gün
              <ChevronRight aria-hidden className="size-4" />
            </Button>
          </>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {branches.length > 1 ? (
          <div className="flex items-center gap-2">
            <label className="text-sm text-muted-foreground" htmlFor="calendar-branch">
              Şube
            </label>
            <Select
              onValueChange={(value) => navigate(dayKey, value)}
              value={selectedBranch.id}
            >
              <SelectTrigger className="min-h-11 w-64" id="calendar-branch">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {branches.map((branch) => (
                  <SelectItem key={branch.id} value={branch.id}>
                    {branch.displayName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : (
          <span />
        )}
        {pendingCount ? (
          <Button asChild className="min-h-11" variant="outline">
            <Link href={withTenant(routes.business.requests, tenantId)}>
              Bekleyen talepler ({pendingCount})
            </Link>
          </Button>
        ) : null}
      </div>

      <div
        aria-busy={isNavigating}
        className={cn("space-y-6 transition-opacity", isNavigating && "opacity-60")}
      >
        {dayAppointments.length === 0 ? (
          <Card>
            <CardContent className="px-0">
              <EmptyState
                description="Başka bir güne geçmek için önceki veya sonraki gün düğmelerini kullan."
                icon={<CalendarDays aria-hidden className="size-6" />}
                title="Bu günde kesinleşmiş randevu yok"
              />
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Masaustu/tablet: personel sutunlari (tek eksen). Cok personelde yatay kaydirir. */}
            <div className="hidden overflow-x-auto pb-2 md:block">
              <div className="flex gap-4">
                {staffColumns.map((column) => (
                  <section
                    className="flex w-72 shrink-0 flex-col gap-3"
                    key={column.key}
                  >
                    <div className="sticky top-0 flex items-center justify-between gap-2 border-t border-border bg-background pt-3">
                      <h2 className="truncate text-sm font-semibold text-foreground">
                        {column.name}
                      </h2>
                      <Badge variant="outline">{column.appointments.length}</Badge>
                    </div>
                    <BlockList
                      appointments={column.appointments}
                      nowLabel={nowLabel}
                      nowUtc={showNowLine ? nowUtc : null}
                      onOpen={setDetailAppointmentId}
                      timeZoneId={timeZoneId}
                    />
                  </section>
                ))}
              </div>
            </div>

            {/* <768px: tek gun, dikey ajanda listesi (personel etiketi blok icinde). */}
            <div className="grid gap-3 md:hidden">
              <BlockList
                appointments={dayAppointments}
                nowLabel={nowLabel}
                nowUtc={showNowLine ? nowUtc : null}
                onOpen={setDetailAppointmentId}
                showStaff
                timeZoneId={timeZoneId}
              />
            </div>
          </>
        )}
      </div>

      {detailAppointment ? (
        <AppointmentDetail
          appointment={detailAppointment}
          isMobile={isMobile}
          isSubmitting={
            ops.actingAppointmentId === detailAppointment.appointmentId
          }
          onClose={() => setDetailAppointmentId(null)}
          onSelect={selectOperation}
        />
      ) : null}

      {ops.draft ? (
        <OperationSurface
          draft={ops.draft}
          isMobile={isMobile}
          isSubmitting={
            ops.actingAppointmentId === ops.draft.appointment.appointmentId
          }
          onClose={ops.closeDraft}
          onDraftChange={ops.updateDraft}
          onSubmit={() => void ops.submitOperation()}
        />
      ) : null}
    </div>
  );
}

/** Bloklari sirayla cizer; bugunse "Simdi" cizgisini dogru araya yerlestirir. */
function BlockList({
  appointments,
  nowLabel,
  nowUtc,
  onOpen,
  showStaff = false,
  timeZoneId
}: {
  appointments: ReadonlyArray<BusinessAppointment>;
  nowLabel: string | null;
  nowUtc: string | null;
  onOpen: (appointmentId: string | null) => void;
  showStaff?: boolean;
  timeZoneId: string;
}) {
  const nowIndex =
    nowUtc === null
      ? -1
      : (() => {
          const index = appointments.findIndex(
            (appointment) => (appointment.startUtc ?? "") > nowUtc
          );
          return index === -1 ? appointments.length : index;
        })();

  const items: React.ReactNode[] = appointments.map((appointment, index) => (
    <AppointmentBlock
      appointment={appointment}
      branchTimeZoneId={timeZoneId}
      key={blockKey(appointment, index)}
      onOpen={() => onOpen(appointment.appointmentId ?? null)}
      showStaff={showStaff}
    />
  ));

  if (nowIndex >= 0) {
    items.splice(nowIndex, 0, <NowLine key="now-line" label={nowLabel} />);
  }

  return <>{items}</>;
}

function NowLine({ label }: { label: string | null }) {
  return (
    <div aria-label={`Şimdi ${label ?? ""}`} className="flex items-center gap-2" role="separator">
      <span aria-hidden className="size-2 rounded-full bg-[#B4532A]" />
      <span className="h-0.5 flex-1 bg-[#B4532A]" />
      <span className="text-xs font-semibold tabular-nums text-[#B4532A]">
        Şimdi {label}
      </span>
    </div>
  );
}

/** Takvim blogu: dokunma hedefi min 44px, statu ikon + rozet METNI tasir. */
function AppointmentBlock({
  appointment,
  branchTimeZoneId,
  onOpen,
  showStaff = false
}: {
  appointment: BusinessAppointment;
  branchTimeZoneId: string;
  onOpen: () => void;
  showStaff?: boolean;
}) {
  const status = getAppointmentStatus(appointment);
  const visual = visualFor(status);
  const Icon = visual.icon;
  const start = appointment.startUtc
    ? formatBranchTimeLabel(appointment.startUtc, branchTimeZoneId)
    : "--:--";
  const end = appointment.endUtc
    ? formatBranchTimeLabel(appointment.endUtc, branchTimeZoneId)
    : "--:--";

  return (
    <button
      className={cn(
        "flex min-h-14 w-full flex-col gap-1.5 rounded-xl border border-l-4 border-border bg-card p-3 text-left shadow-xs transition hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
        visual.accent,
        visual.extra
      )}
      onClick={onOpen}
      type="button"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm font-semibold tabular-nums text-foreground">
          <Icon aria-hidden className="size-4 shrink-0" />
          {start} – {end}
        </span>
        <StatusBadge status={status} />
      </div>
      <span className="truncate text-sm text-foreground">
        {getServiceSummary(appointment)}
      </span>
      <span className="text-xs text-muted-foreground">
        {getDurationMinutes(appointment)} dk
        {showStaff
          ? ` · ${appointment.staffMemberDisplayName ?? "Personel atanmamış"}`
          : ""}
      </span>
    </button>
  );
}

/**
 * Randevu detayi + operasyon secimi.
 *
 * Masaustunde Dialog, mobilde alttan Sheet. Operasyon dugmeleri describeAppointmentActions
 * ile uretilir -- liste ekraniyla AYNI kurallar (kapali aksiyon disabled + nedeni etikette).
 */
function AppointmentDetail({
  appointment,
  isMobile,
  isSubmitting,
  onClose,
  onSelect
}: {
  appointment: BusinessAppointment;
  isMobile: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onSelect: (
    appointment: BusinessAppointment,
    kind: AppointmentOperationKind
  ) => void;
}) {
  const status = getAppointmentStatus(appointment);
  const actions = describeAppointmentActions(appointment, isSubmitting);
  const title = getServiceSummary(appointment);
  const description = formatWindow(appointment);

  const body = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={status} />
        <span className="text-sm text-muted-foreground">
          {getDurationMinutes(appointment)} dk
        </span>
      </div>

      <dl className="grid gap-3 text-sm">
        <div>
          <dt className="text-muted-foreground">Personel</dt>
          <dd className="text-foreground">
            {appointment.staffMemberDisplayName ?? "Personel atanmamış"}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Müşteri</dt>
          {/* Musteri backend'de ZATEN maskeli doner; "tam bilgiyi goster" ucu YOKTUR. */}
          <dd className="text-foreground">
            {appointment.customer?.maskedPhone ?? "Telefon yok"}
          </dd>
          <dd className="text-muted-foreground">
            {appointment.customer?.maskedEmail ?? "E-posta yok"}
          </dd>
        </div>
        {appointment.businessNote ? (
          <div>
            <dt className="text-muted-foreground">İşletme notu</dt>
            <dd className="rounded-md bg-muted px-3 py-2 text-foreground">
              {appointment.businessNote}
            </dd>
          </div>
        ) : null}
      </dl>

      <div className="grid gap-2">
        {actions.map((action) => (
          <Button
            className="min-h-11 w-full justify-start"
            disabled={action.disabled}
            key={action.kind}
            onClick={() => onSelect(appointment, action.kind)}
            variant={action.destructive ? "destructive" : "outline"}
          >
            {action.label}
          </Button>
        ))}
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <Sheet onOpenChange={(open) => (open ? undefined : onClose())} open>
        <SheetContent className="max-h-[90vh] overflow-y-auto" side="bottom">
          <SheetHeader>
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription>{description}</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-4">{body}</div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog onOpenChange={(open) => (open ? undefined : onClose())} open>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}

type StaffColumn = {
  key: string;
  name: string;
  appointments: BusinessAppointment[];
};

/** Randevulari personele gore sutunlara ayirir; atanmamis personel EN SONA. */
function groupByStaff(
  appointments: ReadonlyArray<BusinessAppointment>
): StaffColumn[] {
  const columns = new Map<string, StaffColumn>();

  for (const appointment of appointments) {
    const key = appointment.staffMemberId ?? UNASSIGNED_STAFF_KEY;
    const existing = columns.get(key);

    if (existing) {
      existing.appointments.push(appointment);
      continue;
    }

    columns.set(key, {
      key,
      name: appointment.staffMemberDisplayName ?? "Personel atanmamış",
      appointments: [appointment]
    });
  }

  return Array.from(columns.values()).sort((left, right) => {
    if (left.key === UNASSIGNED_STAFF_KEY) {
      return 1;
    }
    if (right.key === UNASSIGNED_STAFF_KEY) {
      return -1;
    }
    return left.name.localeCompare(right.name, "tr");
  });
}


function blockKey(appointment: BusinessAppointment, index: number): string {
  return appointment.appointmentId ?? `${appointment.branchId ?? "sube"}-${index}`;
}
