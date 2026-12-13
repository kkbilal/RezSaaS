// POST /api/auth/logout (204). Henüz üretilmiş tiplerde olmadığı için düz fetch kullanılır.
// İstek her zaman aynı origin üzerinden /api rewrite'ına gider: CSP connect-src 'self' ve
// same-origin cookie bunu gerektirir.
// Hatalar yutulur: çıkış her durumda giriş ekranına yönlenmelidir.
export async function logout(): Promise<void> {
  try {
    await fetch("/api/auth/logout", {
      credentials: "same-origin",
      method: "POST"
    });
  } catch {
    // Ağ hatası: yönlendirme yine yapılır.
  }
}
