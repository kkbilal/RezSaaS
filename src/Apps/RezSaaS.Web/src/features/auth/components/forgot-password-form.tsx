"use client";

import { useState, type FormEvent } from "react";
import { apiClient } from "@/shared/api/client";
import { Button } from "@/shared/ui/button";
import { FormField, TextInput } from "@/shared/ui/form-field";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setIsSubmitting(true);

    try {
      const { response } = await apiClient.POST("/api/auth/forgotPassword", {
        body: {
          email
        }
      });

      if (!response.ok) {
        setError("Şifre sıfırlama isteği alınamadı. E-posta formatını kontrol et.");
        return;
      }

      setMessage("Eğer hesap uygunsa şifre sıfırlama yönergesi gönderildi.");
    } catch {
      setError("Şifre sıfırlama şu anda başlatılamadı. Lütfen kısa süre sonra tekrar dene.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      <FormField hint="Bu ekran hesap varlığını açık etmez." label="E-posta">
        <TextInput
          autoComplete="email"
          inputMode="email"
          onChange={(event) => setEmail(event.target.value)}
          required
          type="email"
          value={email}
        />
      </FormField>

      {error ? (
        <p
          className="flex items-start gap-2.5 rounded-xl border border-[var(--rs-danger)]/25 bg-[var(--rs-danger)]/5 px-3.5 py-3 text-sm leading-6 text-[var(--rs-danger)]"
          role="alert"
        >
          <svg
            aria-hidden
            className="mt-0.5 size-4 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            viewBox="0 0 24 24"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v5" strokeLinecap="round" />
            <path d="M12 16h.01" strokeLinecap="round" />
          </svg>
          <span>{error}</span>
        </p>
      ) : null}

      {message ? (
        <p
          aria-live="polite"
          className="flex items-start gap-2.5 rounded-xl border border-[var(--rs-success)]/25 bg-[var(--rs-success)]/5 px-3.5 py-3 text-sm leading-6 text-[var(--rs-success)]"
          role="status"
        >
          <svg
            aria-hidden
            className="mt-0.5 size-4 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            viewBox="0 0 24 24"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="m8.5 12 2.5 2.5 4.5-5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>{message}</span>
        </p>
      ) : null}

      <Button className="min-h-11 w-full" disabled={isSubmitting} type="submit">
        {isSubmitting ? "Gönderiliyor..." : "Sıfırlama iste"}
      </Button>
    </form>
  );
}
