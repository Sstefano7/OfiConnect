/// <reference lib="deno.window" />
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

serve(async (req) => {
  try {
    // Handle Mercado Pago IPN
    // Two patterns:
    //   1. Webhook: POST with JSON body { action, data: { id } }
    //   2. Topic: GET/POST with query params ?topic=payment&id=12345

    const url = new URL(req.url)
    const topic = url.searchParams.get('topic')
    const queryId = url.searchParams.get('id')
    let paymentId = queryId

    // Pattern 1: JSON body from webhook
    if (!paymentId && req.method === 'POST') {
      const body = await req.json().catch(() => ({}))
      if (body.data?.id) {
        paymentId = String(body.data.id)
      } else if (body.action?.includes('payment')) {
        paymentId = body.data?.id
      }
    }

    if (!paymentId) {
      return new Response('ok', { status: 200 })
    }

    // Fetch payment from Mercado Pago API to verify
    const accessToken = Deno.env.get('MP_ACCESS_TOKEN')
    if (!accessToken) {
      console.error('MP_ACCESS_TOKEN not configured')
      return new Response('Config error', { status: 500 })
    }

    const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })

    if (!mpRes.ok) {
      console.error('Failed to fetch payment from MP:', await mpRes.text())
      return new Response('ok', { status: 200 })
    }

    const payment = await mpRes.json()

    // Only process approved payments
    if (payment.status !== 'approved') {
      return new Response('ok', { status: 200 })
    }

    const bookingId = payment.external_reference
    if (!bookingId) {
      return new Response('ok', { status: 200 })
    }

    // Use service role to write to DB (no user session in webhook)
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    )

    const { error: updateError } = await supabaseClient
      .from('bookings')
      .update({
        status: 'paid_escrow',
        mp_payment_id: String(paymentId),
        mp_payment_status: 'approved',
        updated_at: new Date().toISOString(),
      })
      .eq('id', bookingId)
      .eq('status', 'pending_payment')

    if (updateError) {
      console.error('Failed to update booking:', updateError)
      return new Response('ok', { status: 200 })
    }

    console.log(`Booking ${bookingId} confirmed as paid via webhook (payment ${paymentId})`)
    return new Response('ok', { status: 200 })

  } catch (err) {
    console.error('Webhook error:', err)
    return new Response('ok', { status: 200 })
  }
})
