# QA Report — OfiConnect

**Fecha:** 2026-08-12
**URL:** https://oficonnect.vercel.app
**Deploy:** `8zswg6gbv` → `1ne6b9d1d` · **Commit:** `117651e` → `(sw/CSP fix)`

## Resultado global: ✅ APTO PARA PRODUCCIÓN

## Cobertura

### Rutas SPA (11 verificadas, todas 200)
`/` `/search` `/login` `/register` `/provider-dashboard` `/bookings` `/chat` `/admin` `/provider-onboarding` `/privacy` `/manifest.webmanifest`

### Headers de seguridad
- CSP estricto (`script-src 'self' https://challenges.cloudflare.com`) ✅
- HSTS `max-age=63072000; includeSubDomains; preload` ✅
- `X-Frame-Options: DENY` ✅
- `X-Content-Type-Options: nosniff` ✅
- `Referrer-Policy: strict-origin-when-cross-origin` ✅
- `Permissions-Policy: camera=(), microphone=(), geolocation=(self)` ✅
- `Cross-Origin-Opener-Policy` ❌ ausente (no crítico)

### PWA
- Manifest + Service Worker + íconos 192/512 ✅

### Seguridad — teléfono de providers (leak corregido)
- `GET /rest/v1/providers?select=id,phone` como anon → `401` (bloqueado) ✅
- `select=id` como anon → `200` ✅
- Páginas públicas (Home, Search, ProviderDetail) usan solo columnas del GRANT ✅
- Páginas logueadas (Dashboard, Booking, Bookings, PaymentResult) leen `phone`/`*` vía rol `authenticated` (grants intactos) ✅
- Fix: `migrations_sql/006_hide_provider_phone.sql` (REVOKE grant tabla + GRANT columnas + NOTIFY pgrst)

### OAuth Google (corregido)
- Login de punta a punta funcionando ✅
- `redirectTo: window.location.origin` en `loginWithGoogle` ✅
- Site URL de Supabase corregida a `https://oficonnect.vercel.app` (antes `localhost:3000`) ✅
- Dominio `lrnkuvcjxfioqzadxxtc.supabase.co` en pantalla de Google: inherente a Supabase Auth free (cosmético, aceptado)

### Captcha Turnstile (corregido)
- Chunk `TurnstileWidget-J1N9GYS1.js` con site key + polling robusto (500 ms hasta 15 s) ✅
- Script `https://challenges.cloudflare.com/turnstile/v0/api.js` → `200` (82 KB) ✅
- CSP habilita `challenges.cloudflare.com` ✅

### Edge Functions
| Función | Resultado |
|---|---|
| `verify-turnstile` | Token vacío → `400 {success:false}` ✅ |
| `release-disputes` | Sin header → `403` · con `x-cron-secret` → `200 ok` ✅ |
| `mp-webhook` | Fire-and-forget `200`; valida HMAC oficial + ventana de timestamp ✅ |
| `create-mp-preference` | `401` sin token ✅ |
| `refund-booking` | `401` sin token ✅ |
| `is-admin` | `401` sin token ✅ |
| `admin-verify` | `401` sin token ✅ |

## Hallazgos menores (no bloqueantes)
- `cross-origin-opener-policy` ausente.
- `/vite.svg` devuelve el index (fallback SPA de Vercel).
- Branding de Google en pantalla de consentimiento (cosmético, ignorado por decisión).

## Fix PWA/CSP (post-reporte)
- `sw.js` ahora solo intercepta GET same-origin (antes cacheaba/refeteaba toda cross-origin bajo la CSP → errores con Google Fonts y la orquestación de Cloudflare). Caché bump a `oficonnect-v2`.
- CSP `connect-src` ampliado con `fonts.googleapis.com`, `fonts.gstatic.com` y `challenges.cloudflare.com` (necesarios para preconnect y el captcha).
- Deploy: `1ne6b9d1d`.

## Pendientes
- Flujo completo cliente/proveedor: reserva → pago MercadoPago → webhook → `released` → review (requiere datos reales de MP).
- Registro con email + captcha tras el fix del widget.