import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/features/auth/components/auth-shell";
import { EmailConfirmation } from "@/features/auth/components/email-confirmation";
import { routes } from "@/shared/config/routes";

type EmailConfirmPageProps = {
  searchParams: Promise<{
    changedEmail?: string | string[];
    code?: string | string[];
    userId?: string | string[];
  }>;
};

function first(value?: string | string[]) {
  const candidate = Array.isArray(value) ? value[0] : value;
  return candidate?.trim() ? candidate.trim() : undefined;
}

export const metadata: Metadata = {
  referrer: "no-referrer",
  robots: {
    index: false
  },
  title: "E-posta doğrulama"
};

export default async function EmailConfirmPage({ searchParams }: EmailConfirmPageProps) {
  const params = await searchParams;

  return (
    <AuthShell
      description="E-postana gönderdiğimiz bağlantıyla hesabını doğruluyoruz."
      footer={
        <Link
          className="font-medium text-[var(--rs-ink)] underline underline-offset-4"
          href={routes.auth.login}
        >
          Girişe dön
        </Link>
      }
      title="E-posta doğrulama"
    >
      <EmailConfirmation
        changedEmail={first(params.changedEmail)}
        code={first(params.code)}
        userId={first(params.userId)}
      />
    </AuthShell>
  );
}
