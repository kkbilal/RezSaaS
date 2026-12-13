import { cookies } from "next/headers";
import { createServerApiClient } from "@/shared/api/server-client";
import type { ApiSchema } from "@/shared/api/types";
import type {
  BusinessContextState,
  BusinessTenantContext
} from "./get-business-context";

export type BusinessAppointmentRequest =
  ApiSchema<"BusinessAppointmentRequestResponse">;

export type BusinessAppointmentInboxState =
  | {
      kind: "ready";
      requests: BusinessAppointmentRequest[];
      tenant: BusinessTenantContext;
    }
  | {
      kind: "unavailable";
      reason: string;
      requests: [];
    };

export function getPrimaryBusinessTenant(
  context: BusinessContextState
): BusinessTenantContext | null {
  return context.kind === "ready" ? context.tenants[0] ?? null : null;
}

export async function getBusinessAppointmentInbox(
  tenant: BusinessTenantContext,
  // Talep kutusu client tarafinda filtreleyip (sekmeler/arama) iyimser guncelleme yapan bir
  // CALISMA KUMESI'dir -- basit paginated liste degil. Bu yuzden buyuk bir sayfa (50) cekilir
  // ve UI istemcide filtreler. Backend artik offset-paged (page/pageSize) -> ileride gercek
  // sayfa gezinme gerekirse totalCount/page/pageSize kullanilabilir.
  pageSize: number = 50
): Promise<BusinessAppointmentInboxState> {
  if (!tenant.tenantId) {
    return {
      kind: "unavailable",
      reason: "İşletme bilgisi doğrulanamadı.",
      requests: []
    };
  }

  try {
    const cookieHeader = (await cookies()).toString();
    const { data, response } = await createServerApiClient(
      cookieHeader,
      tenant.tenantId
    ).GET("/api/business/appointment-requests", {
      params: {
        query: {
          pageSize
        }
      }
    });

    if (!response.ok) {
      return {
        kind: "unavailable",
        reason: "Rezervasyon talepleri şu anda alınamadı.",
        requests: []
      };
    }

    return {
      kind: "ready",
      requests: data?.requests ?? [],
      tenant
    };
  } catch {
    return {
      kind: "unavailable",
      reason: "Rezervasyon talepleri şu anda yüklenemedi.",
      requests: []
    };
  }
}
