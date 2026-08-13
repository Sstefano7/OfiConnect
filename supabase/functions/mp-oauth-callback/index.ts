/// <reference lib="deno.window" />
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// Callback OAuth de MercadoPago.
// MP redirige aqui con ?code=...&state=<providerId> tras que el prestador
// autorizo. NO trae sesion de la app: usamos service_role para guardar.
// Intercambiamos el code por access_token/refresh_token del prestador.

const ALLOWED_ORIGINS = [
  Deno.env.get('ORIGIN_URL') || 'https://oficonnect.vercel.app',
  'http://localhost:5173',
  'http://localhost:4173',
]

function getOrigin(req: Request): string {
  const origin = req.headers.get('origin') || ''
  return ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]
}

serve(async (req) => {
  const origin = getOrigin(req)
  const headers = corsHeaders(origin)

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers })
  }

  try {
    const url = new URL(req.url)
    const code = url.searchParams.get('code')
    const state = url.searchParams.get('state') // providerId

    const appId = Deno.env.get('MP_APP_ID')
    const secretKey = Deno.env.get('MP_SECRET_KEY')
    if (!appId || !secretKey) {
      return renderResult(headers, 'Configuración de MercadoPago incompleta en el servidor.', false)
    }
    if (!code || !state) {
      return renderResult(headers, 'Faltan parámetros de autorización (code/state).', false)
    }

    // redirect_uri debe coincidir EXACTO con el que se uso en mp-oauth-link
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const redirectUri = `${supabaseUrl}/functions/v1/mp-oauth-callback`

    // Intercambiar code por tokens
    const tokenRes = await fetch('https://api.mercadopago.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: appId,
        client_secret: secretKey,
        code,
        redirect_uri: redirectUri,
      }),
    })

    if (!tokenRes.ok) {
      const err = await tokenRes.json().catch(() => ({}))
      console.error('MP oauth token error:', err)
      return renderResult(headers, 'MercadoPago rechazó la autorización.', false)
    }

    const tokenData = await tokenRes.json()
    // { access_token, public_key, refresh_token, live_mode, user_id, token_type, expires_in }

    if (!tokenData.access_token || !tokenData.user_id) {
      return renderResult(headers, 'Respuesta de MercadoPago inválida.', false)
    }

    // Obtener el email del prestador (para mostrar en el dashboard)
    let mpEmail: string | null = null
    try {
      const meRes = await fetch('https://api.mercadopago.com/users/me', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      })
      if (meRes.ok) {
        const me = await meRes.json()
        mpEmail = me.email || null
      }
    } catch (err) {
      console.warn('users/me fallback sin email:', err)
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    )

    // Verificar que el provider existe y es provider
    const { data: provider } = await supabaseAdmin
      .from('providers')
      .select('id')
      .eq('id', state)
      .single()

    if (!provider) {
      return renderResult(headers, 'El usuario no es un prestador registrado.', false)
    }

    const expiresAt = new Date(Date.now() + (tokenData.expires_in || 15552000) * 1000).toISOString()

    const { error: upsertError } = await supabaseAdmin
      .from('mp_links')
      .upsert({
        provider_id: state,
        mp_user_id: String(tokenData.user_id),
        mp_email: mpEmail,
        access_token: tokenData.access_token,
        refresh_token: tokenData.refresh_token || '',
        token_type: tokenData.token_type || 'bearer',
        expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      })

    if (upsertError) {
      console.error('mp_links upsert error:', upsertError)
      return renderResult(headers, 'No se pudo guardar la vinculación.', false)
    }

    return renderResult(headers, 'Tu cuenta de MercadoPago se vinculó correctamente.', true)
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : 'Error interno del servidor'
    console.error('mp-oauth-callback error:', errMsg)
    return renderResult(headers, 'Error interno al procesar la autorización.', false)
  }
})

function corsHeaders(origin: string) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  }
}

function renderResult(headers: Record<string, string>, message: string, ok: boolean) {
  const color = ok ? '#2ECC71' : '#FF6B35'
  const emoji = ok ? '✅' : '⚠️'
  const dashboardUrl = `${ALLOWED_ORIGINS[0]}/provider-dashboard`
  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>OfiConnect - MercadoPago</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #0a0a0a; color: #f5f5f5; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; }
    .card { max-width: 420px; padding: 40px; text-align: center; background: #141414; border: 1px solid #2a2a2a; border-radius: 16px; }
    .emoji { font-size: 3rem; }
    h1 { color: ${color}; font-size: 1.3rem; margin: 16px 0 8px; }
    p { color: #aaa; font-size: 0.95rem; line-height: 1.5; }
    a { color: ${color}; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <div class="emoji">${emoji}</div>
    <h1>${ok ? 'Vinculación exitosa' : 'Vinculación fallida'}</h1>
    <p>${message}</p>
    <p>Volvé a tu <a href="${dashboardUrl}">panel de prestador</a>.</p>
  </div>
</body>
</html>`

  return new Response(html, {
    status: ok ? 200 : 400,
    headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' },
  })
}