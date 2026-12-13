import { createTenantApiClient } from "@/shared/api/client";
import { parseBranchDateTimeLocalValue } from "@/shared/lib/date-time";
import type { BusinessAppointment } from "./get-business-appointments";

/**
 * RANDEVU OPERASYONLARININ TEK KAYNAGI.
 *
 * Ayni POST'u takvim/panel yuzeyinde ve liste yuzeyinde AYRI AYRI yazmak, ileride birini
 * duzeltip digerini unutmak demektir (or. backend 409 semantigi degisince yalnizca bir
 * ekranin kullaniciya doru mesaj vermesi). Cagri mantigi, dogrulama kurallari ve hata
 * metinleri bu modulde toplanir; ekranlar YALNIZCA sunum yapar.
 *
 * Bu modul TARAYICIDA calisir (createTenantApiClient). Server component'ten import etme.
 */

export type AppointmentOperationKind =
  | "cancel"
  | "complete"
  | "no-show"
  | "note"
  | "rebook"
  | "notes";

/** Ekranlardan gelen ham girdi: metin kutulari ve datetime-local degerleri SUBE saatindedir. */
export type AppointmentOperationInput = {
  appointment: BusinessAppointment;
  idempotencyKey: string;
  kind: AppointmentOperationKind;
  /** datetime-local degeri, SUBE saat diliminde. Yalnizca rebook icin. */
  startLocalValue?: string;
  tenantId: string | null;
  text: string;
};

/** Dogrulanmis, UTC'ye cevrilmis, gonderilmeye hazir istek. */
export type AppointmentOperationRequest = {
  appointmentId: string;
  idempotencyKey: string;
  kind: AppointmentOperationKind;
  resourceId: string | null;
  staffMemberId: string | null;
  startUtc: string | null;
  tenantId: string;
  text: string;
};

export type AppointmentOperationResult =
  /** Backend kabul etti. `status` yeni randevu statusudur (iyimser guncelleme icin). */
  | { kind: "success"; message: string; status?: string | null }
  /**
   * Backend REDDETTI (4xx/5xx). Yerel liste artik bayat olabilir -> cagiran taraf
   * router.refresh() cagirmali.
   */
  | { kind: "rejected"; message: string }
  /** Ag/istisna. Istek sunucuya ulasmamis olabilir; liste bayat DEGIL -> refresh etme. */
  | { kind: "failed"; message: string };

/**
 * Istemci tarafi dogrulama + sube saati -> UTC cevrimi.
 *
 * Cagri YAPILMADAN once calisir; boylece gecersiz girdide spinner bile donmez.
 * Basarisizsa kullaniciya gosterilecek Turkce mesaji doner.
 */
export function prepareAppointmentOperation(
  input: AppointmentOperationInput
):
  | { ok: true; request: AppointmentOperationRequest }
  | { ok: false; message: string } {
  const appointmentId = input.appointment.appointmentId;
  const text = input.text.trim();

  if (!input.tenantId || !appointmentId) {
    return {
      ok: false,
      message: "İşlem için randevu bilgisi doğrulanmalı."
    };
  }

  if (operationNeedsReason(input.kind) && text.length < minReasonLength) {
    return {
      ok: false,
      message:
        "İptal, gelmedi ve yeniden planlama gibi kararlar için en az 3 karakterlik kısa bir sebep yaz."
    };
  }

  if (operationNeedsReason(input.kind) && text.length > maxReasonLength) {
    return {
      ok: false,
      message: "Sebep en fazla 500 karakter olabilir."
    };
  }

  const needsTimeRange = operationNeedsTimeRange(input.kind);
  const branchTimeZoneId = input.appointment.branchTimeZoneId;

  // Sube baska sehirde olabilir: girilen saat SUBE saatidir, tarayici saati DEGIL.
  // parseBranchDateTimeLocalValue UTC ISO ('Z') dondurur; backend offset'siz degeri reddeder.
  // Bitis GONDERILMEZ: backend hizmet surelerinin toplamindan turetir (serbest bitis yok).
  const startUtc = needsTimeRange
    ? parseBranchDateTimeLocalValue(input.startLocalValue ?? "", branchTimeZoneId)
    : null;

  if (needsTimeRange && !startUtc) {
    return {
      ok: false,
      message: "Başlangıç şube zamanı geçerli olmalı."
    };
  }

  if (needsTimeRange && startUtc && new Date(startUtc).getTime() <= Date.now()) {
    return {
      ok: false,
      message: "Yeni başlangıç zamanı gelecekte olmalı."
    };
  }

  return {
    ok: true,
    request: {
      appointmentId,
      idempotencyKey: input.idempotencyKey,
      kind: input.kind,
      resourceId: input.appointment.resourceId ?? null,
      staffMemberId: input.appointment.staffMemberId ?? null,
      startUtc,
      tenantId: input.tenantId,
      text
    }
  };
}

