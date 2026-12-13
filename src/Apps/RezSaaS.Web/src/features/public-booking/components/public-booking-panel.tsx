"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { Check, Clock, History } from "lucide-react";
import {
  addDaysToDateString,
  bookingDraftStorageKey,
  bookingHorizonDays,
  createBookingDraft,
  getCreateErrorCopy,
  parseBookingDraft,
  readBookingLimitDetails,
  readErrorCode,
  shouldRecoverSlotSelection,
  toUtcIsoString,
  type BookingDraft
} from "@/features/public-booking/lib/booking-draft";
import type { PublicBusinessProfile } from "@/features/public-discovery/api/public-businesses";
import { showStaffNames } from "@/features/public-discovery/lib/staff-display";
import { apiClient } from "@/shared/api/client";
import type { ApiSchema } from "@/shared/api/types";
import { routes, withReturnTo } from "@/shared/config/routes";
import { createWebIdempotencyKey } from "@/shared/lib/idempotency";
import { formatDurationMinutes, formatMoney } from "@/shared/lib/money";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/shared/lib/cn";

type PublicSlotSearchResponse = ApiSchema<"PublicSlotSearchResponse">;
type PublicSlot = ApiSchema<"PublicSlotResponse">;
type Branch = NonNullable<PublicBusinessProfile["branches"]>[number];
type Service = NonNullable<PublicBusinessProfile["services"]>[number];
type ServiceVariant = NonNullable<Service["variants"]>[number];
type VariantOption = ServiceVariant & { id: string; serviceName: string };

type PublicBookingPanelProps = {
  profile: PublicBusinessProfile;
};

type SubmittedSlot = {
  localEnd?: string;
  localStart?: string;
};

type SubmitState =
  | { kind: "idle" }
  | { kind: "submitting" }
  | {
      kind: "success";
      expiresAtUtc?: string | null;
      slot: SubmittedSlot | null;
      status?: string | null;
    }
  | { kind: "error"; message: string };

const dateStripLength = 14;
const weekdayKeys = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday"
];

