"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/shared/config/routes";

type ErrorPageProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    // Only the opaque digest is logged; messages may carry request details.
    if (error.digest) {
      console.error(`Sayfa hatası (digest: ${error.digest})`);
    }
  }, [error.digest]);

  return (
    <main className="grid min-h-[70vh] place-items-center px-4 py-16">
      <div className="w-full max-w-lg text-center" role="alert">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Bir şeyler ters gitti
        </h1>
        <p className="mt-3 text-base leading-7 text-muted-foreground">
          Sayfa yüklenirken beklenmedik bir hata oluştu. Tekrar dene; sorun
          sürerse biraz sonra yeniden gel.
        </p>
        {error.digest ? (
          <p className="mt-2 font-mono text-xs text-muted-foreground">
            Hata kodu: {error.digest}
          </p>
        ) : null}
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button onClick={reset} type="button">
            Tekrar dene
          </Button>
          <Button asChild variant="outline">
            <Link href={routes.public.home}>Ana sayfa</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
