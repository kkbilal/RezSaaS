"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { logout } from "@/features/session/api/logout";
import { routes } from "@/shared/config/routes";

// Cookie var ama backend oturumu tanımıyor (401): geçersiz cookie temizlenir, sonra girişe gidilir.
// Böylece middleware/guard'lar arasında yönlendirme döngüsü oluşmaz.
export function SessionResetRedirect({ returnTo }: { returnTo?: string }) {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;

    async function reset() {
      await logout();
      if (cancelled) {
        return;
      }
      router.replace(
        returnTo
          ? `${routes.auth.login}?returnTo=${encodeURIComponent(returnTo)}`
          : routes.auth.login
      );
      router.refresh();
    }

    void reset();

    return () => {
      cancelled = true;
    };
  }, [returnTo, router]);

  return (
    <main className="studio-grid grid min-h-screen place-items-center px-4 py-10">
      <p aria-live="polite" className="text-sm text-[var(--rs-muted)]" role="status">
        Oturumun sona ermiş. Giriş ekranına yönlendiriliyorsun...
      </p>
    </main>
  );
}
