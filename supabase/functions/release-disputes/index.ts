import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

serve(async (_req) => {
  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    )

    const { data: bookings, error } = await supabase
      .from('bookings')
      .select('id, notes')
      .eq('status', 'disputed')

    if (error) {
      console.error('Error fetching disputed bookings:', error)
      return new Response('ok', { status: 200 })
    }

    if (!bookings || bookings.length === 0) {
      return new Response('ok', { status: 200 })
    }

    const now = new Date().toISOString()
    const toRelease = bookings.filter((b) => {
      try {
        const notes = typeof b.notes === 'string' ? JSON.parse(b.notes) : b.notes
        return notes?.auto_release_at && notes.auto_release_at < now
      } catch {
        return false
      }
    })

    for (const booking of toRelease) {
      const { error: updateError } = await supabase
        .from('bookings')
        .update({
          status: 'released',
          completed_at: now,
          notes: (() => {
            try {
              const notes = typeof booking.notes === 'string' ? JSON.parse(booking.notes) : booking.notes
              notes.auto_released = true
              notes.released_at = now
              return JSON.stringify(notes)
            } catch {
              return booking.notes
            }
          })(),
        })
        .eq('id', booking.id)
        .eq('status', 'disputed')

      if (updateError) {
        console.error(`Error releasing booking ${booking.id}:`, updateError)
      } else {
        console.log(`Auto-released booking ${booking.id} after 72h dispute period`)
      }
    }

    return new Response('ok', { status: 200 })
  } catch (err) {
    console.error('release-disputes error:', err)
    return new Response('ok', { status: 200 })
  }
})
