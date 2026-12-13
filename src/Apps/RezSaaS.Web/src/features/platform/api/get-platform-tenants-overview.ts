import { cookies } from "next/headers";
import { createServerApiClient } from "@/shared/api/server-client";
import type { ApiSchema } from "@/shared/api/types";

export type PlatformTenantListItem = ApiSchema<"AdminTenantListItemResponse">;
export type PlatformTenantDetail = ApiSchema<"AdminTenantDetailResponse">;
export type PlatformTenantMembership =
  ApiSchema<"AdminTenantMembershipResponse">;

export type PlatformTenantFilters = {
  search?: string;
  status?: string;
  tenantId?: string;
  page?: number;
};

const TENANTS_PAGE_SIZE = 20;

export type PlatformTenantsOverview = {
  filters: PlatformTenantFilters;
  selectedTenant: PlatformTenantDetail | null;
  tenants: PlatformTenantListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
};

export type PlatformTenantsOverviewState =
  | {
      kind: "ready";
      overview: PlatformTenantsOverview;
    }
  | {
      kind: "forbidden";
      reason: string;
    }
  | {
      kind: "unavailable";
      reason: string;
    };

export async function getPlatformTenantsOverview(
  filters: PlatformTenantFilters
): Promise<PlatformTenantsOverviewState> {
  try {
    const normalizedFilters = normalizeFilters(filters);
    const cookieHeader = (await cookies()).toString();
    const client = createServerApiClient(cookieHeader);
    const tenantListResult = await client.GET("/api/admin/tenants", {
      params: {
        query: {
          search: normalizedFilters.search,
          status: normalizedFilters.status,
          page: normalizedFilters.page ?? 1,
          pageSize: TENANTS_PAGE_SIZE
        }
      }
    });

    if (tenantListResult.response.status === 401) {
      return {
        kind: "forbidden",
        reason: "Platform oturumu doğrulanamadı."
      };
    }

    if (tenantListResult.response.status === 403) {
      return {
        kind: "forbidden",
        reason:
          "Bu ekran için platform yöneticisi yetkisi ve ek güvenlik doğrulaması gerekir."
      };
    }

    if (tenantListResult.response.status === 429) {
      return {
        kind: "unavailable",
        reason:
          "Çok sık deneme yaptın, biraz bekleyip tekrar dene."
      };
    }

    if (!tenantListResult.response.ok) {
      return {
        kind: "unavailable",
        reason: "İşletme listesi şu anda alınamadı."
      };
    }

    const tenants = tenantListResult.data?.tenants ?? [];
    const totalCount = tenantListResult.data?.totalCount ?? tenants.length;
    const page = tenantListResult.data?.page ?? 1;
    const pageSize = tenantListResult.data?.pageSize ?? TENANTS_PAGE_SIZE;
    const selectedTenantId = normalizedFilters.tenantId;
    let selectedTenant: PlatformTenantDetail | null = null;

    if (selectedTenantId) {
      const detailResult = await client.GET("/api/admin/tenants/{tenantId}", {
        params: {
          path: {
            tenantId: selectedTenantId
          }
        }
      });

      if (
        detailResult.response.status === 401 ||
        detailResult.response.status === 403
      ) {
        return {
          kind: "forbidden",
          reason:
            "Seçili işletmenin detayı için platform yetkin veya ek güvenlik doğrulaman doğrulanamadı."
        };
      }

      if (detailResult.response.status === 429) {
        return {
          kind: "unavailable",
          reason:
            "Çok sık deneme yaptın, biraz bekleyip tekrar dene."
        };
      }

      if (detailResult.response.status === 404) {
        selectedTenant = null;
      } else if (!detailResult.response.ok) {
        return {
          kind: "unavailable",
          reason: "Seçili işletmenin detayı şu anda alınamadı."
        };
      }

      selectedTenant = detailResult.data ?? null;
    }

    return {
      kind: "ready",
      overview: {
        filters: normalizedFilters,
        selectedTenant,
        tenants,
        totalCount,
        page,
        pageSize
      }
    };
  } catch {
    return {
      kind: "unavailable",
      reason: "İşletme verisi şu anda yüklenemedi."
    };
  }
}

const allowedTenantStatuses = new Set(["Active", "Suspended", "Closed"]);
const guidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizeFilters(filters: PlatformTenantFilters): PlatformTenantFilters {
  const status = normalizeFilter(filters.status);
  const page =
    typeof filters.page === "number" && Number.isFinite(filters.page) && filters.page > 1
      ? Math.floor(filters.page)
      : undefined;

  return {
    search: normalizeFilter(filters.search),
    status: status && allowedTenantStatuses.has(status) ? status : undefined,
    tenantId: normalizeGuidFilter(filters.tenantId),
    page
  };
}

function normalizeFilter(value?: string) {
  const normalized = value?.trim();

  return normalized && normalized.length > 0 ? normalized : undefined;
}

function normalizeGuidFilter(value?: string) {
  const normalized = normalizeFilter(value);

  return normalized && guidPattern.test(normalized) ? normalized : undefined;
}
