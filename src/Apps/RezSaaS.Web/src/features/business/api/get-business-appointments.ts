import { cookies } from "next/headers";
import { createServerApiClient } from "@/shared/api/server-client";
import type { ApiSchema } from "@/shared/api/types";
import type { BusinessTenantContext } from "./get-business-context";

export type BusinessAppointment = ApiSchema<"BusinessAppointmentResponse">;

export type BusinessAppointmentQuery = {
  branchId?: string;
  fromUtc?: string;
  page?: number;
  pageSize?: number;
  status?: string;
  toUtc?: string;
};

export type BusinessAppointmentScheduleState =
  | {
      appointments: BusinessAppointment[];
      kind: "ready";
      page: number;
      pageSize: number;
      tenant: BusinessTenantContext;
      totalCount: number;
    }
  | {
      appointments: [];
      kind: "unavailable";
      reason: string;
    };

/** Backend PageRequest ust siniri. */
export const maxAppointmentPageSize = 100;

/**
 * Tek sayfa randevu getirir. Aralik (fromUtc/toUtc) ve status her zaman ACIK gonderilir;
 * backend'in varsayilan penceresine guvenilmez.
 */
export async function getBusinessAppointments(
  tenant: BusinessTenantContext,
  query: BusinessAppointmentQuery = {}
): Promise<BusinessAppointmentScheduleState> {
  if (!tenant.tenantId) {
    return {
      appointments: [],
      kind: "unavailable",
      reason: "İşletme bilgisi doğrulanamadı."
    };
  }

  const page = query.page ?? 1;
  const pageSize = Math.min(query.pageSize ?? 20, maxAppointmentPageSize);

  try {
    const cookieHeader = (await cookies()).toString();
    const { data, response } = await createServerApiClient(
      cookieHeader,
      tenant.tenantId
    ).GET("/api/business/appointments", {
      params: {
        query: {
          branchId: query.branchId,
          fromUtc: query.fromUtc,
          page,
          pageSize,
          status: query.status,
          toUtc: query.toUtc
        }
      }
    });

    if (!response.ok) {
      return {
        appointments: [],
        kind: "unavailable",
        reason: "Kesinleşmiş randevular şu anda alınamadı."
      };
    }

    return {
      appointments: data?.appointments ?? [],
      kind: "ready",
      page: data?.page ?? page,
      pageSize: data?.pageSize ?? pageSize,
      tenant,
      totalCount: data?.totalCount ?? 0
    };
  } catch {
    return {
      appointments: [],
      kind: "unavailable",
      reason: "Kesinleşmiş randevular şu anda yüklenemedi."
    };
  }
}

/** Guvenlik siniri: tek gunluk takvim icin 10 x 100 kayit fazlasiyla yeterli. */
const maxCalendarPages = 10;

/**
 * Bir araliktaki TUM randevulari sayfa sayfa toplar (pageSize 100, totalCount'a kadar).
 * Takvim gibi "hepsi gorunmeli" yuzeyler icindir; yogun gunde kayit kaybolmaz.
 */
export async function getAllBusinessAppointments(
  tenant: BusinessTenantContext,
  query: Omit<BusinessAppointmentQuery, "page" | "pageSize">
): Promise<BusinessAppointmentScheduleState> {
  const first = await getBusinessAppointments(tenant, {
    ...query,
    page: 1,
    pageSize: maxAppointmentPageSize
  });

  if (first.kind !== "ready") {
    return first;
  }

  const appointments = [...first.appointments];
  let page = 1;

  while (
    appointments.length < first.totalCount &&
    page < maxCalendarPages
  ) {
    page += 1;
    const next = await getBusinessAppointments(tenant, {
      ...query,
      page,
      pageSize: maxAppointmentPageSize
    });

    if (next.kind !== "ready") {
      return next;
    }

    if (next.appointments.length === 0) {
      break;
    }

    appointments.push(...next.appointments);
  }

  return { ...first, appointments, page: 1 };
}
