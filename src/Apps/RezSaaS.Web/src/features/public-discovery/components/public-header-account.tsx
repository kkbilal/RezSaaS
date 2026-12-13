"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { LogoutButton } from "@/features/session/components/logout-button";
import { resolveRoleTarget, routeForRole, type RoleTarget } from "@/features/session/lib/role-target";
import { apiClient } from "@/shared/api/client";
import { routes } from "@/shared/config/routes";

type AccountState =
  | { kind: "loading" }
  | { kind: "anonymous" }
  | { kind: "authenticated"; target: RoleTarget };

const accountLinkLabels: Record<RoleTarget, string> = {
  business: "Panel",
  customer: "Randevularım",
  platform: "Platform"
};

// The session is read in the BROWSER (cookie, no-store) so the personalized header is never
// part of a cached/SSR'd public page shared across users. Role links are navigation only;
// backend authz still decides what each page may load.
export function PublicHeaderAccount() {
  const [state, setState] = useState<AccountState>({ kind: "loading" });

  useEffect(() => {
    let active = true;

    apiClient
      .GET("/api/session/bootstrap", { cache: "no-store" })
      .then(({ data, response }) => {
        if (!active) {
          return;
        }

        if (!response.ok || !data?.account) {
          setState({ kind: "anonymous" });
          return;
        }

        setState({ kind: "authenticated", target: resolveRoleTarget(data) });
      })
      .catch(() => {
        if (active) {
          setState({ kind: "anonymous" });
        }
      });

    return () => {
      active = false;
    };
  }, []);

  if (state.kind === "loading") {
    return <span aria-hidden="true" className="inline-block h-11 w-24" />;
  }

  if (state.kind === "anonymous") {
    return (
      <Button asChild className="min-h-11 px-3 sm:px-4" variant="default">
        <Link href={routes.auth.login}>Giriş yap</Link>
      </Button>
    );
  }

  return (
    <>
      <Button asChild className="min-h-11 px-3 sm:px-4" variant="default">
        <Link href={routeForRole(state.target)}>{accountLinkLabels[state.target]}</Link>
      </Button>
      <LogoutButton className="min-h-11 px-3" />
    </>
  );
}
