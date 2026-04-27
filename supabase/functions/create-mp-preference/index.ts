// @ts-ignore: Deno types — this file runs in Supabase Edge Runtime (Deno), not Node.js
/// <reference lib="deno.window" />
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // 1. Verificar autenticación del usuario
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'No autorizado' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Cliente de Supabase con el JWT del usuario (respeta RLS)
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader } } }
    )

    // Verificar sesión válida
    const { data: { user }, error: authError } = await supabaseClient.auth.getUser()
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Sesión inválida' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // 2. Leer bookingId del body
    const { bookingId } = await req.json()
    if (!bookingId) {
      return new Response(JSON.stringify({ error: 'bookingId requerido' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // 3. Obtener datos de la reserva desde la DB
    //    Solo se puede pagar si: el cliente es el usuario autenticado Y el status es pending_payment
    const { data: booking, error: bookingError } = await supabaseClient
      .from('bookings')
      .select(`
        id, description, deposit_amount, client_id, status,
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
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 4. Crear preferencia en MercadoPago usando el Access Token secreto del servidor
    const accessToken = Deno.env.get('MP_ACCESS_TOKEN')
    if (!accessToken) {
      return new Response(
        JSON.stringify({ error: 'Configuración de pagos incompleta en el servidor.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const origin = req.headers.get('origin') || 'https://oficonnect.vercel.app'
    // providers puede ser objeto o array según el tipo de relación — manejamos ambos casos
    const providerData = Array.isArray(booking.providers)
      ? booking.providers[0]
      : booking.providers
    const providerName = (providerData as any)?.profiles?.full_name || 'Prestador'

    const mpBody = {
      items: [
        {
          id: booking.id,
          title: `Señal - ${providerName}`,
          description: booking.description,
          quantity: 1,
          unit_price: Number(booking.deposit_amount),
          currency_id: 'ARS',
        },
      ],
      back_urls: {
        success: `${origin}/payment-result?status=success&booking=${booking.id}`,
        failure: `${origin}/payment-result?status=failure&booking=${booking.id}`,
        pending: `${origin}/payment-result?status=pending&booking=${booking.id}`,
      },
      external_reference: booking.id,
      statement_descriptor: 'OfiConnect',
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

    // Guardar preference_id en la reserva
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
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : 'Error interno del servidor'
    console.error('Edge Function error:', errMsg)
    return new Response(
      JSON.stringify({ error: errMsg }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
