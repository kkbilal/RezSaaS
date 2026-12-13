import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { routes } from "@/shared/config/routes";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false },
  title: "Panele yönlendiriliyorsun"
};

// Yetkinlik yonetimi MVP kapsaminda degil (docs/29). Bu rota eski linkler ve
// nav-manifest sozlesmesi icin duruyor; panele yonlendirir.
export default function BusinessSkillsRoute() {
  redirect(routes.business.panel);
}
