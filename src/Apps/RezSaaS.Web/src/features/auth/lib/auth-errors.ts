// Kimlik (ASP.NET Core Identity) hata kodlarını Türkçe, eyleme dönük metne çevirir.
// Saf modül: node testleri doğrudan çalıştırır, "@/..." import'u yoktur.

export type PasswordRule = {
  id: "length" | "upper" | "lower" | "digit" | "symbol" | "unique";
  label: string;
  test: (value: string) => boolean;
};

// Backend kuralları (IdentityModule): RequiredLength 12, RequiredUniqueChars 4,
// RequireDigit/Uppercase/Lowercase/NonAlphanumeric Identity varsayılanıyla açık.
export const PASSWORD_RULES: readonly PasswordRule[] = [
  { id: "length", label: "En az 12 karakter", test: (value) => value.length >= 12 },
  { id: "upper", label: "En az bir büyük harf", test: (value) => /\p{Lu}/u.test(value) },
  { id: "lower", label: "En az bir küçük harf", test: (value) => /\p{Ll}/u.test(value) },
  { id: "digit", label: "En az bir rakam", test: (value) => /[0-9]/.test(value) },
  {
    id: "symbol",
    label: "En az bir sembol (ör. ! ? * #)",
    test: (value) => /[^\p{L}\p{N}]/u.test(value)
  },
  {
    id: "unique",
    label: "En az 4 farklı karakter",
    test: (value) => new Set(value).size >= 4
  }
];

export function getUnmetPasswordRules(value: string): PasswordRule[] {
  return PASSWORD_RULES.filter((rule) => !rule.test(value));
}

export type ProblemBody = {
  detail?: string;
  errorCode?: string;
  errors?: Record<string, string[]>;
};

export function readProblem(body: unknown): ProblemBody {
  if (!body || typeof body !== "object") {
    return {};
  }

  const record = body as Record<string, unknown>;
  const result: ProblemBody = {};

  if (typeof record.detail === "string") {
    result.detail = record.detail;
  }

  if (typeof record.errorCode === "string") {
    result.errorCode = record.errorCode;
  }

  if (record.errors && typeof record.errors === "object") {
    const errors: Record<string, string[]> = {};
    for (const [key, value] of Object.entries(record.errors as Record<string, unknown>)) {
      errors[key] = Array.isArray(value)
        ? value.filter((item): item is string => typeof item === "string")
        : [];
    }
    result.errors = errors;
  }

  return result;
}

const IDENTITY_ERROR_COPY: Record<string, string> = {
  DuplicateEmail:
    "Bu e-posta adresiyle zaten bir hesap var. Giriş yapmayı ya da şifreni sıfırlamayı dene.",
  DuplicateUserName:
    "Bu e-posta adresiyle zaten bir hesap var. Giriş yapmayı ya da şifreni sıfırlamayı dene.",
  InvalidEmail: "E-posta adresi geçerli görünmüyor. Yazımını kontrol et.",
  InvalidToken:
    "Kod geçersiz ya da süresi dolmuş. Yeni bir sıfırlama kodu isteyip tekrar dene.",
  InvalidUserName: "E-posta adresi geçerli görünmüyor. Yazımını kontrol et.",
  PasswordRequiresDigit: "Parolan en az bir rakam içermeli.",
  PasswordRequiresLower: "Parolan en az bir küçük harf içermeli.",
  PasswordRequiresNonAlphanumeric: "Parolan en az bir sembol (ör. ! ? * #) içermeli.",
  PasswordRequiresUniqueChars: "Parolan en az 4 farklı karakter içermeli.",
  PasswordRequiresUpper: "Parolan en az bir büyük harf içermeli.",
  PasswordTooShort: "Parolan en az 12 karakter olmalı."
};

// AUTH_INVALID_REQUEST: /api/auth/* ValidationProblem; errors are keyed by field name
// (empty or too long email/password, oversized codes).
const AUTH_FIELD_COPY: Record<string, string> = {
  Email: "E-posta adresini kontrol et; boş olamaz ve en fazla 256 karakter olabilir.",
  Password: "Parolanı kontrol et; boş olamaz ve en fazla 128 karakter olabilir.",
  NewPassword: "Yeni parolanı kontrol et; boş olamaz ve en fazla 128 karakter olabilir.",
  OldPassword: "Mevcut parolanı kontrol et; boş olamaz ve en fazla 128 karakter olabilir.",
  ResetCode: "Sıfırlama kodu geçersiz görünüyor. E-postadaki bağlantıyı yeniden aç ya da yeni kod iste.",
  TwoFactorCode: "Doğrulama kodunu kontrol et.",
  TwoFactorRecoveryCode: "Kurtarma kodunu kontrol et."
};

