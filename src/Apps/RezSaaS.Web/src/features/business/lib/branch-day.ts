import {
  getBranchTimeParts,
  parseBranchDateTimeLocalValue
} from "@/shared/lib/date-time";

const DAY_MS = 24 * 60 * 60 * 1000;
const dayKeyPattern = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad(value: number): string {
  return value.toString().padStart(2, "0");
}

/** "YYYY-MM-DD" -- SUBE saat diliminde takvim gunu. */
export function getBranchDayKey(valueUtc: string, branchTimeZoneId: string): string | null {
  const parts = getBranchTimeParts(valueUtc, branchTimeZoneId);
  return parts ? `${parts.year}-${pad(parts.month)}-${pad(parts.day)}` : null;
}

export function parseDayKey(
  value: string | null | undefined
): { day: number; month: number; year: number } | null {
  const match = dayKeyPattern.exec(value ?? "");

  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));

  return probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
    ? { day, month, year }
    : null;
}

/** Takvim gununu ay/yil sinirindan bagimsiz kaydirir. */
export function shiftDayKey(dayKey: string, days: number): string {
  const parts = parseDayKey(dayKey);

  if (!parts) {
    return dayKey;
  }

  const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12) + days * DAY_MS);
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`;
}

/** Secili SUBE gununun 00:00'i ile ertesi gun 00:00'i arasindaki UTC araligi. */
export function branchDayRangeUtc(
  dayKey: string,
  branchTimeZoneId: string
): { fromUtc: string; toUtc: string } | null {
  const nextKey = shiftDayKey(dayKey, 1);
  const fromUtc = parseBranchDateTimeLocalValue(`${dayKey}T00:00`, branchTimeZoneId);
  const toUtc = parseBranchDateTimeLocalValue(`${nextKey}T00:00`, branchTimeZoneId);

  return fromUtc && toUtc ? { fromUtc, toUtc } : null;
}
