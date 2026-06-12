import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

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

    // Verify booking exists and user is the client or admin
    const { data: booking, error: bookingError } = await supabaseClient
      .from('bookings')
      .select('id, client_id, mp_payment_id, mp_payment_status, status, agreed_amount')
      .eq('id', bookingId)
      .single()

    if (bookingError || !booking) {
      return new Response(JSON.stringify({ error: 'Reserva no encontrada' }), {
        status: 404,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    const ADMIN_UID = Deno.env.get('ADMIN_UID')
    const isClient = booking.client_id === user.id
    const isAdmin = user.id === ADMIN_UID

    if (!isClient && !isAdmin) {
      return new Response(JSON.stringify({ error: 'No tenés permiso para cancelar esta reserva' }), {
        status: 403,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    // Only allow cancellation if payment was made
    if (!booking.mp_payment_id || booking.mp_payment_status !== 'approved') {
      return new Response(JSON.stringify({ error: 'No hay un pago aprobado para reembolsar' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    if (booking.status !== 'paid_escrow') {
      return new Response(JSON.stringify({ error: 'Esta reserva no se puede cancelar en su estado actual' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    // Process refund via MercadoPago
    const accessToken = Deno.env.get('MP_ACCESS_TOKEN')
    if (!accessToken) {
      return new Response(JSON.stringify({ error: 'Configuración de pagos incompleta' }), {
        status: 500,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    const mpRes = await fetch(
      `https://api.mercadopago.com/v1/payments/${booking.mp_payment_id}/refunds`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    )

    if (!mpRes.ok) {
      const err = await mpRes.json().catch(() => ({}))
      console.error('MP refund error:', err)
      return new Response(JSON.stringify({ error: err.message || 'Error al procesar el reembolso en MercadoPago' }), {
        status: 502,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    // Update booking status to cancelled
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    )

    const { error: updateError } = await supabaseAdmin
      .from('bookings')
      .update({
        status: 'cancelled',
        mp_payment_status: 'refunded',
        updated_at: new Date().toISOString(),
      })
      .eq('id', booking.id)

    if (updateError) {
      console.error('Error updating booking after refund:', updateError)
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: `Reembolso procesado exitosamente. Se devolvieron $${booking.agreed_amount?.toLocaleString('es-AR')} al cliente.`,
      }),
      { headers: { ...headers, 'Content-Type': 'application/json' } }
    )
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : 'Error interno del servidor'
    console.error('refund-booking error:', errMsg)
    return new Response(JSON.stringify({ error: errMsg }), {
      status: 500,
      headers: { ...headers, 'Content-Type': 'application/json' },
    })
  }
})
