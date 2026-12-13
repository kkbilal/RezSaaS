"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { FormNotice } from "@/features/auth/components/form-notice";
import { PasswordRules } from "@/features/auth/components/password-rules";
import {
  getIdentityErrorMessages,
  getUnmetPasswordRules,
  readProblem
} from "@/features/auth/lib/auth-errors";
import { apiClient } from "@/shared/api/client";
import { routes } from "@/shared/config/routes";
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
  const [errors, setErrors] = useState<string[]>([]);
  const [codeInvalid, setCodeInvalid] = useState(false);
  const [done, setDone] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const codeFromLink = Boolean(defaultCode);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors([]);
    setCodeInvalid(false);

    const unmet = getUnmetPasswordRules(newPassword);
    if (unmet.length > 0) {
      setErrors([
        `Yeni parolan şu kuralları karşılamıyor: ${unmet
          .map((rule) => rule.label.toLocaleLowerCase("tr-TR"))
          .join(", ")}.`
      ]);
      return;
    }

    setIsSubmitting(true);

    try {
      const { error, response } = await apiClient.POST("/api/auth/resetPassword", {
        body: {
          email: email.trim(),
          newPassword,
          resetCode: resetCode.trim()
        }
      });

      if (!response.ok) {
        setCodeInvalid(Boolean(readProblem(error).errors?.InvalidToken));
        setErrors(
          getIdentityErrorMessages(
            response.status,
            error,
            "Parola güncellenemedi. Bilgilerini kontrol edip tekrar dene."
          )
        );
        return;
      }

      setDone(true);
    } catch {
      setErrors(["Parola şu anda güncellenemedi. Bağlantını kontrol edip biraz sonra tekrar dene."]);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="space-y-5">
        <FormNotice title="Parolan güncellendi" tone="success">
          Yeni parolanla giriş yapabilirsin. Güvenliğin için diğer cihazlardaki oturumların
          kapanmış olabilir.
        </FormNotice>
        <Button asChild className="w-full" size="lg">
          <Link href={routes.auth.login}>Giriş yap</Link>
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

        {codeFromLink ? null : (
          <FormField
            hint="Şifre sıfırlama e-postasındaki kodu buraya yapıştır."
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
        )}

        <div className="space-y-2">
          <FormField label="Yeni parola">
            <TextInput
              aria-describedby="reset-password-rules"
              autoComplete="new-password"
              minLength={12}
              onChange={(event) => setNewPassword(event.target.value)}
              required
              type="password"
              value={newPassword}
            />
          </FormField>
          <PasswordRules id="reset-password-rules" value={newPassword} />
        </div>
      </div>

      <div aria-live="polite" className="space-y-3 empty:hidden">
        {errors.length > 0 ? (
          <FormNotice title="Parola güncellenemedi" tone="error">
            {errors.length === 1 ? (
              errors[0]
            ) : (
              <ul className="list-disc space-y-1 pl-4">
                {errors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            )}
            {codeInvalid ? (
              <>
                {" "}
                <Link
                  className="font-medium underline underline-offset-4"
                  href={routes.auth.forgotPassword}
                >
                  Yeni sıfırlama bağlantısı iste
                </Link>
              </>
            ) : null}
          </FormNotice>
        ) : null}
      </div>

      <Button className="w-full" disabled={isSubmitting} size="lg" type="submit">
        {isSubmitting ? "Güncelleniyor..." : "Parolayı güncelle"}
      </Button>
    </form>
  );
}
