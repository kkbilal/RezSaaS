"use client";

import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormNotice } from "@/features/auth/components/form-notice";
import { ResendConfirmationForm } from "@/features/auth/components/resend-confirmation-form";
import { getLoginFailure, type LoginFailure } from "@/features/auth/lib/auth-errors";
import { apiClient } from "@/shared/api/client";
import { routes } from "@/shared/config/routes";
import { Button } from "@/shared/ui/button";

export function LoginForm({ returnTo }: { returnTo?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // İki adımlı doğrulama alanları yalnız sunucu "RequiresTwoFactor" dediğinde açılır.
  const [twoFactorRequired, setTwoFactorRequired] = useState(false);
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [twoFactorRecoveryCode, setTwoFactorRecoveryCode] = useState("");
  const [failure, setFailure] = useState<LoginFailure | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFailure(null);
    setIsSubmitting(true);

    const recovery = twoFactorRequired && useRecoveryCode ? twoFactorRecoveryCode.trim() : "";
    const code = twoFactorRequired && !useRecoveryCode ? twoFactorCode.trim() : "";
    const twoFactorAttempted = Boolean(recovery || code);

    try {
      const { error, response } = await apiClient.POST("/api/auth/login", {
        body: {
          email: email.trim(),
          password,
          twoFactorCode: code || null,
          twoFactorRecoveryCode: recovery || null
        },
        params: {
          query: {
            useCookies: true,
            useSessionCookies: true
          }
        }
      });

      if (!response.ok) {
        const result = getLoginFailure(response.status, error, twoFactorAttempted);
        if (result.kind === "requiresTwoFactor") {
          setTwoFactorRequired(true);
        }
        setFailure(result);
        return;
      }

      // Rol bazlı hedefi /gelis sunucu tarafında belirler (role-target.ts tek kaynak).
      router.replace(returnTo ?? routes.auth.dispatch);
      router.refresh();
    } catch {
      setFailure({
        kind: "unknown",
        message: "Giriş şu anda tamamlanamadı. Bağlantını kontrol edip biraz sonra tekrar dene."
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <form className="space-y-6" noValidate onSubmit={handleSubmit}>
        <div aria-live="polite" className="space-y-3 empty:hidden">
          {failure ? (
            <FormNotice
              title={failure.kind === "requiresTwoFactor" ? "Doğrulama gerekli" : "Giriş yapılamadı"}
              tone={failure.kind === "requiresTwoFactor" ? "info" : "error"}
            >
              {failure.message}
              {failure.kind === "lockedOut" || failure.kind === "invalidCredentials" ? (
                <>
                  {" "}
                  <Link
                    className="font-medium underline underline-offset-4"
                    href={routes.auth.forgotPassword}
                  >
                    Şifremi unuttum
                  </Link>
                </>
              ) : null}
            </FormNotice>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="login-email">E-posta</Label>
          <Input
            aria-invalid={failure?.kind === "invalidCredentials" ? true : undefined}
            autoComplete="email"
            className="min-h-11"
            id="login-email"
            inputMode="email"
            onChange={(event) => setEmail(event.target.value)}
            readOnly={twoFactorRequired}
            required
            type="email"
            value={email}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="login-password">Parola</Label>
          <Input
            aria-invalid={failure?.kind === "invalidCredentials" ? true : undefined}
            autoComplete="current-password"
            className="min-h-11"
            id="login-password"
            onChange={(event) => setPassword(event.target.value)}
            readOnly={twoFactorRequired}
            required
            type="password"
            value={password}
          />
        </div>

        {twoFactorRequired ? (
          <section className="space-y-4 rounded-xl border border-border bg-muted/40 p-4 sm:p-5">
            <div className="flex items-start gap-2.5">
              <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-foreground">İki adımlı doğrulama</p>
                <p className="text-xs leading-5 text-muted-foreground">
                  {useRecoveryCode
                    ? "Doğrulama uygulamana erişemiyorsan kurtarma kodlarından birini gir. Her kod bir kez kullanılır."
                    : "Doğrulama uygulamandaki 6 haneli kodu gir."}
                </p>
              </div>
            </div>

            {useRecoveryCode ? (
              <div className="space-y-2">
                <Label htmlFor="login-recovery-code">Kurtarma kodu</Label>
                <Input
                  autoComplete="one-time-code"
                  autoFocus
                  className="min-h-11"
                  id="login-recovery-code"
                  onChange={(event) => setTwoFactorRecoveryCode(event.target.value)}
                  value={twoFactorRecoveryCode}
                />
              </div>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="login-mfa-code">Doğrulama kodu</Label>
                <Input
                  autoComplete="one-time-code"
                  autoFocus
                  className="min-h-11"
                  id="login-mfa-code"
                  inputMode="numeric"
                  onChange={(event) => setTwoFactorCode(event.target.value)}
                  value={twoFactorCode}
                />
              </div>
            )}

            <button
              className="text-sm font-medium text-[var(--rs-ink)] underline underline-offset-4"
              onClick={() => setUseRecoveryCode((value) => !value)}
              type="button"
            >
              {useRecoveryCode ? "Doğrulama kodu kullan" : "Kurtarma kodu kullan"}
            </button>
          </section>
        ) : null}

        <Button className="w-full" disabled={isSubmitting} size="lg" type="submit">
          {isSubmitting ? "Giriş yapılıyor..." : twoFactorRequired ? "Doğrula ve giriş yap" : "Giriş yap"}
        </Button>
      </form>

      {failure?.kind === "notAllowed" ? (
        <section className="space-y-3 border-t border-[var(--rs-border)] pt-5">
          <p className="text-sm font-medium text-[var(--rs-ink)]">
            Doğrulama e-postası gelmedi mi?
          </p>
          <ResendConfirmationForm defaultEmail={email.trim()} />
        </section>
      ) : null}
    </div>
  );
}
