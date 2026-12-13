"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { FormNotice } from "@/features/auth/components/form-notice";
import { ResendConfirmationForm } from "@/features/auth/components/resend-confirmation-form";
import { RATE_LIMIT_COPY } from "@/features/auth/lib/auth-errors";
import { apiClient } from "@/shared/api/client";
import { routes } from "@/shared/config/routes";
import { Button } from "@/shared/ui/button";

type EmailConfirmationProps = {
  changedEmail?: string;
  code?: string;
  userId?: string;
};

type ConfirmState =
  | { kind: "pending" }
  | { kind: "confirmed" }
  | { kind: "failed"; message: string };

export function EmailConfirmation({ changedEmail, code, userId }: EmailConfirmationProps) {
  const hasLink = Boolean(userId && code);
  const [state, setState] = useState<ConfirmState>(
    hasLink
      ? { kind: "pending" }
      : {
          kind: "failed",
          message:
            "Doğrulama bağlantısı eksik görünüyor. E-postadaki bağlantının tamamını açtığından emin ol ya da yeni bağlantı iste."
        }
  );
  // Strict Mode'da efekt iki kez çalışır; tek kullanımlık kodu bir kez gönder.
  const startedRef = useRef(false);

  useEffect(() => {
    if (!userId || !code || startedRef.current) {
      return;
    }
    startedRef.current = true;

    async function confirm(id: string, token: string) {
      try {
        const { response } = await apiClient.GET("/api/auth/confirmEmail", {
          params: {
            query: changedEmail
              ? { changedEmail, code: token, userId: id }
              : { code: token, userId: id }
          },
          parseAs: "text"
        });

        if (response.ok) {
          setState({ kind: "confirmed" });
          return;
        }

        setState({
          kind: "failed",
          message:
            response.status === 429
              ? RATE_LIMIT_COPY
              : "Bu doğrulama bağlantısı geçersiz ya da süresi dolmuş. Aşağıdan yeni bağlantı isteyebilirsin."
        });
      } catch {
        setState({
          kind: "failed",
          message:
            "E-posta adresin şu anda doğrulanamadı. Bağlantını kontrol edip sayfayı yenile."
        });
      }
    }

    void confirm(userId, code);
  }, [changedEmail, code, userId]);

  if (state.kind === "pending") {
    return (
      <p aria-live="polite" className="text-sm text-[var(--rs-muted)]" role="status">
        E-posta adresin doğrulanıyor...
      </p>
    );
  }

  if (state.kind === "confirmed") {
    return (
      <div className="space-y-5">
        <FormNotice title="E-posta adresin doğrulandı" tone="success">
          {changedEmail
            ? "Yeni e-posta adresin hesabına kaydedildi. Bundan sonra bu adresle giriş yapabilirsin."
            : "Hesabın kullanıma hazır. Şimdi giriş yapıp randevu talebi oluşturabilirsin."}
        </FormNotice>
        <Button asChild className="w-full" size="lg">
          <Link href={routes.auth.login}>Giriş yap</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <FormNotice title="E-posta adresin doğrulanamadı" tone="error">
        {state.message}
      </FormNotice>
      <ResendConfirmationForm />
    </div>
  );
}
