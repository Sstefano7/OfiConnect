/// <reference lib="deno.window" />
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// Procesa un pago con TARJETA (Checkout API) en el modelo marketplace:
// el pago se crea en POST /v1/payments con el access_token del PRESTADOR
// y `application_fee` = comisión de OfiConnect. MercadoPago acredita al
// prestador el monto neto y le retiene la comisión a OfiConnect.
//
// El token de la tarjeta lo genera el PaymentBrick en el frontend con la
// public key del integrador (OfiConnect); acá lo enviamos con el token
// del prestador, tal como documenta Mercado Pago para marketplaces.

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

    const body = await req.json()
    const { bookingId, cardData } = body
    const token = cardData?.token
    const paymentMethodId = cardData?.payment_method_id
    const transactionAmount = cardData?.transaction_amount
    const installments = cardData?.installments
    const payer = cardData?.payer

    if (!bookingId || !token || !paymentMethodId || !transactionAmount) {
      return new Response(
        JSON.stringify({ error: 'Faltan datos del pago (bookingId, token, payment_method_id, transaction_amount)' }),
        { status: 400, headers: { ...headers, 'Content-Type': 'application/json' } }
      )
    }

    const { data: booking, error: bookingError } = await supabaseClient
      .from('bookings')
      .select(`
        id, description, agreed_amount, client_id, status, provider_id,
        providers ( id, profiles ( full_name ) )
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

    // El prestador debe tener su cuenta MP vinculada (mp_links).
    // Usamos service_role porque mp_links no es legible por el cliente.
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    )

    const { data: mpLink, error: linkError } = await supabaseAdmin
      .from('mp_links')
      .select('access_token')
      .eq('provider_id', booking.provider_id)
      .single()

    if (linkError || !mpLink || !mpLink.access_token) {
      return new Response(
        JSON.stringify({ error: 'El prestador aún no vinculó su cuenta de MercadoPago para recibir el pago.' }),
        { status: 400, headers: { ...headers, 'Content-Type': 'application/json' } }
      )
    }

    const providerData = Array.isArray(booking.providers)
      ? booking.providers[0]
      : booking.providers
    const providerName = (providerData as any)?.profiles?.full_name || 'Prestador'
    const totalAmount = Number(booking.agreed_amount)
    const commissionAmount = Math.round(totalAmount * COMMISSION_RATE)

    // Guardar comisión calculada
    await supabaseClient
      .from('bookings')
      .update({ commission_amount: commissionAmount })
      .eq('id', booking.id)

    const mpBody = {
      transaction_amount: totalAmount,
      token,
      payment_method_id: paymentMethodId,
      installments: installments || 1,
      payer: {
        email: payer?.email || user.email,
        identification: payer?.identification,
      },
      description: `Pago completo - ${providerName}`,
      external_reference: booking.id,
      notification_url: `${Deno.env.get('SUPABASE_URL') ?? ''}/functions/v1/mp-webhook`,
      application_fee: commissionAmount,
      statement_descriptor: 'OfiConnect',
      binary_mode: true,
    }

    const mpRes = await fetch('https://api.mercadopago.com/v1/payments', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${mpLink.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(mpBody),
    })

    const mpResponse = await mpRes.json()

    if (!mpRes.ok) {
      console.error('MP payment error:', JSON.stringify(mpResponse))
      const errMsg = mpResponse.message || mpResponse.error || 'Error al procesar el pago en MercadoPago'
      return new Response(JSON.stringify({ error: errMsg }), {
        status: 502,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    // Guardar referencia del pago para trazabilidad y futura liberación
    await supabaseClient
      .from('bookings')
      .update({
        mp_payment_id: String(mpResponse.id),
        mp_payment_status: mpResponse.status || 'pending',
      })
      .eq('id', booking.id)

    return new Response(
      JSON.stringify({
        id: mpResponse.id,
        status: mpResponse.status,
        status_detail: mpResponse.status_detail,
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