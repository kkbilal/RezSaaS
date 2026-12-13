import { redirect } from "next/navigation";
import { routes } from "@/shared/config/routes";

export const dynamic = "force-dynamic";

// Tenant provisioning lives in the dialog on /platform/tenantlar. This route
// opens it directly; the target route performs the platform session/step-up guard.
export default function PlatformNewTenantRoute() {
  redirect(`${routes.platform.tenants}?olustur=1`);
}
