import { routes } from "@/shared/config/routes";

// FAIL-CLOSED ROL DAGITIMI -- TEK KAYNAK (bkz. docs/29).
// Hem /gelis dispatcher'i hem rol-aware guard'lar (guards.ts) bunu kullanir -> mantik
// tek yerde, iki kopya arasinda drift olmaz.
//
// - "Staff" YOK: BusinessContextComposer bu role bos capability veriyor + booking authz
//   uc metodu da Staff'i reddediyor -> panele girse her /api/business/* cagrisi 403.
// - "PlatformSupport" YOK: policy tanimli ama hicbir endpoint'e bagli degil -> /platform'da
//   kisir donguye girer.
// V2'de bu roller backend'de gercek yetki kazanirsa buraya eklenir.
export const BUSINESS_ROLES = ["BusinessOwner", "BranchManager"] as const;
export const PLATFORM_ROLES = ["PlatformAdmin"] as const;

export type RoleTarget = "platform" | "business" | "customer";

export type RoleBearingSession = {
  platformRoles?: string[] | null;
  tenantMemberships?: { role?: string | null }[] | null;
};

export function resolveRoleTarget(session: RoleBearingSession): RoleTarget {
  const isPlatform =
    session.platformRoles?.some((role) =>
      (PLATFORM_ROLES as readonly string[]).includes(role)
    ) ?? false;
  if (isPlatform) return "platform";

  const isBusiness =
    session.tenantMemberships?.some(
      (membership) =>
        membership.role != null &&
        (BUSINESS_ROLES as readonly string[]).includes(membership.role)
    ) ?? false;
  if (isBusiness) return "business";

  return "customer";
}

export function routeForRole(target: RoleTarget): string {
  switch (target) {
    case "platform":
      // Platform admin'in MVP isi tenant provisioning (abuse suruyeni MVP disi, docs/29).
      return routes.platform.tenants;
    case "business":
      return routes.business.panel;
    case "customer":
      return routes.customer.appointments;
  }
}