export const AUTH_INVALID_REQUEST_COPY =
  "Bilgileri kontrol et; bazı alanlar boş ya da çok uzun.";

export const INVALID_REQUEST_BODY_COPY =
  "İstek okunamadı. Sayfayı yenileyip tekrar dene.";

function getRequestValidationMessages(problem: ProblemBody): string[] | null {
  if (problem.errorCode === "INVALID_REQUEST_BODY") {
    return [INVALID_REQUEST_BODY_COPY];
  }

  if (problem.errorCode !== "AUTH_INVALID_REQUEST") {
    return null;
  }

  const messages = new Set<string>();
  for (const key of Object.keys(problem.errors ?? {})) {
    const copy = AUTH_FIELD_COPY[key];
    if (copy) {
      messages.add(copy);
    }
  }

  return messages.size > 0 ? [...messages] : [AUTH_INVALID_REQUEST_COPY];
}

export const RATE_LIMIT_COPY =
  "Kısa sürede çok fazla deneme yapıldı. Bir dakika bekleyip tekrar dene.";

// Kayıt / şifre sıfırlama gibi Identity ValidationProblem dönen uçlar için.
export function getIdentityErrorMessages(
  status: number,
  body: unknown,
  fallback: string
): string[] {
  if (status === 429) {
    return [RATE_LIMIT_COPY];
  }

  const problem = readProblem(body);
  const requestMessages = getRequestValidationMessages(problem);
  if (requestMessages) {
    return requestMessages;
  }

  const messages = new Set<string>();

  for (const key of Object.keys(problem.errors ?? {})) {
    const copy = IDENTITY_ERROR_COPY[key];
    if (copy) {
      messages.add(copy);
    }
  }

  return messages.size > 0 ? [...messages] : [fallback];
}

export type LoginFailure =
  | { kind: "lockedOut"; message: string }
  | { kind: "notAllowed"; message: string }
  | { kind: "requiresTwoFactor"; message: string }
  | { kind: "invalidCredentials"; message: string }
  | { kind: "rateLimited"; message: string }
  | { kind: "invalidRequest"; message: string }
  | { kind: "unknown"; message: string };

// MapIdentityApi /login 401 gövdesi: Problem(detail = SignInResult.ToString())
// -> "Lockedout" | "NotAllowed" | "RequiresTwoFactor" | "Failed".
export function getLoginFailure(
  status: number,
  body: unknown,
  twoFactorAttempted: boolean
): LoginFailure {
  if (status === 429) {
    return { kind: "rateLimited", message: RATE_LIMIT_COPY };
  }

  if (status === 400) {
    const requestMessages = getRequestValidationMessages(readProblem(body));
    if (requestMessages) {
      return { kind: "invalidRequest", message: requestMessages.join(" ") };
    }
  }

  if (status !== 401) {
    return {
      kind: "unknown",
      message: "Giriş şu anda tamamlanamadı. Biraz sonra tekrar dene."
    };
  }

  const detail = readProblem(body).detail?.toLowerCase() ?? "";

  if (detail === "lockedout") {
    return {
      kind: "lockedOut",
      message:
        "Çok sayıda hatalı deneme nedeniyle hesabın geçici olarak kilitlendi. 15 dakika sonra tekrar dene ya da şifreni sıfırla."
    };
  }

  if (detail === "notallowed") {
    return {
      kind: "notAllowed",
      message:
        "E-posta adresini doğrulaman gerekiyor. Gelen kutundaki doğrulama bağlantısına tıkla ya da yeni bağlantı iste."
    };
  }

  if (detail === "requirestwofactor") {
    return {
      kind: "requiresTwoFactor",
      message: twoFactorAttempted
        ? "Doğrulama kodu hatalı ya da süresi dolmuş. Uygulamadaki güncel kodu ya da bir kurtarma kodunu gir."
        : "Bu hesap iki adımlı doğrulama kullanıyor. Doğrulama uygulamandaki kodu gir."
    };
  }

  return {
    kind: "invalidCredentials",
    message: twoFactorAttempted
      ? "Doğrulama kodu ya da kurtarma kodu hatalı. Kontrol edip tekrar dene."
      : "E-posta ya da parola hatalı. Kontrol edip tekrar dene; hatırlamıyorsan şifreni sıfırlayabilirsin."
  };
}
