/**
 * /panel/randevular sekme tanimlari. Bu modul "use client" DEGILDIR: sunucu sayfasi
 * (?durum= parse) ve istemci bileseni ayni saf yardimcilari buradan alir.
 */

export type AppointmentListTab = "yaklasan" | "acik" | "gecmis";

export type AppointmentListTabDefinition = {
  description: string;
  label: string;
  value: AppointmentListTab;
};

export const appointmentListTabs: ReadonlyArray<AppointmentListTabDefinition> = [
  {
    description: "Şu andan itibaren 90 gün içindeki onaylı randevular.",
    label: "Yaklaşan",
    value: "yaklasan"
  },
  {
    description:
      "Saati geçmiş ama henüz Tamamlandı veya Gelmedi olarak işaretlenmemiş randevular.",
    label: "Açık kalan",
    value: "acik"
  },
  {
    description:
      "Son 90 gündeki tüm randevular: tamamlanan, gelinmeyen, iptal edilen ve açık kalanlar.",
    label: "Geçmiş",
    value: "gecmis"
  }
];

/** Bilinmeyen/eksik ?durum= degeri sessizce "Yaklasan" sekmesine duser. */
export function parseAppointmentListTab(
  value: string | null | undefined
): AppointmentListTab {
  return appointmentListTabs.some((tab) => tab.value === value)
    ? (value as AppointmentListTab)
    : "yaklasan";
}
