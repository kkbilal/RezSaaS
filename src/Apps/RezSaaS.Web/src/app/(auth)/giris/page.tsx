import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/features/auth/components/auth-shell";
import { LoginForm } from "@/features/auth/components/login-form";
import { getSessionState } from "@/features/session/api/get-session-bootstrap";
import { normalizeReturnTo, routes } from "@/shared/config/routes";

type LoginPageProps = {
  searchParams: Promise<{
    returnTo?: string | string[];
  }>;
};

export const metadata: Metadata = {
  robots: {
    index: false
  },
  title: "Giriş"
};

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  // returnTo yalnız açıkça verildiyse ve aynı origin içinde kalıyorsa kullanılır; aksi halde
  // giriş sonrası /gelis rolü belirler.
  const returnTo = params.returnTo
    ? normalizeReturnTo(params.returnTo, routes.auth.dispatch)
    : undefined;

  // Yönlendirme döngüsü koruması: yalnız cookie varlığına değil, backend'in DOĞRULADIĞI oturuma
  // bakılır. Geçersiz/erişilemeyen oturumda giriş formu gösterilir (bkz. middleware.ts).
  const state = await getSessionState();
  if (state.kind === "authenticated") {
    redirect(returnTo ?? routes.auth.dispatch);
  }

  return (
    <AuthShell
      description="Tek hesapla giriş yap; yetkili olduğun işletme ve panel alanları girişten sonra açılır."
      footer={
        <>
          Hesabın yok mu?{" "}
          <Link
            className="font-medium text-[var(--rs-ink)] underline underline-offset-4"
            href={routes.auth.register}
          >
            Kayıt ol
          </Link>
          {" · "}
          <Link
            className="font-medium text-[var(--rs-ink)] underline underline-offset-4"
            href={routes.auth.forgotPassword}
          >
            Şifremi unuttum
          </Link>
        </>
      }
      title="Giriş yap"
    >
      <LoginForm returnTo={returnTo} />
    </AuthShell>
  );
}
