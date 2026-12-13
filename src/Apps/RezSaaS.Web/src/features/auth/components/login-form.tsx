"use client";

import { CircleAlert, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiClient } from "@/shared/api/client";
import { routes } from "@/shared/config/routes";
import { Button } from "@/shared/ui/button";

type RoleTarget = "platform" | "business" | "customer" | "default";

function resolveRoleTarget(session: {
  platformRoles?: string[] | null;
  tenantMemberships?:
    | { role?: string | null }[]
    | null;
}): RoleTarget {
  const isPlatformAdmin =
    session.platformRoles?.some((role) =>
      ["PlatformAdmin", "PlatformSupport"].includes(role)
    ) ?? false;
  if (isPlatformAdmin) return "platform";

  const isBusiness =
    session.tenantMemberships?.some((m) =>
      m.role ? ["BusinessOwner", "BranchManager", "Staff"].includes(m.role) : false
    ) ?? false;
  if (isBusiness) return "business";

  return "customer";
}

function routeForRole(target: RoleTarget): string {
  switch (target) {
    case "platform":
      return routes.platform.tenants;
    case "business":
      return routes.business.panel;
    case "customer":
      return routes.customer.appointments;
    default:
      return routes.business.panel;
  }
}

export function LoginForm({ returnTo }: { returnTo?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [twoFactorRecoveryCode, setTwoFactorRecoveryCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const { response } = await apiClient.POST("/api/auth/login", {
        body: {
          email,
          password,
          twoFactorCode: twoFactorCode || null,
          twoFactorRecoveryCode: twoFactorRecoveryCode || null
        },
        params: {
          query: {
            useCookies: true,
            useSessionCookies: true
          }
        }
      });

      if (!response.ok) {
        setError(getLoginErrorCopy(response.status));
        return;
      }

      // If an explicit returnTo was provided (e.g. user tried to access a
      // specific page), honor it. Otherwise determine the destination based
      // on the authenticated user's roles/memberships.
      if (returnTo) {
        router.replace(returnTo);
        router.refresh();
        return;
      }

      // Fetch the session to determine role-based redirect.
      const { data: session, response: sessionResponse } =
        await apiClient.GET("/api/session/bootstrap");

      if (!sessionResponse.ok || !session?.account) {
        // Session lookup failed; fall back to the business panel.
        router.replace(routes.business.panel);
        router.refresh();
        return;
      }

      router.replace(routeForRole(resolveRoleTarget(session)));
      router.refresh();
    } catch {
      setError("Giriş şu anda tamamlanamadı. Lütfen kısa süre sonra tekrar dene.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="space-y-6" onSubmit={handleSubmit} noValidate>
      {error ? (
        <Alert variant="destructive" aria-live="polite">
          <CircleAlert aria-hidden />
          <AlertTitle>Giriş yapılamadı</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="login-email">E-posta</Label>
        <Input
          aria-invalid={error ? true : undefined}
          autoComplete="email"
          className="min-h-11"
          id="login-email"
          inputMode="email"
          onChange={(event) => setEmail(event.target.value)}
          required
          type="email"
          value={email}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="login-password">Parola</Label>
        <Input
          aria-invalid={error ? true : undefined}
          autoComplete="current-password"
          className="min-h-11"
          id="login-password"
          onChange={(event) => setPassword(event.target.value)}
          required
          type="password"
          value={password}
        />
      </div>

      <section className="space-y-4 rounded-xl border border-border bg-muted/40 p-4 sm:p-5">
        <div className="flex items-start gap-2.5">
          <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-foreground">İki adımlı doğrulama</p>
            <p className="text-xs leading-5 text-muted-foreground">
              MFA açık hesaplarda gerekli. Kapalıysa bu alanları boş bırakabilirsin.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="login-mfa-code">MFA kodu</Label>
            <Input
              aria-describedby="login-mfa-code-hint"
              autoComplete="one-time-code"
              className="min-h-11"
              id="login-mfa-code"
              inputMode="numeric"
              onChange={(event) => setTwoFactorCode(event.target.value)}
              value={twoFactorCode}
            />
            <p id="login-mfa-code-hint" className="text-xs leading-5 text-muted-foreground">
              Authenticator uygulamasındaki kodu gir.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="login-recovery-code">Recovery code</Label>
            <Input
              aria-describedby="login-recovery-code-hint"
              autoComplete="one-time-code"
              className="min-h-11"
              id="login-recovery-code"
              onChange={(event) => setTwoFactorRecoveryCode(event.target.value)}
              value={twoFactorRecoveryCode}
            />
            <p id="login-recovery-code-hint" className="text-xs leading-5 text-muted-foreground">
              Authenticator yerine kurtarma kodu kullanılabilir.
            </p>
          </div>
        </div>
      </section>

      <Button className="w-full" disabled={isSubmitting} size="lg" type="submit">
        {isSubmitting ? "Giriş yapılıyor..." : "Giriş yap"}
      </Button>
    </form>
  );
}

function getLoginErrorCopy(status: number) {
  if (status === 401) {
    return "Giriş başarısız. E-posta, parola veya MFA/recovery kodunu kontrol et.";
  }

  if (status === 429) {
    return "Çok fazla giriş denemesi yapıldı. Lütfen kısa süre sonra tekrar dene.";
  }

  return "Giriş başarısız. Hesap durumunu ve bilgileri kontrol et.";
}
