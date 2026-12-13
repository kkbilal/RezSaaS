"use client";

import { useRouter } from "next/navigation";
import { useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { logout } from "@/features/session/api/logout";
import { routes } from "@/shared/config/routes";

type LogoutButtonProps = {
  className?: string;
  label?: string;
  variant?: ComponentProps<typeof Button>["variant"];
};

export function LogoutButton({
  className,
  label = "Çıkış yap",
  variant = "ghost"
}: LogoutButtonProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function handleClick() {
    setPending(true);
    await logout();
    router.replace(routes.auth.login);
    router.refresh();
  }

  return (
    <Button
      className={className}
      disabled={pending}
      onClick={handleClick}
      type="button"
      variant={variant}
    >
      {pending ? "Çıkış yapılıyor..." : label}
    </Button>
  );
}
