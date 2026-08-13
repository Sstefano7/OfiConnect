/// <reference lib="deno.window" />
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// MercadoPago official signature algorithm:
//   manifest = "id:<data.id>;request-id:<x-request-id>;ts:<ts>;"
//   v1 = hex(HMAC-SHA256(webhookSecret, manifest))
// where data.id comes as a URL query param, x-request-id from the header,
// and ts from the x-signature header. Pairs with missing values are omitted.
const MAX_SIGNATURE_AGE_MS = 10 * 60 * 1000

function timingSafeEqual(a: string, b: string): boolean {
  const ba = new TextEncoder().encode(a)
  const bb = new TextEncoder().encode(b)
  if (ba.length !== bb.length) return false
  let result = 0
  for (let i = 0; i < ba.length; i++) {
    result |= ba[i] ^ bb[i]
  }
  return result === 0
}

async function hexHmacSha256(secret: string, message: string): Promise<string> {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signatureBytes = await crypto.subtle.sign('HMAC', key, encoder.encode(message))
  return Array.from(new Uint8Array(signatureBytes))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

async function verifySignature(req: Request, url: URL): Promise<boolean> {
  const webhookSecret = Deno.env.get('MP_WEBHOOK_SECRET')
  if (!webhookSecret) {
    console.error('MP_WEBHOOK_SECRET not configured — rejecting webhook (fail closed)')
    return false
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

  const tsMs = Number(ts)
  if (!Number.isFinite(tsMs)) {
    console.error('Invalid x-signature ts:', ts)
    return false
  }
  if (Math.abs(Date.now() - tsMs) > MAX_SIGNATURE_AGE_MS) {
    console.error('x-signature timestamp outside tolerance window:', ts)
    return false
  }

  const dataId = url.searchParams.get('data.id')
  const requestId = req.headers.get('x-request-id')

  const manifestParts: string[] = []
  if (dataId) manifestParts.push(`id:${dataId.toLowerCase()}`)
  if (requestId) manifestParts.push(`request-id:${requestId}`)
  manifestParts.push(`ts:${ts}`)
  const manifest = manifestParts.join(';') + ';'

  const computed = await hexHmacSha256(webhookSecret, manifest)

  return timingSafeEqual(computed, v1.toLowerCase())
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

      // Verify x-signature using MP's official algorithm (query data.id + headers)
      if (!(await verifySignature(req, url))) {
        console.error('Invalid webhook signature — possible spoofing attempt')
        return new Response('ok', { status: 200 })
      }

      // data.id appears both as URL query param and in the JSON body; prefer the query param
      const queryDataId = url.searchParams.get('data.id')
      const bodyDataId = body.data?.id ? String(body.data.id) : undefined
      paymentId = queryDataId ?? bodyDataId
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

    // Advanced Payments (split/escrow) notifican con topic=advanced_payments.
    // Su external_reference está en el advanced payment, no en el pago hijo.
    const isAdvanced = topic === 'advanced_payments'
    const mpRes = await fetch(
      `https://api.mercadopago.com/v1/${isAdvanced ? `advanced_payments/${paymentId}` : `payments/${paymentId}`}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    )

    if (!mpRes.ok) {
      console.error('Failed to fetch resource from MP:', await mpRes.text())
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
        mp_advanced_payment_id: isAdvanced ? String(payment.id) : undefined,
        mp_payment_id: String(isAdvanced ? payment.payments?.[0]?.id ?? paymentId : paymentId),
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
