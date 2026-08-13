/// <reference lib="deno.window" />
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// Edge Function que inicia el vinculo OAuth del prestador con MercadoPago.
// Devuelve la URL de autorizacion a la que el frontend debe redirigir.
// La URL de callback (mp-oauth-callback) recibe ?code=...&state=<providerId>.
// IMPORTANTE: la app de MercadoPago debe estar creada con el modelo
// "Marketplace" y tener configurado el redirect_uri = mp-oauth-callback.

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

    // Solo prestadores pueden vincular su cuenta
    const { data: profile } = await supabaseClient
      .from('profiles')
      .select('user_type')
      .eq('id', user.id)
      .single()

    if (!profile || profile.user_type !== 'provider') {
      return new Response(JSON.stringify({ error: 'Solo los prestadores pueden vincular su cuenta de pago' }), {
        status: 403,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    const appId = Deno.env.get('MP_APP_ID')
    if (!appId) {
      return new Response(JSON.stringify({ error: 'MP_APP_ID no configurado en el servidor' }), {
        status: 500,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    // redirect_uri debe coincidir EXACTO con el configurado en la app de MP
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const redirectUri = `${supabaseUrl}/functions/v1/mp-oauth-callback`

    // state = providerId (identifica quien vuelve). Sin datos sensibles.
    const state = user.id

    const authUrl =
      `https://auth.mercadopago.com.ar/authorization?client_id=${appId}` +
      `&response_type=code&platform_id=mp&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&state=${state}`

    return new Response(
      JSON.stringify({ auth_url: authUrl }),
      { headers: { ...headers, 'Content-Type': 'application/json' } }
    )
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : 'Error interno del servidor'
    console.error('mp-oauth-link error:', errMsg)
    return new Response(JSON.stringify({ error: errMsg }), {
      status: 500,
      headers: { ...headers, 'Content-Type': 'application/json' },
    })
  }
})