/** Dogrulanmis istegi backend'e gonderir. Asla firlatmaz; sonucu normalize eder. */
export async function runAppointmentOperation(
  request: AppointmentOperationRequest
): Promise<AppointmentOperationResult> {
  const client = createTenantApiClient(request.tenantId);
  const { appointmentId, idempotencyKey, text } = request;
  const headerParams = {
    header: {
      "Idempotency-Key": idempotencyKey
    },
    path: {
      appointmentId
    }
  };

  try {
    const result =
      request.kind === "cancel"
        ? await client.POST("/api/business/appointments/{appointmentId}/cancel", {
            body: { reason: text },
            params: headerParams
          })
        : request.kind === "complete"
          ? await client.POST(
              "/api/business/appointments/{appointmentId}/complete",
              {
                // Tamamlanma notu OPSIYONEL: bos metin null'a duser.
                body: { note: text || null },
                params: headerParams
              }
            )
          : request.kind === "no-show"
            ? await client.POST(
                "/api/business/appointments/{appointmentId}/no-show",
                {
                  body: { reason: text },
                  params: headerParams
                }
              )
            : request.kind === "rebook"
              ? await client.POST(
                  "/api/business/appointments/{appointmentId}/rebook",
                  {
                    body: {
                      endUtc: null,
                      reason: text,
                      resourceId: request.resourceId,
                      staffMemberId: request.staffMemberId,
                      startUtc: request.startUtc!
                    },
                    params: headerParams
                  }
                )
              : await client.POST(
                    "/api/business/appointments/{appointmentId}/notes",
                    {
                      body: { note: text || null },
                      params: headerParams
                    }
                  );

    if (!result.response.ok) {
      return {
        kind: "rejected",
        message: getOperationErrorCopy(
          result.response.status,
          request.kind,
          readOperationErrorCode(result.error)
        )
      };
    }

    return {
      kind: "success",
      message: getOperationSuccessCopy(request.kind),
      status:
        result.data && "status" in result.data ? result.data.status : undefined
    };
  } catch {
    return {
      kind: "failed",
      message: "Randevu işlemi şu anda tamamlanamadı. Lütfen tekrar dene."
    };
  }
}

/** Backend APPOINTMENT_INVALID_REASON sinirlari (trim sonrasi 3..500). */
export const minReasonLength = 3;
export const maxReasonLength = 500;

/**
 * Yeniden planlamada bitis = baslangic + mevcut randevunun suresi (hizmet satirlari toplami).
 * Yalnizca onizleme icindir; backend bitisi kendisi turetir.
 */
export function getRebookEndUtc(
  appointment: BusinessAppointment,
  startUtc: string
): string | null {
  if (!appointment.startUtc || !appointment.endUtc) {
    return null;
  }

  const durationMilliseconds =
    new Date(appointment.endUtc).getTime() - new Date(appointment.startUtc).getTime();

  if (!Number.isFinite(durationMilliseconds) || durationMilliseconds <= 0) {
    return null;
  }

  return new Date(new Date(startUtc).getTime() + durationMilliseconds).toISOString();
}

export function operationNeedsReason(kind: AppointmentOperationKind) {
  return kind === "cancel" || kind === "no-show" || kind === "rebook";
}

export function operationNeedsTimeRange(kind: AppointmentOperationKind) {
  return kind === "rebook";
}

/** Yikici (geri alinamaz) operasyonlar: onay adimi ZORUNLU. */
export function operationIsDestructive(kind: AppointmentOperationKind) {
  return kind === "cancel" || kind === "no-show";
}

/**
 * Backend "tamamlandi"yi yalnizca BITIS saatinden sonra kabul eder.
 * Buton acilmadan once ayni kurali burada uygularsak kullanici bosuna 409 yemez.
 */
export function canCompleteAppointment(appointment: BusinessAppointment) {
  if (getAppointmentStatus(appointment) !== "Confirmed" || !appointment.endUtc) {
    return false;
  }

  const end = new Date(appointment.endUtc).getTime();

  return !Number.isNaN(end) && end <= Date.now();
}

/** Backend "gelmedi"yi yalnizca BASLANGIC saatinden sonra kabul eder. */
export function canMarkAppointmentNoShow(appointment: BusinessAppointment) {
  if (getAppointmentStatus(appointment) !== "Confirmed" || !appointment.startUtc) {
    return false;
  }

  const start = new Date(appointment.startUtc).getTime();

  return !Number.isNaN(start) && start <= Date.now();
}

export function getAppointmentStatus(appointment: BusinessAppointment) {
  return appointment.status ?? "Unknown";
}

/** Bir randevu icin gosterilecek TEK operasyon listesi (etiket + kullanilabilirlik). */
export type AppointmentActionDescriptor = {
  kind: AppointmentOperationKind;
  label: string;
  disabled: boolean;
  destructive: boolean;
};

