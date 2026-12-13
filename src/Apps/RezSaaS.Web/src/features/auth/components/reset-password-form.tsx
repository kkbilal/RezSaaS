"use client";

import { useState, type FormEvent } from "react";
import { apiClient } from "@/shared/api/client";
import { Button } from "@/shared/ui/button";
import { FormField, TextInput } from "@/shared/ui/form-field";

type ResetPasswordFormProps = {
  defaultCode?: string;
  defaultEmail?: string;
};

export function ResetPasswordForm({
  defaultCode = "",
  defaultEmail = ""
}: ResetPasswordFormProps) {
  const [email, setEmail] = useState(defaultEmail);
  const [resetCode, setResetCode] = useState(defaultCode);
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setIsSubmitting(true);

    try {
      const { response } = await apiClient.POST("/api/auth/resetPassword", {
        body: {
          email,
          newPassword,
          resetCode
        }
      });

      if (!response.ok) {
        setError("Şifre sıfırlanamadı. Kodun süresini ve parola gereksinimlerini kontrol et.");
        return;
      }

      setMessage("Parola güncellendi. Şimdi giriş yapabilirsin.");
    } catch {
      setError("Parola şu anda güncellenemedi. Lütfen kısa süre sonra tekrar dene.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="space-y-6" onSubmit={handleSubmit}>
      <div className="space-y-5">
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

        <FormField
          hint="Sana e-posta ile iletilen tek kullanımlık kod."
          label="Sıfırlama kodu"
        >
          <TextInput
            autoComplete="one-time-code"
            onChange={(event) => setResetCode(event.target.value)}
            required
            type="text"
            value={resetCode}
          />
        </FormField>

        <FormField hint="En az 12 karakter." label="Yeni parola">
          <TextInput
            autoComplete="new-password"
            minLength={12}
            onChange={(event) => setNewPassword(event.target.value)}
            required
            type="password"
            value={newPassword}
          />
        </FormField>
      </div>

      {/* Renk tek sinyal degil: her callout ikon + metin de tasir (rule 8). */}
      <div aria-live="polite" className="empty:hidden space-y-3">
        {error ? (
          <p
            className="flex items-start gap-2 rounded-xl border border-[rgba(239,68,68,0.24)] bg-[var(--rs-danger-soft)] px-3.5 py-3 text-sm leading-6 text-[var(--rs-danger)]"
            role="alert"
          >
            <span aria-hidden className="mt-px shrink-0 font-semibold">
              !
            </span>
            <span>{error}</span>
          </p>
        ) : null}
        {message ? (
          <p
            className="flex items-start gap-2 rounded-xl border border-[rgba(16,185,129,0.24)] bg-[var(--rs-success-soft)] px-3.5 py-3 text-sm leading-6 text-[var(--rs-success)]"
            role="status"
          >
            <span aria-hidden className="mt-px shrink-0 font-semibold">
              ✓
            </span>
            <span>{message}</span>
          </p>
        ) : null}
      </div>

      <Button className="w-full" disabled={isSubmitting} size="lg" type="submit">
        {isSubmitting ? "Güncelleniyor..." : "Parolayı güncelle"}
      </Button>
    </form>
  );
}
