import { cookies } from "next/headers";
import { createServerApiClient } from "@/shared/api/server-client";
import type { ApiSchema } from "@/shared/api/types";

export type CustomerAppointmentHistoryItem =
  ApiSchema<"CustomerAppointmentHistoryItemResponse">;

export type CustomerAppointmentHistoryState =
  | {
      items: CustomerAppointmentHistoryItem[];
      kind: "ready";
      pageSize: number;
      totalCount: number;
    }
  | {
      items: [];
      kind: "unavailable";
      reason: string;
    };

export async function getCustomerAppointmentHistory(
  take: number = 50
): Promise<CustomerAppointmentHistoryState> {
  try {
    const cookieHeader = (await cookies()).toString();
    const { data, response } = await createServerApiClient(cookieHeader).GET(
      "/api/customer/appointment-history",
      {
        params: {
          query: {
            // Randevularim sayfasi client-side sekmeli (gecmis/gelecek) CALISMA KUMESI;
            // buyuk sayfa cekilir (backend offset-paged, working-set korunur).
            pageSize: take
          }
        }
      }
    );

    if (!response.ok) {
      return {
        items: [],
        kind: "unavailable",
        reason: "Rezervasyon geçmişi şu anda alınamadı."
      };
    }

    const items = data?.items ?? [];

    return {
      items,
      kind: "ready",
      pageSize: data?.pageSize ?? take,
      totalCount: data?.totalCount ?? items.length
    };
  } catch {
    return {
      items: [],
      kind: "unavailable",
      reason: "Rezervasyon geçmişi şu anda yüklenemedi."
    };
  }
}