/**
 * Randevunun statusune gore hangi operasyonlarin acilacagini TEK yerde tanimlar.
 *
 * Liste (dropdown menu) ve takvim (detay diyalogu) ekranlari ayni etiketleri ve ayni
 * "ne zaman acilir" kurallarini gostermeli. Kapali aksiyon SILINMEZ; disabled birakilir
 * ve nedeni ETIKETE yazilir (dokunmatik cihazda tooltip yoktur). Ekranlar bu betimlemeyi
 * kendi primitive'lerine (DropdownMenuItem / Button) haritalar.
 */
export function describeAppointmentActions(
  appointment: BusinessAppointment,
  isSubmitting: boolean
): AppointmentActionDescriptor[] {
  const descriptors: AppointmentActionDescriptor[] = [];

  if (getAppointmentStatus(appointment) === "Confirmed") {
    const completeIsOpen = canCompleteAppointment(appointment);
    descriptors.push({
      kind: "complete",
      label: completeIsOpen
        ? "Tamamla"
        : "Tamamla — bitiş saatinden sonra açılır",
      disabled: isSubmitting || !completeIsOpen,
      destructive: false
    });

    const noShowIsOpen = canMarkAppointmentNoShow(appointment);
    descriptors.push({
      kind: "no-show",
      label: noShowIsOpen
        ? "Gelmedi olarak işaretle"
        : "Gelmedi — başlangıç saatinden sonra açılır",
      disabled: isSubmitting || !noShowIsOpen,
      destructive: false
    });

    descriptors.push({
      kind: "rebook",
      label: "Yeniden planla",
      disabled: isSubmitting,
      destructive: false
    });

    // Baslamis randevu iptal edilmez (backend APPOINTMENT_ALREADY_STARTED); Gelmedi/Tamamla kullanilir.
    descriptors.push({
      kind: "cancel",
      label: noShowIsOpen
        ? "İptal et — başlamış randevu iptal edilemez"
        : "İptal et",
      disabled: isSubmitting || noShowIsOpen,
      destructive: true
    });
  }

  // Not, kapanmis randevularda da yazilabilir (operasyon gecmisi).
  descriptors.push({
    kind: "note",
    label: appointment.businessNote ? "Notu düzenle" : "Not ekle",
    disabled: isSubmitting,
    destructive: false
  });

  return descriptors;
}

export function getOperationDetails(kind: AppointmentOperationKind) {
  if (kind === "cancel") {
    return {
      helper:
        "İptal edilen randevu geri alınamaz ve saat yeniden boşalır. Kısa ve operasyonel bir sebep yaz; telefon, e-posta veya gizli bilgi ekleme.",
      maxLength: 500,
      placeholder: "Örn. Müşteri talebiyle iptal edildi",
      submitLabel: "Randevuyu iptal et",
      textareaLabel: "İptal sebebi",
      title: "Randevuyu iptal et"
    };
  }

  if (kind === "complete") {
    return {
      helper:
        "Not opsiyoneldir. Randevu yalnızca bitiş saatinden sonra tamamlanabilir.",
      maxLength: 500,
      placeholder: "Opsiyonel tamamlanma notu",
      submitLabel: "Tamamlandı yap",
      textareaLabel: "Tamamlanma notu",
      title: "Randevuyu tamamlandı yap"
    };
  }

  if (kind === "no-show") {
    return {
      helper:
        "Müşteri gelmedi olarak işaretlenir ve bu kayıt müşteri geçmişinde kalır. Bu işlem yalnızca randevu başladıktan sonra yapılabilir.",
      maxLength: 500,
      placeholder: "Örn. Müşteri randevu saatinde gelmedi",
      submitLabel: "Gelmedi olarak işaretle",
      textareaLabel: "Gelmedi sebebi",
      title: "Müşteri gelmedi"
    };
  }

  if (kind === "rebook") {
    return {
      helper:
        "Yeni zamanı şube saatine göre gir. Eski randevu kapanır ve yeni bir randevu oluşur; personel veya kaynak çakışması kaydederken yeniden kontrol edilir.",
      maxLength: 500,
      placeholder: "Örn. Müşteri talebiyle yeni saate alındı",
      submitLabel: "Yeniden planla",
      textareaLabel: "Yeniden planlama sebebi",
      title: "Randevuyu yeniden planla"
    };
  }

  return {
    helper:
      "Bu not yalnızca işletme operasyon yüzeyinde tutulur. Hassas veya gereksiz kişisel bilgi yazma.",
    maxLength: 1000,
    placeholder: "İşletme içi kısa not",
    submitLabel: "Notu kaydet",
    textareaLabel: "İşletme notu",
    title: "Randevu notu"
  };
}

