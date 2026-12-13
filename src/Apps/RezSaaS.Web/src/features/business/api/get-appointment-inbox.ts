import { cookies } from "next/headers";
import { createServerApiClient } from "@/shared/api/server-client";
import type { ApiSchema } from "@/shared/api/types";
import type {
  BusinessContextState,
  BusinessTenantContext
} from "./get-business-context";

export type BusinessAppointmentRequest =
  ApiSchema<"BusinessAppointmentRequestResponse">;

/** Talep kutusunda sunucuya acik status filtresiyle sorulan sekmeler. */
export const inboxHistoryStatuses = [
  "Approved",
  "Declined",
  "Expired",
  "Superseded",
  "CancelledByCustomer"
] as const;

export type InboxHistoryStatus = (typeof inboxHistoryStatuses)[number];
export type InboxView = "PendingApproval" | InboxHistoryStatus;

export type BusinessAppointmentRequestPage = {
  /** Backend'in bildirdigi sonraki sayfa varligi; totalCount ile birlikte kullanilir. */
  hasMore: boolean;
  page: number;
  pageSize: number;
  requests: BusinessAppointmentRequest[];
  totalCount: number;
};

export type BusinessAppointmentInboxState =
  | {
      kind: "ready";
      /** Onay kuyrugu: her zaman status=PendingApproval ile sorulur. */
      pending: BusinessAppointmentRequestPage;
      /** Gecmis sekmesi secildiyse o status'un sayfasi; aksi halde null. */
      history: BusinessAppointmentRequestPage | null;
      tenant: BusinessTenantContext;
      view: InboxView;
    }
  | {
      kind: "unavailable";
      reason: string;
      view: InboxView;
    };

/** Backend PageRequest ust siniri. */
export const maxInboxPageSize = 100;
const historyPageSize = 20;

export function parseInboxView(value: string | undefined): InboxView {
  return (inboxHistoryStatuses as readonly string[]).includes(value ?? "")
    ? (value as InboxHistoryStatus)
    : "PendingApproval";
}

export function parsePageNumber(value: string | undefined): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

export function getPrimaryBusinessTenant(
  context: BusinessContextState
): BusinessTenantContext | null {
  return context.kind === "ready" ? context.tenants[0] ?? null : null;
}

async function fetchRequestPage(
  tenantId: string,
  status: string,
  page: number,
  pageSize: number
): Promise<BusinessAppointmentRequestPage | null> {
  const cookieHeader = (await cookies()).toString();
  const { data, response } = await createServerApiClient(
    cookieHeader,
    tenantId
  ).GET("/api/business/appointment-requests", {
    params: { query: { page, pageSize, status } }
  });

  if (!response.ok) {
    return null;
  }

  return {
    hasMore: data?.hasMore ?? false,
    page: data?.page ?? page,
    pageSize: data?.pageSize ?? pageSize,
    requests: data?.requests ?? [],
    totalCount: data?.totalCount ?? 0
  };
}

/**
 * Onay bekleyen talepleri (PendingApproval) toplamini dondurur. Panel rozeti ve dashboard
 * sayaci bu totalCount'u kullanir; istemcide filtrelenmis bir calisma kumesine guvenilmez.
 */
export async function getPendingRequestCount(
  tenant: BusinessTenantContext
): Promise<number | null> {
  if (!tenant.tenantId) {
    return null;
  }

  try {
    const page = await fetchRequestPage(tenant.tenantId, "PendingApproval", 1, 1);
    return page?.totalCount ?? null;
  } catch {
    return null;
  }
}

export async function getBusinessAppointmentInbox(
  tenant: BusinessTenantContext,
  options: { page?: number; view?: InboxView } = {}
): Promise<BusinessAppointmentInboxState> {
  const view = options.view ?? "PendingApproval";
  const page = options.page ?? 1;

  if (!tenant.tenantId) {
    return {
      kind: "unavailable",
      reason: "İşletme bilgisi doğrulanamadı.",
      view
    };
  }

  try {
    const [pending, history] = await Promise.all([
      fetchRequestPage(
        tenant.tenantId,
        "PendingApproval",
        view === "PendingApproval" ? page : 1,
        maxInboxPageSize
      ),
      view === "PendingApproval"
        ? Promise.resolve(null)
        : fetchRequestPage(tenant.tenantId, view, page, historyPageSize)
    ]);

    if (!pending || (view !== "PendingApproval" && !history)) {
      return {
        kind: "unavailable",
        reason: "Rezervasyon talepleri şu anda alınamadı.",
        view
      };
    }

    return {
      history,
      kind: "ready",
      pending: {
        ...pending,
        // Triage sirasi: suresi en once dolacak talep en ustte.
        requests: [...pending.requests].sort(compareByExpiry)
      },
      tenant,
      view
    };
  } catch {
    return {
      kind: "unavailable",
      reason: "Rezervasyon talepleri şu anda yüklenemedi.",
      view
    };
  }
}

function compareByExpiry(
  left: BusinessAppointmentRequest,
  right: BusinessAppointmentRequest
) {
  const leftTime = left.expiresAtUtc ? Date.parse(left.expiresAtUtc) : Infinity;
  const rightTime = right.expiresAtUtc ? Date.parse(right.expiresAtUtc) : Infinity;
  return leftTime - rightTime;
}
