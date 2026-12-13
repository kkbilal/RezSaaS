"use client";

import Link from "next/link";
import "./globals.css";

type GlobalErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

// Replaces the root layout when it fails, so it renders its own <html>/<body>
// and avoids app components that might be the source of the failure.
export default function GlobalError({ error, reset }: GlobalErrorProps) {
  return (
    <html lang="tr">
      <body className="bg-background text-foreground antialiased">
        <main className="grid min-h-screen place-items-center px-4 py-16">
          <div className="w-full max-w-lg text-center" role="alert">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              RezSaaS şu anda yüklenemedi
            </h1>
            <p className="mt-3 text-base leading-7 text-muted-foreground">
              Beklenmedik bir hata oluştu. Tekrar dene; sorun sürerse biraz
              sonra yeniden gel.
            </p>
            {error.digest ? (
              <p className="mt-2 font-mono text-xs text-muted-foreground">
                Hata kodu: {error.digest}
              </p>
            ) : null}
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <button
                className="inline-flex min-h-10 items-center justify-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground"
                onClick={reset}
                type="button"
              >
                Tekrar dene
              </button>
              <Link
                className="inline-flex min-h-10 items-center justify-center rounded-md border border-border px-5 text-sm font-medium"
                href="/"
              >
                Ana sayfa
              </Link>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
