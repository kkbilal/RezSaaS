"use client";

import { useState, type FormEvent } from "react";
import { FormNotice } from "@/features/auth/components/form-notice";
import { RATE_LIMIT_COPY } from "@/features/auth/lib/auth-errors";
import { apiClient } from "@/shared/api/client";
import { Button } from "@/shared/ui/button";
import { FormField, TextInput } from "@/shared/ui/form-field";

type ResendConfirmationFormProps = {
  defaultEmail?: string;
  submitLabel?: string;
};

// POST /api/auth/resendConfirmationEmail hesap varlığını açık etmez (her zaman 200).
export function ResendConfirmationForm({
  defaultEmail = "",
  submitLabel = "Doğrulama bağlantısını yeniden gönder"
}: ResendConfirmationFormProps) {
  const [email, setEmail] = useState(defaultEmail);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSent(false);
    setIsSubmitting(true);

    try {
      const { response } = await apiClient.POST("/api/auth/resendConfirmationEmail", {
        body: { email: email.trim() }
      });

      if (response.status === 429) {
        setError(RATE_LIMIT_COPY);
        return;
      }

      if (!response.ok) {
        setError("Bağlantı gönderilemedi. E-posta adresini kontrol edip tekrar dene.");
        return;
      }

      setSent(true);
    } catch {
      setError("Bağlantı şu anda gönderilemedi. Bağlantını kontrol edip biraz sonra tekrar dene.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <FormField label="E-posta">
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
        {sent ? (
          <FormNotice title="Bağlantı yolda" tone="success">
            Bu adresle doğrulanmamış bir hesap varsa yeni doğrulama bağlantısı birkaç dakika
            içinde gelir. Gelen kutunu ve gereksiz klasörünü kontrol et.
          </FormNotice>
        ) : null}
      </div>

      <Button className="min-h-11 w-full" disabled={isSubmitting} type="submit" variant="secondary">
        {isSubmitting ? "Gönderiliyor..." : submitLabel}
      </Button>
    </form>
  );
}
