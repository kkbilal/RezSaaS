# 30 — Üretim Yayın Kontrol Listesi

Bu liste ADR-070 ile bağlayıcıdır. Production ortamında aşağıdaki konfigürasyon eksikse API **açılışta durur** (fail-fast). Secret değerleri repoya, `.env` dosyasına veya loga yazılmaz; secret manager kullanılır.

## 1. Zorunlu API konfigürasyonu

| Anahtar | Değer / not |
|---|---|
| `Security:UnsafeRequestOrigins:AllowedOrigins` | Yalnız https origin'ler. Boşsa tüm state-changing istekler 403 döner. |
| `Identity:PublicWebOrigin` | Web uygulamasının https origin'i. E-posta doğrulama ve şifre sıfırlama linkleri bununla üretilir. |
| `Identity:DeliveryMode` | `Smtp`. `DevelopmentSinkEmailSender` production'da kullanılamaz. |
| SMTP sağlayıcı secret'ları | Secret manager üzerinden; repo/config dosyasında yok. |
| `Identity:RequireConfirmedEmail` | `true` |
| `Identity:MfaEnabled` | `true` (varsayılan; yalnız Development'ta `false`). |
| `Security:ForwardedHeaders:KnownProxies` / `KnownNetworks` | Next.js sunucusunun/proxy'nin IP veya CIDR'ı. Boş bırakılamaz. |
| `Security:ForwardedHeaders:ForwardLimit` | Varsayılan 1; proxy zincirine göre ayarlanır. |

## 2. Web (Next.js) konfigürasyonu

- `REZSAAS_API_BASE_URL`: hem build hem runtime'da set edilir. `NEXT_PUBLIC_REZSAAS_API_BASE_URL` kullanılmaz/desteklenmez (CSP `connect-src 'self'`).
- `REZSAAS_PUBLIC_ORIGIN=https://...`: CSP `upgrade-insecure-requests` için gerekir.
- Next sunucusu, API'ye giden SSR isteklerinde istemci IP'sini `X-Forwarded-For` (ve `X-Forwarded-Proto`) ile iletmelidir; API yalnız `KnownProxies`/`KnownNetworks` içindeki kaynaktan gelen başlığa güvenir. Aksi halde tüm istekler tek IP gibi görünür ve IP bazlı rate limit herkesi birlikte cezalandırır.

## 3. İlk platform admin yolu

1. Token-hash kontrollü bootstrap endpoint'i ile ilk `PlatformAdmin` oluşturulur (yalnız admin yoksa; rate limit + origin guard + audit). Bootstrap token/parola loglanmaz.
2. E-posta doğrulanır (`/e-posta-dogrula` linki).
3. Giriş yapılır, MFA (TOTP) enrollment tamamlanır ve recovery kodları güvenle saklanır.
4. Kritik aksiyonlar (tenant provisioning, membership, abuse kararları) için kısa ömürlü step-up session alınır (`PlatformAdminWithStepUp`).
5. Concierge onboarding: admin tenant'ı owner e-postasıyla (`ownerEmail`) provision eder; owner'ın aktif ve doğrulanmış hesabı olmalıdır.

## 4. Yayın öncesi doğrulama

- Production profilinde API başlıyor (fail-fast listesi geçiyor).
- `Swagger/OpenAPI` production'da kapalı.
- Auth cookie `Secure`, `HttpOnly`, `SameSite=Lax`; çıkış `POST /api/auth/logout` ile cookie'yi temizliyor.
- Tek gerçek e-posta ile doğrulama ve şifre sıfırlama linkleri çalışıyor.
- Backup/restore tatbikatı (`27-backup-restore-tatbikat-runbook.md`) ve incident runbook (`28-genel-incident-runbook.md`) hazır.
- Closure execution ve ödeme/entegrasyon modülleri açık konfigürasyon olmadan kapalı.
