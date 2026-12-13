import { cookies } from "next/headers";
import { createServerApiClient } from "@/shared/api/server-client";
import type { BusinessTenantContext } from "./get-business-context";
import "server-only";

/**
 * "Yayina hazir mi?" kontrol listesi. Her madde mevcut bir GET ucundan HESAPLANIR;
 * uydurma yuzde veya skor yoktur. Bir uc okunamazsa madde "bilinmiyor" kalir,
 * tamamlanmis gibi gosterilmez.
 */
export type ReadinessItemKey =
  | "branch"
  | "workingHours"
  | "resource"
  | "staff"
  | "service";

export type ReadinessItem = {
  key: ReadinessItemKey;
  /** null: veri okunamadi. */
  done: boolean | null;
};

export type BusinessReadinessState =
  | { items: ReadinessItem[]; kind: "ready" }
  | { kind: "unavailable" };

export async function getBusinessReadiness(
  tenant: BusinessTenantContext
): Promise<BusinessReadinessState> {
  if (!tenant.tenantId) {
    return { kind: "unavailable" };
  }

  try {
    const cookieHeader = (await cookies()).toString();
    const client = createServerApiClient(cookieHeader, tenant.tenantId);

    const [branchesResult, servicesResult] = await Promise.all([
      client.GET("/api/business/branches"),
      client.GET("/api/business/services", { params: { query: { pageSize: 100 } } })
    ]);

    if (!branchesResult.response.ok) {
      return { kind: "unavailable" };
    }

    const branches = (branchesResult.data ?? []).filter(
      (branch): branch is typeof branch & { id: string } =>
        Boolean(branch.id && branch.timeZoneId)
    );

    const perBranch = await Promise.all(
      branches.map(async (branch) => {
        const path = { params: { path: { branchId: branch.id } } };
        const [hours, staff, resources] = await Promise.all([
          client.GET("/api/business/branches/{branchId}/working-hours", path),
          client.GET("/api/business/branches/{branchId}/staff", path),
          client.GET("/api/business/branches/{branchId}/resources", path)
        ]);

        return {
          hours: hours.response.ok
            ? (hours.data ?? []).some((row) => !row.isClosed)
            : null,
          resource: resources.response.ok
            ? (resources.data ?? []).some((row) => row.status === "Active")
            : null,
          staff: staff.response.ok
            ? (staff.data ?? []).some((row) => row.status === "Active")
            : null
        };
      })
    );

    let service: boolean | null = null;

    if (servicesResult.response.ok) {
      const activeServices = (servicesResult.data?.services ?? []).filter(
        (row) => row.id && row.status === "Active"
      );
      const variantChecks = await Promise.all(
        activeServices.map(async (row) => {
          const { data, response } = await client.GET(
            "/api/business/services/{serviceId}/variants",
            { params: { path: { serviceId: row.id ?? "" } } }
          );
          return response.ok ? (data ?? []).length > 0 : null;
        })
      );
      service = variantChecks.some((value) => value === true)
        ? true
        : variantChecks.some((value) => value === null)
          ? null
          : false;
    }

    return {
      items: [
        { done: branches.length > 0, key: "branch" },
        { done: aggregate(perBranch.map((row) => row.hours)), key: "workingHours" },
        { done: aggregate(perBranch.map((row) => row.resource)), key: "resource" },
        { done: aggregate(perBranch.map((row) => row.staff)), key: "staff" },
        { done: service, key: "service" }
      ],
      kind: "ready"
    };
  } catch {
    return { kind: "unavailable" };
  }
}

function aggregate(values: Array<boolean | null>): boolean | null {
  if (values.some((value) => value === true)) {
    return true;
  }

  return values.some((value) => value === null) ? null : false;
}
