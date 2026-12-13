import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/shared/config/routes";

export const metadata: Metadata = {
  robots: { index: false },
  title: "Sayfa bulunamadı"
};

export default function NotFound() {
  return (
    <main className="grid min-h-[70vh] place-items-center px-4 py-16">
      <div className="w-full max-w-lg text-center">
        <p className="font-serif text-6xl tracking-tight text-primary">404</p>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Aradığın sayfayı bulamadık
        </h1>
        <p className="mt-3 text-base leading-7 text-muted-foreground">
          Bağlantı eskimiş ya da yanlış yazılmış olabilir. İşletme sayfası
          arıyorsan Keşfet&apos;ten tekrar bulabilirsin.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild>
            <Link href={routes.public.discover}>Keşfet&apos;e git</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={routes.public.home}>Ana sayfa</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
