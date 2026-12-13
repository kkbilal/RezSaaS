"use client";

import { useEffect, useState } from "react";
import type { PublicBusinessProfile } from "@/features/public-discovery/api/public-businesses";
import { getBranchTimeParts } from "@/shared/lib/date-time";
import { cn } from "@/shared/lib/cn";

type WorkingHours = NonNullable<
  NonNullable<PublicBusinessProfile["branches"]>[number]["workingHours"]
>;

const weekdayKeys = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday"
];

type OpenStatus = { isOpen: boolean; label: string } | null;

// "Şu an açık/kapalı" is computed in the BRANCH time zone from the published working hours,
// on the client (after mount) so a cached page never shows a stale status.
export function BranchOpenStatus({
  timeZoneId,
  workingHours
}: {
  timeZoneId?: string | null;
  workingHours: WorkingHours;
}) {
  const [status, setStatus] = useState<OpenStatus>(null);

  useEffect(() => {
    const update = () => setStatus(computeOpenStatus(workingHours, timeZoneId));
    const initial = window.setTimeout(update, 0);
    const timer = window.setInterval(update, 60_000);

    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [timeZoneId, workingHours]);

  if (!status) {
    return null;
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-sm font-medium",
        status.isOpen ? "text-[var(--rs-success)]" : "text-muted-foreground"
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-2 rounded-full",
          status.isOpen ? "bg-[var(--rs-success)]" : "bg-muted-foreground/60"
        )}
      />
      {status.label}
    </span>
  );
}

function computeOpenStatus(
  workingHours: WorkingHours,
  timeZoneId?: string | null
): OpenStatus {
  if (workingHours.length === 0) {
    return null;
  }

  const parts = getBranchTimeParts(new Date().toISOString(), timeZoneId ?? "Europe/Istanbul");

  if (!parts) {
    return null;
  }

  const today = workingHours.find((item) => item.dayOfWeek === weekdayKeys[parts.weekday]);

  if (!today) {
    return null;
  }

  const nowMinutes = parts.hour * 60 + parts.minute;
  const opens = toMinutes(today.opensAt);
  const closes = toMinutes(today.closesAt);

  if (!today.isClosed && opens !== null && closes !== null) {
    if (nowMinutes >= opens && nowMinutes < closes) {
      return { isOpen: true, label: `Şu an açık · Kapanış ${today.closesAt?.slice(0, 5)}` };
    }

    if (nowMinutes < opens) {
      return { isOpen: false, label: `Şu an kapalı · Açılış ${today.opensAt?.slice(0, 5)}` };
    }
  }

  return { isOpen: false, label: "Şu an kapalı" };
}

function toMinutes(value?: string) {
  if (!value) {
    return null;
  }

  const hours = Number.parseInt(value.slice(0, 2), 10);
  const minutes = Number.parseInt(value.slice(3, 5), 10);

  return Number.isNaN(hours) || Number.isNaN(minutes) ? null : hours * 60 + minutes;
}
