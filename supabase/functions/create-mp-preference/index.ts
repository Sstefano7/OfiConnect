/// <reference lib="deno.window" />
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

const corsHeaders = (origin: string) => ({
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
})

const COMMISSION_RATE = 0.10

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
      .select(`
        id, description, agreed_amount, client_id, status,
        providers:provider_id ( id, profiles ( full_name ) )
      `)
      .eq('id', bookingId)
      .eq('client_id', user.id)
      .eq('status', 'pending_payment')
      .single()

    if (bookingError || !booking) {
      console.error('Booking query error:', bookingError)
      return new Response(
        JSON.stringify({ error: 'Reserva no encontrada, ya pagada, o sin permiso para pagarla.' }),
        { status: 404, headers: { ...headers, 'Content-Type': 'application/json' } }
      )
    }

    const accessToken = Deno.env.get('MP_ACCESS_TOKEN')
    if (!accessToken) {
      return new Response(
        JSON.stringify({ error: 'Configuración de pagos incompleta en el servidor.' }),
        { status: 500, headers: { ...headers, 'Content-Type': 'application/json' } }
      )
    }

    const providerData = Array.isArray(booking.providers)
      ? booking.providers[0]
      : booking.providers
    const providerName = (providerData as any)?.profiles?.full_name || 'Prestador'
    const totalAmount = Number(booking.agreed_amount)
    const commissionAmount = Math.round(totalAmount * COMMISSION_RATE)

    // Save commission amount in the booking
    await supabaseClient
      .from('bookings')
      .update({ commission_amount: commissionAmount })
      .eq('id', booking.id)

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const webhookUrl = `${supabaseUrl}/functions/v1/mp-webhook`

    const mpBody = {
      items: [
        {
          id: booking.id,
          title: `Pago completo - ${providerName}`,
          description: booking.description,
          quantity: 1,
          unit_price: totalAmount,
          currency_id: 'ARS',
        },
      ],
      back_urls: {
        success: `${origin}/payment-result?status=success&booking=${booking.id}`,
        failure: `${origin}/payment-result?status=failure&booking=${booking.id}`,
        pending: `${origin}/payment-result?status=pending&booking=${booking.id}`,
      },
      notification_url: webhookUrl,
      external_reference: booking.id,
      statement_descriptor: 'OfiConnect',
      // NOTA: marketplace_fee NO se envía. Requiere que la app esté configurada
      // como marketplace en MercadoPago; sin eso, la preferencia se crea pero el
      // pago falla al procesarse ("no pudimos" en el checkout). La comisión se
      // registra en commission_amount (DB) y se liquida por otro mecanismo.
    }

    const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(mpBody),
    })

    if (!mpRes.ok) {
      const err = await mpRes.json()
      throw new Error(err.message || 'Error al crear preferencia en MercadoPago')
    }

    const preference = await mpRes.json()

    await supabaseClient
      .from('bookings')
      .update({ mp_preference_id: preference.id })
      .eq('id', booking.id)

    return new Response(
      JSON.stringify({
        id: preference.id,
        init_point: preference.init_point,
        sandbox_init_point: preference.sandbox_init_point,
      }),
      { headers: { ...headers, 'Content-Type': 'application/json' } }
    )

  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : 'Error interno del servidor'
    console.error('Edge Function error:', errMsg)
    return new Response(
      JSON.stringify({ error: errMsg }),
      { status: 500, headers: { ...headers, 'Content-Type': 'application/json' } }
    )
  }
})
