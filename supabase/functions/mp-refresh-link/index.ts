/// <reference lib="deno.window" />
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// Renueva el access_token de un prestador vinculado a MP cuando esta por
// expirar (los tokens de OAuth de MP duran 6 meses). Se invoca desde el
// frontend (dashboard del prestador) o automaticamente al intentar cobrar.

const ALLOWED_ORIGINS = [
  Deno.env.get('ORIGIN_URL') || 'https://oficonnect.vercel.app',
  'http://localhost:5173',
  'http://localhost:4173',
]

function getOrigin(req: Request): string {
  const origin = req.headers.get('origin') || ''
  return ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]
}

function corsHeaders(origin: string) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  }
}

serve(async (req) => {
  const origin = getOrigin(req)
  const headers = corsHeaders(origin)

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'No autorizado' }), {
        status: 401,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader } } }
    )

    const { data: { user }, error: authError } = await supabaseClient.auth.getUser()
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Sesión inválida' }), {
        status: 401,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    const appId = Deno.env.get('MP_APP_ID')
    const secretKey = Deno.env.get('MP_SECRET_KEY')
    if (!appId || !secretKey) {
      return new Response(JSON.stringify({ error: 'Configuración de MercadoPago incompleta' }), {
        status: 500,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    )

    const { data: link, error: linkError } = await supabaseAdmin
      .from('mp_links')
      .select('*')
      .eq('provider_id', user.id)
      .single()

    if (linkError || !link || !link.refresh_token) {
      return new Response(JSON.stringify({ error: 'No hay cuenta de MercadoPago vinculada' }), {
        status: 404,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    const tokenRes = await fetch('https://api.mercadopago.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: appId,
        client_secret: secretKey,
        refresh_token: link.refresh_token,
      }),
    })

    if (!tokenRes.ok) {
      const err = await tokenRes.json().catch(() => ({}))
      console.error('MP refresh error:', err)
      return new Response(JSON.stringify({ error: err.message || 'No se pudo renovar el token de MercadoPago' }), {
        status: 502,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    const tokenData = await tokenRes.json()
    const expiresAt = new Date(Date.now() + (tokenData.expires_in || 15552000) * 1000).toISOString()

    const { error: updateError } = await supabaseAdmin
      .from('mp_links')
      .update({
        access_token: tokenData.access_token,
        refresh_token: tokenData.refresh_token || link.refresh_token,
        expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      })
      .eq('provider_id', user.id)

    if (updateError) {
      console.error('mp_links update error:', updateError)
      return new Response(JSON.stringify({ error: 'No se pudo actualizar la vinculación' }), {
        status: 500,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    return new Response(
      JSON.stringify({ success: true, expires_at: expiresAt }),
      { headers: { ...headers, 'Content-Type': 'application/json' } }
    )
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : 'Error interno del servidor'
    console.error('mp-refresh-link error:', errMsg)
    return new Response(JSON.stringify({ error: errMsg }), {
      status: 500,
      headers: { ...headers, 'Content-Type': 'application/json' },
    })
  }
})