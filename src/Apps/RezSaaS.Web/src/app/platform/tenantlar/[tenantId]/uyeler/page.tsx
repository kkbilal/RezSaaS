import { redirect } from "next/navigation";
import { routes } from "@/shared/config/routes";

export const dynamic = "force-dynamic";

type TenantMembershipRouteProps = {
  params: Promise<{ tenantId: string }>;
};

const guidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Memberships are managed in the tenant detail panel on /platform/tenantlar
// (list via tenant detail, add/suspend/revoke dialogs). This legacy deep link
// forwards there; the target route performs the platform session/step-up guard.
export default async function PlatformTenantMembershipRoute({
  params
}: TenantMembershipRouteProps) {
  const { tenantId } = await params;

  if (!guidPattern.test(tenantId)) {
    redirect(routes.platform.tenants);
  }

  redirect(`${routes.platform.tenants}?tenantId=${encodeURIComponent(tenantId)}`);
}
