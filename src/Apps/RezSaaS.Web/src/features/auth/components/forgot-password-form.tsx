"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { FormNotice } from "@/features/auth/components/form-notice";
import { RATE_LIMIT_COPY } from "@/features/auth/lib/auth-errors";
import { apiClient } from "@/shared/api/client";
import { routes } from "@/shared/config/routes";
import { Button } from "@/shared/ui/button";
import { FormField, TextInput } from "@/shared/ui/form-field";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    const trimmedEmail = email.trim();

    try {
      const { response } = await apiClient.POST("/api/auth/forgotPassword", {
        body: {
          email: trimmedEmail
        }
      });

      if (response.status === 429) {
        setError(RATE_LIMIT_COPY);
        return;
      }

      if (!response.ok) {
        setError("İstek alınamadı. E-posta adresini kontrol edip tekrar dene.");
        return;
      }

      setSentTo(trimmedEmail);
    } catch {
      setError("İstek şu anda gönderilemedi. Bağlantını kontrol edip biraz sonra tekrar dene.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (sentTo) {
    const resetHref = `${routes.auth.resetPassword}?email=${encodeURIComponent(sentTo)}`;

    return (
      <div className="space-y-5">
        <FormNotice title="E-postanı kontrol et" tone="success">
          <span className="font-medium">{sentTo}</span> adresiyle bir hesap varsa birkaç dakika
          içinde şifre sıfırlama e-postası gelir. E-postadaki bağlantıya tıkla ya da içindeki
          kodu sıfırlama ekranına gir. Gelmezse gereksiz klasörünü kontrol et.
        </FormNotice>
        <Button asChild className="min-h-11 w-full">
          <Link href={resetHref}>Kodu aldım, şifremi sıfırla</Link>
        </Button>
        <button
          className="w-full text-center text-sm font-medium text-[var(--rs-ink)] underline underline-offset-4"
          onClick={() => setSentTo(null)}
          type="button"
        >
          Farklı bir e-posta dene
        </button>
      </div>
    );
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      <FormField
        hint="Güvenliğin için bu adrese kayıtlı bir hesap olup olmadığını göstermeyiz."
        label="E-posta"
      >
        <TextInput
          autoComplete="email"
          inputMode="email"
          onChange={(event) => setEmail(event.target.value)}
          required
          type="email"
          value={email}
        />
      </FormField>

      <div aria-live="polite" className="space-y-3 empty:hidden">
        {error ? <FormNotice tone="error">{error}</FormNotice> : null}
      </div>

      <Button className="min-h-11 w-full" disabled={isSubmitting} type="submit">
        {isSubmitting ? "Gönderiliyor..." : "Sıfırlama bağlantısı gönder"}
      </Button>
    </form>
  );
}
