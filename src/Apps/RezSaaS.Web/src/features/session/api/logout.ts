// POST /api/auth/logout (204). Henüz üretilmiş tiplerde olmadığı için düz fetch kullanılır.
// Hatalar yutulur: çıkış her durumda giriş ekranına yönlenmelidir.
export async function logout(): Promise<void> {
  const baseUrl = process.env.NEXT_PUBLIC_REZSAAS_API_BASE_URL ?? "";

  try {
    await fetch(`${baseUrl}/api/auth/logout`, {
      credentials: "same-origin",
      method: "POST"
    });
  } catch {
    // Ağ hatası: yönlendirme yine yapılır.
  }
}
