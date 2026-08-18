/// <reference lib="deno.window" />
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// Crea un Advanced Payment (Split de Pagos 1:1 / escrow real).
// El marketplace (OfiConnect) es el collector: cobra el 100% al cliente
// y RETAINE los fondos (money_release_date futura) hasta que el cliente
// confirme el trabajo (ahí mp-release los libera al prestador vía API).
//
// Flujo:
//   - El frontend tokeniza la tarjeta con Checkout Bricks (CardPaymentBrick)
//     usando la PUBLIC_KEY del marketplace.
//   - Llama a esta función con { bookingId, token, paymentMethodId }.
//   - Acá creamos el Advanced Payment con el access_token del MARKETPLACE
//     y un disbursement hacia el prestador (collector_id de mp_links),
//     con application_fee = comisión de OfiConnect.
//
// IMPORTANTE: la app de MP debe estar creada con el modelo "Marketplace"
// y tener el producto Advanced Payments / Split habilitado.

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
    const { bookingId, token, paymentMethodId } = body
    if (!bookingId || !token || !paymentMethodId) {
      return new Response(JSON.stringify({ error: 'Faltan datos del pago (bookingId, token, paymentMethodId)' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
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

    const accessToken = Deno.env.get('MP_ACCESS_TOKEN')
    const appId = Deno.env.get('MP_APP_ID')
    if (!accessToken || !appId) {
      return new Response(
        JSON.stringify({ error: 'Configuración de pagos incompleta en el servidor.' }),
        { status: 500, headers: { ...headers, 'Content-Type': 'application/json' } }
      )
    }

    // ── El prestador debe tener su cuenta MP vinculada (mp_links) ──
    // Usamos service_role porque mp_links no es legible por el cliente.
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    )

    const { data: mpLink, error: linkError } = await supabaseAdmin
      .from('mp_links')
      .select('mp_user_id, access_token')
      .eq('provider_id', booking.provider_id)
      .single()

    if (linkError || !mpLink || !mpLink.mp_user_id) {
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
    const payoutAmount = totalAmount - commissionAmount

    // Guardar comisión calculada
    await supabaseClient
      .from('bookings')
      .update({ commission_amount: commissionAmount })
      .eq('id', booking.id)

    // money_release_date FUTURA => MP retiene los fondos (escrow).
    // Se libera antes cuando el cliente confirma (mp-release).
    const releaseDate = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000) // 1 año
      .toISOString()

    const mpBody = {
      application_id: appId,
      external_reference: booking.id,
      description: `Pago completo - ${providerName}`,
      binary_mode: true,
      capture: true,
      notification_url: `${Deno.env.get('SUPABASE_URL') ?? ''}/functions/v1/mp-webhook`,
      payments: [
        {
          payment_method_id: paymentMethodId,
          token,
          transaction_amount: totalAmount,
          installments: 1,
          description: booking.description,
        },
      ],
      payer: { email: user.email },
      disbursements: [
        {
          collector_id: Number(mpLink.mp_user_id),
          amount: payoutAmount,
          external_reference: booking.id,
          application_fee: commissionAmount,
          money_release_date: releaseDate,
        },
      ],
    }

    const mpRes = await fetch('https://api.mercadopago.com/v1/advanced_payments', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(mpBody),
    })

    const mpResponse = await mpRes.json()

    if (!mpRes.ok) {
      console.error('MP advanced payment error:', JSON.stringify(mpResponse))
      const errMsg = mpResponse.message || mpResponse.error || 'Error al procesar el pago en MercadoPago'
      return new Response(JSON.stringify({ error: errMsg }), {
        status: 502,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    // Guardar el id del advanced payment para la liberación posterior
    await supabaseClient
      .from('bookings')
      .update({
        mp_advanced_payment_id: String(mpResponse.id),
        mp_payment_id: String(mpResponse.payments?.[0]?.id ?? ''),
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