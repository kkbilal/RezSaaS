"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { FormNotice } from "@/features/auth/components/form-notice";
import { PasswordRules } from "@/features/auth/components/password-rules";
import { ResendConfirmationForm } from "@/features/auth/components/resend-confirmation-form";
import {
  getIdentityErrorMessages,
  getUnmetPasswordRules
} from "@/features/auth/lib/auth-errors";
import { apiClient } from "@/shared/api/client";
import { routes } from "@/shared/config/routes";
import { Button } from "@/shared/ui/button";
import { FormField, TextInput } from "@/shared/ui/form-field";

export function RegisterForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors([]);

    const unmet = getUnmetPasswordRules(password);
    if (unmet.length > 0) {
      setErrors([
        `Parolan şu kuralları karşılamıyor: ${unmet
          .map((rule) => rule.label.toLocaleLowerCase("tr-TR"))
          .join(", ")}.`
      ]);
      return;
    }

    setIsSubmitting(true);
    const trimmedEmail = email.trim();

    try {
      const { error, response } = await apiClient.POST("/api/auth/register", {
        body: {
          email: trimmedEmail,
          password
        }
      });

      if (!response.ok) {
        setErrors(
          getIdentityErrorMessages(
            response.status,
            error,
            "Hesap oluşturulamadı. Bilgilerini kontrol edip tekrar dene."
          )
        );
        return;
      }

      setRegisteredEmail(trimmedEmail);
    } catch {
      setErrors(["Hesap şu anda oluşturulamadı. Bağlantını kontrol edip biraz sonra tekrar dene."]);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (registeredEmail) {
    return (
      <div className="space-y-6">
        <FormNotice title="Son bir adım: e-postanı doğrula" tone="success">
          <span className="font-medium">{registeredEmail}</span> adresine bir doğrulama
          bağlantısı gönderdik. Bağlantıya tıkladıktan sonra giriş yapabilirsin.
        </FormNotice>
        <div className="space-y-3">
          <p className="text-sm text-[var(--rs-muted)]">
            E-posta gelmedi mi? Gereksiz klasörünü kontrol et ya da yeni bağlantı iste.
          </p>
          <ResendConfirmationForm defaultEmail={registeredEmail} />
        </div>
        <Button asChild className="w-full" variant="outline">
          <Link href={routes.auth.login}>Giriş ekranına git</Link>
        </Button>
      </div>
    );
  }

  return (
    <form className="space-y-6" noValidate onSubmit={handleSubmit}>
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

        <div className="space-y-2">
          <FormField label="Parola">
            <TextInput
              aria-describedby="register-password-rules"
              autoComplete="new-password"
              minLength={12}
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </FormField>
          <PasswordRules id="register-password-rules" value={password} />
        </div>
      </div>

      <div aria-live="polite" className="space-y-3 empty:hidden">
        {errors.length > 0 ? (
          <FormNotice title="Hesap oluşturulamadı" tone="error">
            {errors.length === 1 ? (
              errors[0]
            ) : (
              <ul className="list-disc space-y-1 pl-4">
                {errors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            )}
          </FormNotice>
        ) : null}
      </div>

      <Button className="w-full" disabled={isSubmitting} type="submit">
        {isSubmitting ? "Hesap oluşturuluyor..." : "Hesap oluştur"}
      </Button>
    </form>
  );
}
