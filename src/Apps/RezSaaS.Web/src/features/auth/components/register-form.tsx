"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { apiClient } from "@/shared/api/client";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/shared/ui/button";
import { FormField, TextInput } from "@/shared/ui/form-field";

export function RegisterForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setIsSubmitting(true);

    try {
      const { response } = await apiClient.POST("/api/auth/register", {
        body: {
          email,
          password
        }
      });

      if (!response.ok) {
        setError("Kayıt alınamadı. E-posta ve parola gereksinimlerini kontrol et.");
        return;
      }

      setMessage("Kayıt alındı. Gerekirse e-posta doğrulama adımlarını takip edebilirsin.");
    } catch {
      setError("Kayıt şu anda tamamlanamadı. Lütfen kısa süre sonra tekrar dene.");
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

        <FormField hint="En az 12 karakterli güçlü bir parola belirle." label="Parola">
          <TextInput
            autoComplete="new-password"
            minLength={12}
            onChange={(event) => setPassword(event.target.value)}
            required
            type="password"
            value={password}
          />
        </FormField>
      </div>

      {error ? (
        <Alert variant="destructive">
          <CircleAlert aria-hidden />
          <AlertDescription className="text-destructive/90">{error}</AlertDescription>
        </Alert>
      ) : null}

      {message ? (
        <Alert className="text-[var(--rs-success)]">
          <CircleCheck aria-hidden />
          <AlertDescription className="text-foreground">{message}</AlertDescription>
        </Alert>
      ) : null}

      <Button className="w-full" disabled={isSubmitting} type="submit">
        {isSubmitting ? "Kaydediliyor..." : "Hesap oluştur"}
      </Button>
    </form>
  );
}
