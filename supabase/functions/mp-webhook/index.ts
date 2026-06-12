/// <reference lib="deno.window" />
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

async function verifySignature(req: Request, body: string): Promise<boolean> {
  const webhookSecret = Deno.env.get('MP_WEBHOOK_SECRET')
  if (!webhookSecret) {
    console.warn('MP_WEBHOOK_SECRET not configured — skipping signature verification')
    return true
  }

  const signatureHeader = req.headers.get('x-signature')
  if (!signatureHeader) {
    console.error('Missing x-signature header')
    return false
  }

  const parts = signatureHeader.split(',')
  let ts = ''
  let v1 = ''

  for (const part of parts) {
    const [key, value] = part.trim().split('=')
    if (key === 'ts') ts = value
    if (key === 'v1') v1 = value
  }

  if (!ts || !v1) {
    console.error('Invalid x-signature format:', signatureHeader)
    return false
  }

  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(webhookSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )

  const dataToSign = ts + '.' + body
  const signatureBytes = await crypto.subtle.sign('HMAC', key, encoder.encode(dataToSign))

  const computed = Array.from(new Uint8Array(signatureBytes))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')

  return computed === v1
}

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
    let rawBody = ''

    // Pattern 1: JSON body from webhook
    if (req.method === 'POST') {
      rawBody = await req.text()
      const body = JSON.parse(rawBody)

      // Verify x-signature
      if (!(await verifySignature(req, rawBody))) {
        console.error('Invalid webhook signature — possible spoofing attempt')
        return new Response('ok', { status: 200 })
      }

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
