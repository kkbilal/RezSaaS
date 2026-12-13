"use client";

import Link from "next/link";
import { useMemo } from "react";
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
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { PageHeader } from "@/components/ui/page-header";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { useIsMobile } from "@/shared/hooks/use-mobile";
import { EmptyState } from "@/shared/ui/empty-state";
import { StatusBadge } from "@/shared/ui/status-badge";
import { routes } from "@/shared/config/routes";

/**
 * /panel/randevular -- kesinlesmis randevularin LISTE gorunumu.
 *
 * Takvim (/panel/takvim) ayni veriyi zaman izgarasi olarak cizer; burasi mobilde takvimin
 * yerine gecen, operasyona odakli gorunumdur. Alti operasyon da (tamamla / iptal / gelmedi /
 * not / yeniden planla) ORTAK useAppointmentOperations + OperationSurface uzerinden kosar --
 * cagri mantigi ve diyalog bu dosyada TEKRARLANMAZ.
 *
 * SAAT DILIMI: her satir kendi SUBESININ saat diliminde yazilir. Tarayici saatine cevirmek
 * sessiz bir yanlistir; sube baska sehirde olabilir.
 */

export type AppointmentListTab = "yaklasan" | "acik" | "gecmis";

type TabDefinition = {
  description: string;
  label: string;
  value: AppointmentListTab;
};

const appointmentListTabs: ReadonlyArray<TabDefinition> = [
  {
    description: "Şu andan itibaren 90 gün içindeki onaylı randevular.",
    label: "Yaklaşan",
    value: "yaklasan"
  },
  {
    description:
      "Saati geçmiş ama henüz Tamamlandı veya Gelmedi olarak işaretlenmemiş randevular.",
    label: "Açık kalan",
    value: "acik"
  },
  {
    description:
      "Son 90 gündeki tüm randevular: tamamlanan, gelinmeyen, iptal edilen ve açık kalanlar.",
    label: "Geçmiş",
    value: "gecmis"
  }
];

/** Bilinmeyen/eksik ?durum= degeri sessizce "Yaklasan" sekmesine duser. */
export function parseAppointmentListTab(
  value: string | null | undefined
): AppointmentListTab {
  return appointmentListTabs.some((tab) => tab.value === value)
    ? (value as AppointmentListTab)
    : "yaklasan";
}

type BusinessAppointmentListPageProps = {
  appointments: ReadonlyArray<BusinessAppointment>;
  openPastCount: number | null;
  page: number;
  pageSize: number;
  tab: AppointmentListTab;
  tenantId: string | null;
  totalCount: number;
};

function buildListHref(
  tab: AppointmentListTab,
  page: number,
  tenantId: string | null
): string {
  const params = new URLSearchParams();

  if (tab !== "yaklasan") {
    params.set("durum", tab);
  }

  if (page > 1) {
    params.set("sayfa", String(page));
  }

  if (tenantId) {
    params.set("tenantId", tenantId);
  }

  const query = params.toString();
  return query
    ? `${routes.business.appointments}?${query}`
    : routes.business.appointments;
}

