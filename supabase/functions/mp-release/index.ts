/// <reference lib="deno.window" />
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// Libera los fondos retenidos (escrow) de un Advanced Payment hacia el
// prestador. Se invoca cuando el CLIENTE confirma que el trabajo terminó.
// Endpoint MP: POST /v1/advanced_payments/{id}/disburses
//   body: { release_date: <ISO 8601> }  → libera YA
// Requiere que el booking esté en un estado previo a la liberación
// (completed_by_provider o completed_by_client).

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

    const { bookingId } = await req.json()
    if (!bookingId) {
      return new Response(JSON.stringify({ error: 'bookingId requerido' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    const { data: booking, error: bookingError } = await supabaseClient
      .from('bookings')
      .select('id, status, mp_advanced_payment_id, client_id, provider_id, released_at')
      .eq('id', bookingId)
      .single()

    if (bookingError || !booking) {
      return new Response(JSON.stringify({ error: 'Reserva no encontrada.' }), {
        status: 404,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    // Solo el cliente puede liberar el escrow
    if (booking.client_id !== user.id) {
      return new Response(JSON.stringify({ error: 'Solo el cliente puede liberar el pago.' }), {
        status: 403,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    if (booking.released_at) {
      return new Response(JSON.stringify({ error: 'Este pago ya fue liberado.' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    if (booking.status !== 'completed_by_provider' && booking.status !== 'completed_by_client') {
      return new Response(JSON.stringify({ error: 'El trabajo aún no está confirmado para liberar el pago.' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    const advancedPaymentId = booking.mp_advanced_payment_id
    if (!advancedPaymentId) {
      return new Response(JSON.stringify({ error: 'Este pago no tiene un advanced payment asociado.' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    const accessToken = Deno.env.get('MP_ACCESS_TOKEN')
    if (!accessToken) {
      return new Response(JSON.stringify({ error: 'Configuración de pagos incompleta.' }), {
        status: 500,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    const releaseDate = new Date().toISOString()

    const mpRes = await fetch(`https://api.mercadopago.com/v1/advanced_payments/${advancedPaymentId}/disburses`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ release_date: releaseDate }),
    })

    if (!mpRes.ok) {
      const err = await mpRes.json().catch(() => ({}))
      console.error('MP release error:', JSON.stringify(err))
      const errMsg = err.message || 'No se pudo liberar el pago en MercadoPago'
      return new Response(JSON.stringify({ error: errMsg }), {
        status: 502,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    // Marcar como liberado
    await supabaseClient
      .from('bookings')
      .update({
        status: 'released',
        released_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', booking.id)

    return new Response(
      JSON.stringify({ success: true, released_at: releaseDate }),
      { headers: { ...headers, 'Content-Type': 'application/json' } }
    )

  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : 'Error interno del servidor'
    console.error('mp-release error:', errMsg)
    return new Response(
      JSON.stringify({ error: errMsg }),
      { status: 500, headers: { ...headers, 'Content-Type': 'application/json' } }
    )
  }
})