export function getOperationSuccessCopy(kind: AppointmentOperationKind) {
  if (kind === "cancel") {
    return "Randevu iptal edildi; liste güncelleniyor.";
  }

  if (kind === "complete") {
    return "Randevu tamamlandı olarak işaretlendi.";
  }

  if (kind === "no-show") {
    return "Randevu gelmedi olarak işaretlendi.";
  }

  if (kind === "rebook") {
    return "Randevu yeniden planlandı; yeni randevu liste yenilenince görünür.";
  }

  return "Randevu notu güncellendi.";
}

function readOperationErrorCode(error: unknown): string | null {
  if (error && typeof error === "object" && "errorCode" in error) {
    const code = (error as { errorCode?: unknown }).errorCode;
    return typeof code === "string" ? code : null;
  }

  return null;
}

export function getOperationErrorCopy(
  status: number,
  kind: AppointmentOperationKind,
  errorCode: string | null = null
) {
  switch (errorCode) {
    case "APPOINTMENT_ALREADY_STARTED":
      return "Randevu başladı; artık iptal edilemez veya yeniden planlanamaz. Gerekirse Tamamlandı ya da Gelmedi olarak işaretle.";
    case "APPOINTMENT_ALREADY_CLOSED":
      return kind === "rebook"
        ? "Bu randevu zaten kapanmış veya yeniden planlanmış. Liste yenileniyor."
        : "Bu randevu zaten kapanmış. Liste yenileniyor.";
    case "APPOINTMENT_TARGET_UNAVAILABLE":
      return "Seçilen personel veya kaynak artık uygun değil.";
    case "APPOINTMENT_CONFLICT":
      return "Bu saat başka bir randevuyla çakışıyor.";
    case "APPOINTMENT_INVALID_REASON":
      return "Sebep 3 ile 500 karakter arasında olmalı. Kısa ve operasyonel bir sebep yaz.";
    case "APPOINTMENT_INVALID_REQUEST":
      return "Gönderilen bilgiler eksik veya geçersiz. Formu kontrol edip tekrar dene.";
    case "APPOINTMENT_REBOOK_IN_PAST":
      return "Yeni başlangıç zamanı geçmişte kalıyor. Gelecekte bir saat seç.";
    case "APPOINTMENT_REBOOK_DURATION_MISMATCH":
      return "Randevu süresi hizmetlerin toplam süresiyle uyuşmuyor. Formu yenileyip tekrar dene.";
    case "APPOINTMENT_REBOOK_STAFF_INVALID":
      return "Personel bu şubede bulunamadı. Listeyi yenileyip tekrar dene.";
    case "APPOINTMENT_REBOOK_RESOURCE_INVALID":
      return "Kaynak bu şubede bulunamadı. Listeyi yenileyip tekrar dene.";
    case "APPOINTMENT_REBOOK_STAFF_INACTIVE":
      return "Personel artık aktif değil; bu randevu onunla yeniden planlanamaz.";
    case "APPOINTMENT_REBOOK_STAFF_SKILL_MISSING":
      return "Personelin bu hizmet için gereken yetkinliği yok.";
    case "APPOINTMENT_REBOOK_STAFF_UNAVAILABLE":
      return "Personel bu saatte müsait değil (izin veya kapalı zaman). Başka bir saat seç.";
    case "APPOINTMENT_REBOOK_RESOURCE_UNAVAILABLE":
      return "Kaynak bu saatte kullanılamıyor (serviste değil veya bloklu). Başka bir saat seç.";
    case "APPOINTMENT_REBOOK_RESOURCE_TYPE_MISMATCH":
      return "Kaynak bu hizmetin gerektirdiği türde değil.";
    case "APPOINTMENT_REBOOK_OUTSIDE_WORKING_HOURS":
      return "Seçilen saat şubenin çalışma saatleri dışında kalıyor.";
    default:
      break;
  }

  if (status === 401) {
    return "Oturum doğrulanamadı; tekrar giriş yapmak gerekebilir.";
  }

  if (status === 403) {
    return "Bu işletme veya şube için randevu işlem yetkin yok.";
  }

  if (status === 404) {
    return "Randevu bulunamadı veya bu hesapla görüntülenemiyor.";
  }

  if (status === 409) {
    if (kind === "complete") {
      return "Randevu bitmeden tamamlandı yapılamaz veya kayıt artık açık değil.";
    }

    if (kind === "no-show") {
      return "Randevu başlamadan gelmedi yapılamaz veya kayıt artık açık değil.";
    }

    if (kind === "rebook") {
      return "Yeni zaman aynı personel veya iç kaynak için çakışıyor olabilir.";
    }

    return "Bu randevu artık aynı şekilde güncellenemiyor. Liste yenileniyor.";
  }

  return "Randevu işlemi tamamlanamadı. Lütfen tekrar dene.";
}