export function PublicBookingPanel({ profile }: PublicBookingPanelProps) {
  const businessSlug = profile.slug ?? "";
  const branches = useMemo(() => profile.branches ?? [], [profile.branches]);
  const services = useMemo(() => profile.services ?? [], [profile.services]);
  const variantOptions = useMemo(() => createVariantOptions(services), [services]);
  const staffNamesVisible = showStaffNames(profile.metadata?.staffDisplayPolicy);
  const [selectedBranchSlug, setSelectedBranchSlug] = useState(
    branches[0]?.slug ?? ""
  );
  const selectedBranch = useMemo(
    () => branches.find((branch) => branch.slug === selectedBranchSlug) ?? branches[0],
    [branches, selectedBranchSlug]
  );
  const branchTimeZoneId = selectedBranch?.timeZoneId ?? "Europe/Istanbul";
  const today = getTodayInTimeZone(branchTimeZoneId);
  const maxDate = addDaysToDateString(today, bookingHorizonDays);
  const [date, setDate] = useState(() =>
    getTodayInTimeZone(branches[0]?.timeZoneId ?? "Europe/Istanbul")
  );
  const [selectedVariantIds, setSelectedVariantIds] = useState<string[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState("");
  const [slotState, setSlotState] = useState<{
    error?: string;
    isLoading: boolean;
    result?: PublicSlotSearchResponse;
  }>({ isLoading: false });
  const [selectedSlotStartUtc, setSelectedSlotStartUtc] = useState("");
  const [restoredSlot, setRestoredSlot] = useState<SubmittedSlot | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [submitState, setSubmitState] = useState<SubmitState>({ kind: "idle" });

  const selectedVariants = useMemo(
    () => variantOptions.filter((option) => selectedVariantIds.includes(option.id)),
    [selectedVariantIds, variantOptions]
  );
  const selectedSlot = useMemo(
    () =>
      (slotState.result?.slots ?? []).find(
        (slot) => slot.startUtc === selectedSlotStartUtc
      ) ?? null,
    [selectedSlotStartUtc, slotState.result?.slots]
  );
  const displayedSlot: SubmittedSlot | null = selectedSlot
    ? { localEnd: selectedSlot.localEnd, localStart: selectedSlot.localStart }
    : selectedSlotStartUtc
      ? restoredSlot
      : null;
  const hasSearched = slotState.result !== undefined;
  // HideNames: backend returns no staff members; the staff choice is hidden entirely.
  const staffOptions = staffNamesVisible ? (selectedBranch?.staffMembers ?? []) : [];
  const dateStrip = useMemo(
    () => createDateStrip(today, dateStripLength, selectedBranch?.workingHours ?? []),
    [today, selectedBranch?.workingHours]
  );
  const totals = getTotals(selectedVariants);
  const currentStep = selectedSlotStartUtc ? 3 : selectedVariantIds.length > 0 ? 2 : 1;

  function resetBookingIntent() {
    setIdempotencyKey("");
    setRestoredSlot(null);
    clearBookingDraft();
  }

  function clearSelection() {
    setSelectedSlotStartUtc("");
    resetBookingIntent();
    setSubmitState({ kind: "idle" });
  }

  useEffect(() => {
    const draft = readBookingDraft(businessSlug);

    if (!draft) {
      return;
    }

    const restoreDraft = window.setTimeout(() => {
      setSelectedBranchSlug(draft.branchSlug);
      setDate(draft.date);
      setSelectedVariantIds(draft.serviceVariantIds);
      setSelectedStaffId(draft.staffMemberId ?? "");
      setSelectedSlotStartUtc(draft.startUtc);
      setRestoredSlot({ localEnd: draft.localEnd, localStart: draft.localStart });
      setIdempotencyKey(draft.idempotencyKey);
      setSubmitState({ kind: "idle" });
    }, 0);

    return () => window.clearTimeout(restoreDraft);
  }, [businessSlug]);

  function toggleVariant(variantId: string) {
    setSelectedVariantIds((current) =>
      current.includes(variantId)
        ? current.filter((item) => item !== variantId)
        : [...current, variantId]
    );
    setSlotState({ isLoading: false });
    clearSelection();
  }

  async function searchSlots(options?: { date?: string; staffId?: string }) {
    const searchDate = options?.date ?? date;
    const staffId = options?.staffId ?? selectedStaffId;

    if (!businessSlug || !selectedBranch?.slug || selectedVariantIds.length === 0) {
      setSlotState({
        error: "Saatleri görmek için önce en az bir hizmet seçmelisin.",
        isLoading: false
      });
      return;
    }

    setSlotState({ isLoading: true });
    clearSelection();

    try {
      const { data, response } = await apiClient.GET(
        "/api/public/businesses/{slug}/slots",
        {
          params: {
            path: { slug: businessSlug },
            query: {
              branchSlug: selectedBranch.slug,
              date: searchDate,
              serviceVariantIds: selectedVariantIds.join(","),
              staffMemberId: staffId || undefined
            }
          }
        }
      );

      if (!response.ok || !data) {
        setSlotState({
          error: getSlotErrorCopy(response.status, searchDate > maxDate),
          isLoading: false
        });
        return;
      }

      setSlotState({ isLoading: false, result: data });
    } catch {
      setSlotState({
        error: "Uygun saatler şu anda alınamadı. Lütfen tekrar dene.",
        isLoading: false
      });
    }
  }

  function selectDate(nextDate: string) {
    if (!nextDate || nextDate < today || nextDate > maxDate) {
      return;
    }

    setDate(nextDate);

    if (selectedVariantIds.length > 0) {
      void searchSlots({ date: nextDate });
    } else {
      setSlotState({ isLoading: false });
      clearSelection();
    }
  }

  function selectStaff(staffId: string) {
    setSelectedStaffId(staffId);

    if (hasSearched && selectedVariantIds.length > 0) {
      void searchSlots({ staffId });
    } else {
      clearSelection();
    }
  }

  async function submitAppointmentRequest() {
    if (!selectedBranch?.slug || selectedVariantIds.length === 0 || !selectedSlotStartUtc) {
      setSubmitState({
        kind: "error",
        message: "Talep göndermek için hizmet ve saat seçmelisin."
      });
      return;
    }

    const requestIdempotencyKey = idempotencyKey || createIdempotencyKey();
    const submittedSlot = displayedSlot;
    setIdempotencyKey(requestIdempotencyKey);
    setSubmitState({ kind: "submitting" });
    // Written BEFORE sending: a 401 redirects to login and the selection survives the trip.
    persistBookingDraft({
      branchSlug: selectedBranch.slug,
      businessSlug,
      date,
      idempotencyKey: requestIdempotencyKey,
      localEnd: submittedSlot?.localEnd,
      localStart: submittedSlot?.localStart,
      serviceVariantIds: selectedVariantIds,
      staffMemberId: selectedStaffId || undefined,
      startUtc: selectedSlotStartUtc
    });

    try {
      const { data, error, response } = await apiClient.POST(
        "/api/public/businesses/{slug}/appointment-requests",
        {
          body: {
            branchSlug: selectedBranch.slug,
            serviceVariantIds: selectedVariantIds,
            staffMemberId: selectedStaffId || null,
            startUtc: toUtcIsoString(selectedSlotStartUtc)
          },
          params: {
            header: { "Idempotency-Key": requestIdempotencyKey },
            path: { slug: businessSlug }
          }
        }
      );

      if (response.status === 401) {
        window.location.href = withReturnTo(
          routes.auth.login,
          `${routes.public.businessProfile(businessSlug)}#rezervasyon`
        );
        return;
      }

      if (!response.ok || !data) {
        const errorCode = readErrorCode(error);

        if (shouldRecoverSlotSelection(response.status, errorCode)) {
          setSelectedSlotStartUtc("");
          resetBookingIntent();
        }

        setSubmitState({
          kind: "error",
          message: getCreateErrorCopy(
            response.status,
            errorCode,
            response.status === 429 ? readBookingLimitDetails(error) : null
          )
        });
        return;
      }

      clearBookingDraft();
      setSubmitState({
        expiresAtUtc: data.expiresAtUtc,
        kind: "success",
        slot: submittedSlot,
        status: data.status
      });
    } catch {
      setSubmitState({
        kind: "error",
        message: "Talep şu anda gönderilemedi. Bağlantını kontrol edip tekrar dene."
      });
    }
  }

  const isSubmitting = submitState.kind === "submitting";
  const canSubmit = Boolean(selectedSlotStartUtc) && !isSubmitting;

  if (submitState.kind === "success") {
    return (
      <Card id="rezervasyon">
        <CardContent>
          <RequestSubmitted
            branch={selectedBranch}
            expiresAtUtc={submitState.expiresAtUtc}
            slot={submitState.slot}
            status={submitState.status}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card id="rezervasyon">
      <CardHeader className="space-y-3">
        <div className="space-y-1">
          <CardTitle className="text-xl">Randevu talep et</CardTitle>
          <CardDescription>
            Hizmetini seç, uygun saati bul, talebini gönder. Randevu işletme onaylayınca
            kesinleşir.
          </CardDescription>
        </div>
        <StepProgress current={currentStep} total={3} />
      </CardHeader>

      <CardContent className="space-y-6">
        {restoredSlot && selectedSlotStartUtc ? (
          <Alert>
            <History aria-hidden="true" />
            <AlertTitle>Kaldığın yerden devam ediyorsun</AlertTitle>
            <AlertDescription>
              Seçimlerin geri yüklendi. Özeti kontrol edip talebini gönderebilirsin.
            </AlertDescription>
          </Alert>
        ) : null}

        {branches.length > 1 ? (
          <div className="space-y-2">
            <Label htmlFor="booking-branch">Şube</Label>
            <Select
              onValueChange={(value) => {
                const branch = branches.find((item) => item.slug === value);
                setSelectedBranchSlug(value);
                setDate(getTodayInTimeZone(branch?.timeZoneId ?? "Europe/Istanbul"));
                setSlotState({ isLoading: false });
                clearSelection();
              }}
              value={selectedBranchSlug}
            >
              <SelectTrigger className="min-h-11 w-full sm:max-w-sm" id="booking-branch">
                <SelectValue placeholder="Şube seç" />
              </SelectTrigger>
              <SelectContent>
                {branches.map((branch) => (
                  <SelectItem key={branch.slug} value={branch.slug ?? ""}>
                    {branch.displayName ?? "Şube"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}

        <ServiceSelection
          onToggle={toggleVariant}
          options={variantOptions}
          selectedVariantIds={selectedVariantIds}
        />

        {staffOptions.length > 0 ? (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-foreground">Personel tercihi</legend>
            <div className="flex flex-wrap gap-2" role="group">
              <ChoiceChip
                onClick={() => selectStaff("")}
                selected={selectedStaffId === ""}
              >
                Fark etmez (uygun personel atanır)
              </ChoiceChip>
              {staffOptions.map((staff) => (
                <ChoiceChip
                  key={staff.id}
                  onClick={() => selectStaff(staff.id ?? "")}
                  selected={selectedStaffId === staff.id}
                >
                  {staff.displayName?.trim() || "Personel"}
                </ChoiceChip>
              ))}
            </div>
          </fieldset>
        ) : null}

        <div className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h3 className="text-sm font-medium text-foreground">Tarih seç</h3>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              Başka bir tarih
              <input
                aria-label="Başka bir tarih seç"
                className="min-h-9 rounded-md border bg-transparent px-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                max={maxDate}
                min={today}
                onChange={(event) => selectDate(event.target.value)}
                type="date"
                value={date}
              />
            </label>
          </div>
          <DateStrip days={dateStrip} onSelect={selectDate} selectedDate={date} />
        </div>

        {!hasSearched && !slotState.isLoading ? (
          <Button
            className="min-h-11 w-full sm:w-auto"
            disabled={selectedVariantIds.length === 0}
            onClick={() => void searchSlots()}
            type="button"
          >
            Uygun saatleri göster
          </Button>
        ) : null}

        {slotState.error ? (
          <Alert variant="destructive">
            <AlertDescription>{slotState.error}</AlertDescription>
          </Alert>
        ) : null}

        <SlotResults
          canTryAnyStaff={selectedStaffId !== ""}
          hasSearched={hasSearched}
          isLoading={slotState.isLoading}
          onNextDay={() => selectDate(addDays(date, 1))}
          onSelect={(startUtc) => {
            setSelectedSlotStartUtc(startUtc);
            resetBookingIntent();
            setSubmitState({ kind: "idle" });
          }}
          onTryAnyStaff={() => selectStaff("")}
          selectedSlotStartUtc={selectedSlotStartUtc}
          slots={slotState.result?.slots ?? []}
          timeZoneId={slotState.result?.branchTimeZoneId ?? selectedBranch?.timeZoneId}
        />

        {selectedVariants.length > 0 ? (
          <>
            <Separator />
            <BookingSummary
              branch={selectedBranch}
              date={date}
              selectedSlot={displayedSlot}
              selectedVariants={selectedVariants}
              staffName={
                selectedStaffId
                  ? staffOptions.find((staff) => staff.id === selectedStaffId)?.displayName
                  : null
              }
              staffNamesVisible={staffOptions.length > 0}
              totals={totals}
            />
          </>
        ) : null}

        {submitState.kind === "error" ? (
          <Alert variant="destructive">
            <AlertDescription>
              {submitState.message}{" "}
              {submitState.message.includes("Randevularım") ? (
                <Link className="font-medium underline" href={routes.customer.appointments}>
                  Taleplerime git
                </Link>
              ) : null}
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="space-y-2">
          <Button
            className="hidden min-h-11 lg:inline-flex"
            disabled={!canSubmit}
            onClick={() => void submitAppointmentRequest()}
            type="button"
          >
            {isSubmitting ? "Gönderiliyor..." : "Onay talebi gönder"}
          </Button>
          <p className="text-xs leading-5 text-muted-foreground">
            Talebi göndermek için son adımda giriş yapacaksın. Seçimlerin kısa süre
            saklanır; girişten sonra kaldığın yerden devam edersin.
          </p>
        </div>
      </CardContent>

      {/* Mobile sticky summary bar: live summary + one primary action under the thumb. */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.06)] backdrop-blur supports-[backdrop-filter]:bg-background/85 lg:hidden">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1 text-xs leading-5">
            {selectedVariants.length > 0 ? (
              <>
                <p className="truncate font-medium text-foreground">
                  {selectedVariants.map((variant) => variant.serviceName).join(", ")}
                  {displayedSlot?.localStart
                    ? ` · ${formatShortDate(date)} ${formatLocalSlot(displayedSlot.localStart)}`
                    : ""}
                </p>
                <p className="tabular-nums text-muted-foreground">
                  {formatMoney(totals.price, totals.currencyCode)} ·{" "}
                  {formatDurationMinutes(totals.minutes)}
                </p>
              </>
            ) : (
              <p className="text-muted-foreground">Adım {currentStep}/3 · Hizmet seç</p>
            )}
          </div>
          <Button
            className="min-h-11 shrink-0"
            disabled={!canSubmit}
            onClick={() => void submitAppointmentRequest()}
            type="button"
          >
            {isSubmitting ? "Gönderiliyor..." : "Talebi gönder"}
          </Button>
        </div>
      </div>
    </Card>
  );
}

function StepProgress({ current, total }: { current: number; total: number }) {
  const labels = ["Hizmet seç", "Saat seç", "Talebi gönder"];

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-muted-foreground">
        Adım {current}/{total} · {labels[current - 1]}
      </p>
      <div
        aria-label={`Adım ${current}/${total}`}
        aria-valuemax={total}
        aria-valuemin={1}
        aria-valuenow={current}
        className="grid gap-1"
        role="progressbar"
        style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: total }, (_, index) => (
          <span
            className={cn(
              "h-1 rounded-full",
              index < current ? "bg-primary" : "bg-muted"
            )}
            key={index}
          />
        ))}
      </div>
    </div>
  );
}

function ChoiceChip({
  children,
  onClick,
  selected
}: {
  children: ReactNode;
  onClick: () => void;
  selected: boolean;
}) {
  return (
    <button
      aria-pressed={selected}
      className={cn(
        "inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
        selected
          ? "border-primary bg-primary text-primary-foreground"
          : "bg-background hover:bg-accent"
      )}
      onClick={onClick}
      type="button"
    >
      {selected ? <Check aria-hidden="true" className="size-3.5" /> : null}
      {children}
    </button>
  );
}

type StripDay = {
  date: string;
  dayNumber: string;
  isClosed: boolean;
  monthLabel: string;
  weekdayLabel: string;
};

function DateStrip({
  days,
  onSelect,
  selectedDate
}: {
  days: StripDay[];
  onSelect: (date: string) => void;
  selectedDate: string;
}) {
  return (
    <div
      className="-mx-1 flex snap-x gap-2 overflow-x-auto scroll-px-1 px-1 pb-1 [mask-image:linear-gradient(to_right,black_92%,transparent)]"
      role="group"
    >
      {days.map((day) => {
        const selected = day.date === selectedDate;

        return (
          <button
            aria-label={`${day.weekdayLabel} ${day.dayNumber} ${day.monthLabel}${day.isClosed ? ", kapalı" : ""}`}
            aria-pressed={selected}
            className={cn(
              "flex h-[4.5rem] w-14 shrink-0 snap-start flex-col items-center justify-center rounded-lg border text-center transition-colors outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
              selected
                ? "border-primary bg-primary text-primary-foreground"
                : day.isClosed
                  ? "border-dashed text-muted-foreground"
                  : "bg-background hover:bg-accent"
            )}
            disabled={day.isClosed}
            key={day.date}
            onClick={() => onSelect(day.date)}
            type="button"
          >
            <span className="text-[11px] font-medium">{day.weekdayLabel}</span>
            <span className="text-lg leading-6 font-semibold tabular-nums">
              {day.dayNumber}
            </span>
            <span className="text-[10px]">{day.isClosed ? "Kapalı" : day.monthLabel}</span>
          </button>
        );
      })}
    </div>
  );
}

function ServiceSelection({
  onToggle,
  options,
  selectedVariantIds
}: {
  onToggle: (variantId: string) => void;
  options: VariantOption[];
  selectedVariantIds: string[];
}) {
  if (options.length === 0) {
    return (
      <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
        Bu işletmede talep oluşturulabilecek hizmet bulunmuyor.
      </p>
    );
  }

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium text-foreground">
        Hizmetler{" "}
        <span className="font-normal text-muted-foreground">(birden fazla seçebilirsin)</span>
      </legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((option) => {
          const checked = selectedVariantIds.includes(option.id);

          return (
            <Label
              className={cn(
                "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3 font-normal transition-colors",
                checked ? "border-primary bg-accent" : "hover:bg-accent/50"
              )}
              key={option.id}
            >
              <Checkbox
                checked={checked}
                className="mt-0.5"
                onCheckedChange={() => onToggle(option.id)}
              />
              <span className="space-y-0.5">
                <span className="block text-sm font-medium text-foreground">
                  {option.serviceName}
                  {option.name ? ` · ${option.name}` : ""}
                </span>
                <span className="block text-sm tabular-nums text-muted-foreground">
                  {formatDurationMinutes(option.durationMinutes)} ·{" "}
                  {formatMoney(option.priceAmount, option.currencyCode)}
                </span>
              </span>
            </Label>
          );
        })}
      </div>
    </fieldset>
  );
}

function SlotResults({
  canTryAnyStaff,
  hasSearched,
  isLoading,
  onNextDay,
  onSelect,
  onTryAnyStaff,
  selectedSlotStartUtc,
  slots,
  timeZoneId
}: {
  canTryAnyStaff: boolean;
  hasSearched: boolean;
  isLoading: boolean;
  onNextDay: () => void;
  onSelect: (startUtc: string) => void;
  onTryAnyStaff: () => void;
  selectedSlotStartUtc: string;
  slots: PublicSlot[];
  timeZoneId?: string | null;
}) {
  if (isLoading) {
    return (
      <div aria-busy="true" aria-label="Uygun saatler aranıyor" className="space-y-3">
        <Skeleton className="h-4 w-24" />
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {Array.from({ length: 10 }, (_, index) => (
            <Skeleton className="h-11 rounded-lg" key={index} />
          ))}
        </div>
      </div>
    );
  }

  if (!hasSearched) {
    return null;
  }

  if (slots.length === 0) {
    return (
      <div className="space-y-3 rounded-lg border border-dashed p-4">
        <p className="text-sm text-foreground">
          Bu gün için uygun saat bulunamadı. Başka bir gün ya da farklı bir personel seçerek
          tekrar deneyebilirsin.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button className="min-h-11" onClick={onNextDay} type="button" variant="outline">
            Sonraki günü dene
          </Button>
          {canTryAnyStaff ? (
            <Button
              className="min-h-11"
              onClick={onTryAnyStaff}
              type="button"
              variant="outline"
            >
              Fark etmez ile dene
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  const groups = groupSlotsByDayPart(slots);

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-medium text-foreground">Saat seç</h3>
        {/* Times are the branch's local time (API-converted strings, never re-parsed). */}
        <p className="mt-0.5 text-xs text-muted-foreground">
          Saatler şubenin yerel saatidir{timeZoneId ? ` (${timeZoneId})` : ""}.
        </p>
      </div>

      {groups.map((group) => (
        <div className="space-y-2" key={group.label}>
          <p className="text-xs font-medium text-muted-foreground">{group.label}</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" role="group" aria-label={group.label}>
            {group.slots.map((slot) => {
              const selected = selectedSlotStartUtc === slot.startUtc;

              return (
                <button
                  aria-pressed={selected}
                  className={cn(
                    "flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-2 text-sm font-medium tabular-nums transition-colors outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    selected
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-background hover:bg-accent"
                  )}
                  key={slot.startUtc}
                  onClick={() => slot.startUtc && onSelect(slot.startUtc)}
                  type="button"
                >
                  {selected ? <Check aria-hidden="true" className="size-3.5" /> : null}
                  {formatLocalSlot(slot.localStart)}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function BookingSummary({
  branch,
  date,
  selectedSlot,
  selectedVariants,
  staffName,
  staffNamesVisible,
  totals
}: {
  branch?: Branch;
  date: string;
  selectedSlot: SubmittedSlot | null;
  selectedVariants: VariantOption[];
  staffName?: string | null;
  staffNamesVisible: boolean;
  totals: ReturnType<typeof getTotals>;
}) {
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-medium text-foreground">Talep özeti</h3>

      <ul className="space-y-1">
        {selectedVariants.map((variant) => (
          <li className="flex justify-between gap-4 text-sm" key={variant.id}>
            <span className="text-muted-foreground">
              {variant.serviceName}
              {variant.name ? ` · ${variant.name}` : ""}
            </span>
            <span className="tabular-nums text-foreground">
              {formatMoney(variant.priceAmount, variant.currencyCode)}
            </span>
          </li>
        ))}
      </ul>

      <Separator />

      <dl className="space-y-1 text-sm">
        <SummaryLine label="Şube" value={branch?.displayName ?? "Şube"} />
        {staffNamesVisible ? (
          <SummaryLine label="Personel" value={staffName?.trim() || "Fark etmez"} />
        ) : null}
        <SummaryLine label="Tarih" value={formatDateLabel(date)} />
        <SummaryLine
          label="Saat"
          value={
            selectedSlot?.localStart
              ? `${formatLocalSlot(selectedSlot.localStart)} - ${formatLocalSlot(selectedSlot.localEnd)}`
              : "Saat seç"
          }
        />
        <SummaryLine label="Toplam süre" value={formatDurationMinutes(totals.minutes)} />
        <div className="flex justify-between gap-4 pt-1">
          <dt className="font-medium text-foreground">Toplam</dt>
          <dd className="font-semibold tabular-nums text-foreground">
            {formatMoney(totals.price, totals.currencyCode)}
          </dd>
        </div>
      </dl>

      <p className="text-xs leading-5 text-muted-foreground">
        Randevu işletme onayıyla kesinleşir. Online ödeme alınmaz; ödeme işletmede yapılır.
      </p>
    </div>
  );
}

function SummaryLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right text-foreground">{value}</dd>
    </div>
  );
}

function RequestSubmitted({
  branch,
  expiresAtUtc,
  slot,
  status
}: {
  branch?: Branch;
  expiresAtUtc?: string | null;
  slot: SubmittedSlot | null;
  status?: string | null;
}) {
  const timeZoneId = branch?.timeZoneId ?? "Europe/Istanbul";
  const slotLabel = slot?.localStart
    ? `${formatDateLabel(slot.localStart.slice(0, 10))}, ${formatLocalSlot(slot.localStart)} - ${formatLocalSlot(slot.localEnd)}`
    : null;

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-lg border border-[var(--rs-warning-border)] bg-[var(--rs-warning-soft)] p-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-background text-[var(--rs-warning)]">
          <Clock aria-hidden="true" className="size-5" />
        </span>
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Talebin işletmeye iletildi
          </h2>
          {slotLabel || branch?.displayName ? (
            <p className="text-sm text-foreground">
              {slotLabel}
              {slotLabel && branch?.displayName ? " · " : ""}
              {branch?.displayName}
            </p>
          ) : null}
          <StatusBadge status={status === "PendingApproval" || !status ? "PendingApproval" : status} />
        </div>
      </div>

      <ul className="space-y-2 text-sm text-foreground">
        <li className="flex gap-2">
          <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-[var(--rs-warning)]" />
          İşletme talebini henüz onaylamadı; randevun onaylanınca kesinleşir.
        </li>
        <li className="flex gap-2">
          <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-[var(--rs-warning)]" />
          Bu saat senin için ayrılmadı; aynı saate başka talepler de gelebilir ve işletme
          birini seçer.
        </li>
        <li className="flex gap-2">
          <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-[var(--rs-warning)]" />
          {expiresAtUtc
            ? `İşletme en geç ${formatDeadline(expiresAtUtc, timeZoneId)} tarihine kadar yanıt verir (şube saati). Yanıt gelmezse talep kendiliğinden kapanır.`
            : "Yanıt gelmezse talep kendiliğinden kapanır ve randevu oluşmaz."}
        </li>
      </ul>

      <p className="text-sm text-muted-foreground">
        Talebinin durumunu Randevularım sayfasından takip edebilirsin.
      </p>

      <Button asChild className="min-h-11 w-full sm:w-auto">
        <Link href={routes.customer.appointments}>Randevularıma git</Link>
      </Button>
    </div>
  );
}

function createVariantOptions(services: Service[]): VariantOption[] {
  return services.flatMap((service) =>
    (service.variants ?? [])
      .filter((variant): variant is ServiceVariant & { id: string } => Boolean(variant.id))
      .map((variant) => ({
        ...variant,
        serviceName: service.name ?? "Hizmet"
      }))
  );
}

function getTotals(variants: VariantOption[]) {
  return {
    currencyCode: variants.find((variant) => variant.currencyCode)?.currencyCode ?? "TRY",
    minutes: variants.reduce((total, variant) => total + (variant.durationMinutes ?? 0), 0),
    price: variants.reduce((total, variant) => total + (variant.priceAmount ?? 0), 0)
  };
}

function groupSlotsByDayPart(slots: PublicSlot[]) {
  const groups = [
    { label: "Sabah", slots: [] as PublicSlot[] },
    { label: "Öğleden sonra", slots: [] as PublicSlot[] },
    { label: "Akşam", slots: [] as PublicSlot[] }
  ];

  for (const slot of slots) {
    // Hour is read from the branch-local string, never via Date parsing.
    const hour = Number.parseInt(slot.localStart?.slice(11, 13) ?? "", 10);
    const index = Number.isNaN(hour) || hour < 12 ? 0 : hour < 17 ? 1 : 2;
    groups[index]?.slots.push(slot);
  }

  return groups.filter((group) => group.slots.length > 0);
}

function createDateStrip(
  startDate: string,
  length: number,
  workingHours: NonNullable<Branch["workingHours"]>
): StripDay[] {
  const closedDays = new Set(
    workingHours.filter((item) => item.isClosed).map((item) => item.dayOfWeek ?? "")
  );
  const weekdayFormat = new Intl.DateTimeFormat("tr-TR", { timeZone: "UTC", weekday: "short" });
  const monthFormat = new Intl.DateTimeFormat("tr-TR", { month: "short", timeZone: "UTC" });

  return Array.from({ length }, (_, index) => {
    const value = addDays(startDate, index);
    const date = new Date(`${value}T00:00:00Z`);

    return {
      date: value,
      dayNumber: String(date.getUTCDate()),
      isClosed: closedDays.has(weekdayKeys[date.getUTCDay()] ?? ""),
      monthLabel: monthFormat.format(date),
      weekdayLabel: index === 0 ? "Bugün" : weekdayFormat.format(date)
    };
  });
}

// "YYYY-MM-DD" date arithmetic in UTC so no day shift happens.
function addDays(value: string, days: number) {
  const date = new Date(`${value}T00:00:00Z`);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function persistBookingDraft(draft: Omit<BookingDraft, "expiresAt" | "version">) {
  window.sessionStorage.setItem(
    bookingDraftStorageKey,
    JSON.stringify(createBookingDraft(draft))
  );
}

function readBookingDraft(businessSlug: string): BookingDraft | null {
  const draft = parseBookingDraft(
    window.sessionStorage.getItem(bookingDraftStorageKey),
    businessSlug
  );

  if (!draft) {
    clearBookingDraft();
  }

  return draft;
}

function clearBookingDraft() {
  window.sessionStorage.removeItem(bookingDraftStorageKey);
}

function createIdempotencyKey() {
  return createWebIdempotencyKey("public-booking");
}

function getTodayInTimeZone(timeZoneId: string) {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      day: "2-digit",
      month: "2-digit",
      timeZone: timeZoneId,
      year: "numeric"
    }).formatToParts(new Date());
    const year = parts.find((part) => part.type === "year")?.value;
    const month = parts.find((part) => part.type === "month")?.value;
    const day = parts.find((part) => part.type === "day")?.value;

    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fall through to UTC date fallback.
  }

  return new Date().toISOString().slice(0, 10);
}

// TIME ZONE TRAP: localStart is already branch-local ("2026-06-15T14:30:00"). Slice
// "HH:mm"; never parse with new Date() (that would convert to the visitor's zone).
function formatLocalSlot(value?: string) {
  if (!value) {
    return "--:--";
  }

  return value.slice(11, 16);
}

// "2026-06-15" -> "15 Haziran 2026 Pazartesi". Input is a branch-local DATE; UTC in, UTC out.
function formatDateLabel(value: string) {
  if (!value) {
    return "Tarih seç";
  }

  const date = new Date(`${value}T00:00:00Z`);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
    weekday: "long",
    year: "numeric"
  }).format(date);
}

function formatShortDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
    weekday: "short"
  }).format(date);
}

// expiresAtUtc is a real UTC instant, so converting it to the branch zone is correct.
function formatDeadline(expiresAtUtc: string, branchTimeZoneId: string) {
  const date = new Date(expiresAtUtc);

  if (Number.isNaN(date.getTime())) {
    return "kısa süre içinde";
  }

  try {
    return new Intl.DateTimeFormat("tr-TR", {
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      month: "long",
      timeZone: branchTimeZoneId
    }).format(date);
  } catch {
    return "kısa süre içinde";
  }
}

function getSlotErrorCopy(status: number, isBeyondHorizon: boolean) {
  if (status === 400 && isBeyondHorizon) {
    return "Bu tarih için henüz saat açılmadı. En fazla bir yıl sonrası için saat arayabilirsin.";
  }

  if (status === 400) {
    return "Seçimlerden biri eksik veya geçersiz. Hizmeti ve tarihi kontrol et.";
  }

  if (status === 404) {
    return "Bu işletme veya şube için uygun saat bulunamadı.";
  }

  if (status === 429) {
    return "Çok hızlı arama yapıldı. Lütfen kısa süre sonra tekrar dene.";
  }

  return "Uygun saatler şu anda alınamadı. Lütfen tekrar dene.";
}