export function BusinessAppointmentListPage({
  appointments,
  openPastCount,
  page,
  pageSize,
  tab,
  tenantId,
  totalCount
}: BusinessAppointmentListPageProps) {
  const isMobile = useIsMobile();

  // Randevu operasyonlari (taslak/gonderim/statu override) ortak kancada.
  const ops = useAppointmentOperations(tenantId);
  const activeTab =
    appointmentListTabs.find((candidate) => candidate.value === tab) ??
    appointmentListTabs[0];
  const pageCount = Math.max(1, Math.ceil(totalCount / Math.max(1, pageSize)));

  const visibleRows = useMemo(
    () =>
      appointments.map((appointment) => {
        const override = appointment.appointmentId
          ? ops.statusOverrides[appointment.appointmentId]
          : undefined;

        return override ? { ...appointment, status: override } : appointment;
      }),
    [appointments, ops.statusOverrides]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="İşletme paneli"
        title="Randevular"
        description={
          <>
            Kesinleşmiş randevuların listesi. Saatler her randevunun kendi{" "}
            <strong className="font-medium text-foreground">şube saatine</strong>{" "}
            göre yazılır — cihazının saatine çevrilmez.
          </>
        }
      />

      {/* Sekmeler URL'de tutulur ve her biri sunucuya kendi filtresiyle sorulur. */}
      <div className="space-y-3">
        <nav
          aria-label="Randevu görünümleri"
          className="flex w-full flex-wrap gap-2 sm:w-fit"
        >
          {appointmentListTabs.map((candidate) => {
            const isActive = candidate.value === tab;
            const label =
              candidate.value === "acik" && openPastCount
                ? `${candidate.label} (${openPastCount})`
                : candidate.value === tab
                  ? `${candidate.label} (${totalCount})`
                  : candidate.label;

            return (
              <Button
                asChild
                className="min-h-11 flex-1 px-4 sm:flex-none"
                key={candidate.value}
                variant={isActive ? "default" : "outline"}
              >
                <Link
                  aria-current={isActive ? "page" : undefined}
                  href={buildListHref(candidate.value, 1, tenantId)}
                >
                  {label}
                </Link>
              </Button>
            );
          })}
        </nav>

        <p className="text-sm text-muted-foreground">{activeTab?.description}</p>
      </div>

      {visibleRows.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              title={
                tab === "acik"
                  ? "Açık kalan randevu yok"
                  : tab === "yaklasan"
                    ? "Yaklaşan randevu yok"
                    : "Bu dönemde randevu yok"
              }
              description={
                tab === "acik"
                  ? "Saati geçen tüm randevular sonuçlandırılmış."
                  : tab === "yaklasan"
                    ? "Bir talebi onayladığında randevu burada görünür."
                    : "Son 90 günde kayıtlı randevu bulunmuyor."
              }
            />
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Masaustu/tablet: tablo. Mobilde tabloyu yatay kaydirtmak yerine karta duseriz. */}
          <Card className="hidden gap-0 overflow-hidden py-0 md:block">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tarih ve saat</TableHead>
                    <TableHead>Müşteri</TableHead>
                    <TableHead>Hizmet</TableHead>
                    <TableHead>Personel</TableHead>
                    <TableHead>Durum</TableHead>
                    <TableHead className="text-right">İşlem</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleRows.map((appointment, index) => (
                    <TableRow
                      className="hover:bg-muted/50"
                      key={rowKey(appointment, index)}
                    >
                      <TableCell className="align-top">
                        <AppointmentWhen appointment={appointment} />
                      </TableCell>
                      <TableCell className="align-top">
                        <AppointmentCustomer appointment={appointment} />
                      </TableCell>
                      <TableCell className="align-top">
                        <AppointmentService appointment={appointment} />
                      </TableCell>
                      <TableCell className="align-top text-sm">
                        {appointment.staffMemberDisplayName ?? "Personel atanmamış"}
                      </TableCell>
                      <TableCell className="align-top">
                        <AppointmentStatusBadge appointment={appointment} />
                      </TableCell>
                      <TableCell className="align-top text-right">
                        <AppointmentActions
                          appointment={appointment}
                          isSubmitting={
                            ops.actingAppointmentId === appointment.appointmentId
                          }
                          onSelect={ops.openOperation}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Card>

          {/* <768px: kart listesi. */}
          <div className="grid gap-3 md:hidden">
            {visibleRows.map((appointment, index) => (
              <Card className="gap-0 py-0" key={rowKey(appointment, index)}>
                <CardHeader className="border-b border-border p-5">
                  <div className="flex items-start justify-between gap-3">
                    <AppointmentWhen appointment={appointment} />
                    <AppointmentStatusBadge appointment={appointment} />
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 p-5">
                  <AppointmentService appointment={appointment} />
                  <div className="text-sm">
                    <p className="text-muted-foreground">Personel</p>
                    <p>{appointment.staffMemberDisplayName ?? "Personel atanmamış"}</p>
                  </div>
                  <div className="text-sm">
                    <p className="text-muted-foreground">Müşteri</p>
                    <AppointmentCustomer appointment={appointment} />
                  </div>
                  {appointment.businessNote ? (
                    <p className="rounded-md bg-muted px-3 py-2 text-sm">
                      <span className="font-medium">Not: </span>
                      {appointment.businessNote}
                    </p>
                  ) : null}
                  <AppointmentActions
                    appointment={appointment}
                    className="w-full"
                    isSubmitting={ops.actingAppointmentId === appointment.appointmentId}
                    onSelect={ops.openOperation}
                  />
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}

      {pageCount > 1 ? (
        <nav
          aria-label="Randevu sayfaları"
          className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground"
        >
          <span>
            Sayfa {page} / {pageCount} · toplam {totalCount} randevu
          </span>
          <div className="flex gap-2">
            {page > 1 ? (
              <Button asChild className="min-h-11" size="sm" variant="outline">
                <Link href={buildListHref(tab, page - 1, tenantId)}>Önceki</Link>
              </Button>
            ) : null}
            {page < pageCount ? (
              <Button asChild className="min-h-11" size="sm" variant="outline">
                <Link href={buildListHref(tab, page + 1, tenantId)}>Sonraki</Link>
              </Button>
            ) : null}
          </div>
        </nav>
      ) : null}

      {ops.draft ? (
        <OperationSurface
          draft={ops.draft}
          isMobile={isMobile}
          isSubmitting={ops.actingAppointmentId === ops.draft.appointment.appointmentId}
          onClose={ops.closeDraft}
          onDraftChange={ops.updateDraft}
          onSubmit={() => void ops.submitOperation()}
        />
      ) : null}
    </div>
  );
}

function AppointmentActions({
  appointment,
  className,
  isSubmitting,
  onSelect
}: {
  appointment: BusinessAppointment;
  className?: string;
  isSubmitting: boolean;
  onSelect: (
    appointment: BusinessAppointment,
    kind: AppointmentOperationKind
  ) => void;
}) {
  // Kapali aksiyon SILINMEZ, DISABLED birakilir ve NEDENI ETIKETE YAZILIR (describeAppointmentActions).
  // Tooltip kullanilamaz: dokunmatik cihazda tooltip yoktur.
  const actions = describeAppointmentActions(appointment, isSubmitting);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button className={`min-h-11 ${className ?? ""}`} variant="outline">
          İşlem
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {actions.map((action) => (
          <DropdownMenuItem
            className="min-h-11"
            disabled={action.disabled}
            key={action.kind}
            onSelect={() => onSelect(appointment, action.kind)}
            variant={action.destructive ? "destructive" : "default"}
          >
            {action.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AppointmentWhen({ appointment }: { appointment: BusinessAppointment }) {
  return (
    <div className="text-sm">
      <p className="font-medium">{formatWindow(appointment)}</p>
      {/* Sube adi GORUNUR: hangi sube hangi saat diliminde, kullanici bilmeli. */}
      <p className="text-muted-foreground">
        {appointment.branchDisplayName ?? "Şube adı yok"}
        {appointment.branchTimeZoneId ? ` · ${appointment.branchTimeZoneId}` : ""}
      </p>
    </div>
  );
}

/** Musteri bilgisi backend'de ZATEN maskeli doner; "tam bilgiyi goster" ucu YOKTUR. */
function AppointmentCustomer({
  appointment
}: {
  appointment: BusinessAppointment;
}) {
  const customer = appointment.customer;

  return (
    <div className="text-sm">
      <p>{customer?.maskedPhone ?? "Telefon yok"}</p>
      <p className="text-muted-foreground">
        {customer?.maskedEmail ?? "E-posta yok"}
      </p>
    </div>
  );
}

function AppointmentService({
  appointment
}: {
  appointment: BusinessAppointment;
}) {
  const lines = appointment.lines ?? [];

  return (
    <div className="text-sm">
      <p className="font-medium">{getServiceSummary(appointment)}</p>
      <p className="text-muted-foreground">
        {getDurationMinutes(appointment)} dk
        {lines.length > 1 ? ` · ${lines.length} hizmet` : ""}
      </p>
    </div>
  );
}

function AppointmentStatusBadge({
  appointment
}: {
  appointment: BusinessAppointment;
}) {
  const status = getAppointmentStatus(appointment);

  // StatusBadge renk + Turkce metin birlikte verir; renk tek sinyal degildir.
  // Bilinmeyen statu de metin olarak yazilir (statusCopy fallback), sessizce bos rozet cizilmez.
  return <StatusBadge status={status} />;
}

function rowKey(appointment: BusinessAppointment, index: number): string {
  return appointment.appointmentId ?? `${appointment.branchId ?? "sube"}-${index}`;
}
