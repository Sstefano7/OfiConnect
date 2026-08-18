/// <reference lib="deno.window" />
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// Crea una preferencia de Checkout Pro con el access_token del PRESTADOR
// (modelo marketplace): el prestador es el collector y OfiConnect cobra su
// comisión vía `marketplace_fee`, que MercadoPago retiene y reparte solo.
//
// Esta preferencia se usa para la opción "Pagar con Mercado Pago" (billetera)
// del PaymentBrick. Los pagos con tarjeta se procesan por separado en
// `create-mp-payment` (POST /v1/payments con `application_fee`).
//
// Requisitos de Mercado Pago:
//   - App creada con el modelo "Marketplace".
//   - Cada prestador vinculó su cuenta vía OAuth (mp_links.access_token).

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
  const siteOrigin = Deno.env.get('ORIGIN_URL') || 'https://oficonnect.vercel.app'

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
    const { bookingId } = body
    if (!bookingId) {
      return new Response(JSON.stringify({ error: 'Falta el bookingId' }), {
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

    const preferenceBody = {
      items: [
        {
          id: booking.id,
          title: `Servicio de ${providerName}`,
          description: booking.description,
          quantity: 1,
          unit_price: totalAmount,
          currency_id: 'ARS',
        },
      ],
      external_reference: booking.id,
      notification_url: `${Deno.env.get('SUPABASE_URL') ?? ''}/functions/v1/mp-webhook`,
      marketplace_fee: commissionAmount,
      back_urls: {
        success: `${siteOrigin}/payment-result?status=approved&booking=${booking.id}`,
        pending: `${siteOrigin}/payment-result?status=pending&booking=${booking.id}`,
        failure: `${siteOrigin}/payment-result?status=failure&booking=${booking.id}`,
      },
      auto_return: 'approved',
      binary_mode: true,
      statement_descriptor: 'OfiConnect',
    }

    const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${mpLink.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(preferenceBody),
    })

    const mpResponse = await mpRes.json()

    if (!mpRes.ok) {
      console.error('MP preference error:', JSON.stringify(mpResponse))
      const errMsg = mpResponse.message || mpResponse.error || 'Error al crear el pago en MercadoPago'
      return new Response(JSON.stringify({ error: errMsg }), {
        status: 502,
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    return new Response(
      JSON.stringify({ preferenceId: mpResponse.id }),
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