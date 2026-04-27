import { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import MapView from '../components/MapView';

const STATUS_LABELS = {
  pending_payment:         { label: 'Esperando pago',        color: '#FFD700', icon: '⏳' },
  paid_escrow:             { label: 'Señal pagada',           color: '#2ECC71', icon: '✅' },
  in_progress:             { label: 'En progreso',            color: '#3498DB', icon: '🔧' },
  completed_by_provider:   { label: 'Finalizado por prestador', color: '#9B59B6', icon: '🏁' },
  completed_by_client:     { label: 'Confirmado por cliente',  color: '#2ECC71', icon: '🎉' },
  released:                { label: 'Pago liberado',          color: '#2ECC71', icon: '💸' },
  cancelled:               { label: 'Cancelado',              color: '#FF4757', icon: '❌' },
  disputed:                { label: 'En disputa',             color: '#FF6B35', icon: '⚠️' },
};

export default function PaymentResultPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const status = searchParams.get('status');  // success | failure | pending
  const bookingId = searchParams.get('booking');
  const paymentId = searchParams.get('payment_id');
  const externalRef = searchParams.get('external_reference');

  const [booking, setBooking] = useState(null);
  const [provider, setProvider] = useState(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [liveLocation, setLiveLocation] = useState(null);

  const resolvedBookingId = bookingId || externalRef;

  useEffect(() => {
    if (!resolvedBookingId || !user) { setLoading(false); return; }

    const fetchData = async () => {
      // If payment was successful, update DB
      if (status === 'success' && paymentId) {
        await supabase
          .from('bookings')
          .update({
            status: 'paid_escrow',
            mp_payment_id: paymentId,
            mp_payment_status: 'approved',
          })
          .eq('id', resolvedBookingId);
      }

      const { data, error } = await supabase
        .from('bookings')
        .select(`
          *,
          providers (
            phone,
            realtime_lat,
            realtime_lng,
            is_sharing_location,
            profiles ( full_name, avatar_url ),
            categories ( name )
          )
        `)
        .eq('id', resolvedBookingId)
        .single();

      if (!error && data) {
        setBooking(data);
        setProvider(data.providers);
        if (data.providers?.is_sharing_location) {
          setLiveLocation({
            lat: data.providers.realtime_lat,
            lng: data.providers.realtime_lng,
            label: data.providers.profiles?.full_name,
          });
        }
      }
      setLoading(false);
    };

    fetchData();
  }, [resolvedBookingId, status, paymentId, user]);

  // Realtime: watch provider location changes
  useEffect(() => {
    if (!provider?.profiles) return;
    const channel = supabase
      .channel(`provider_location:${booking?.provider_id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'providers', filter: `id=eq.${booking?.provider_id}` },
        (payload) => {
          const p = payload.new;
          if (p.is_sharing_location) {
            setLiveLocation({ lat: p.realtime_lat, lng: p.realtime_lng, label: provider.profiles?.full_name });
          }
        }
      )
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [booking?.provider_id, provider]);

  const handleConfirmComplete = async () => {
    if (!booking) return;
    setProcessing(true);
    try {
      const newStatus = booking.status === 'completed_by_provider'
        ? 'released'
        : 'completed_by_client';

      await supabase
        .from('bookings')
        .update({ status: newStatus, completed_at: new Date().toISOString() })
        .eq('id', booking.id);

      setBooking(prev => ({ ...prev, status: newStatus }));
    } catch (err) {
      console.error(err);
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '80px 0' }}>
        <span className="spinner" style={{ width: 44, height: 44, borderWidth: 3 }} />
      </div>
    );
  }

  // ── Result banner ──────────────────────────────────────────────────────────
  const isPaid = booking?.status === 'paid_escrow' || status === 'success';
  const isFailed = status === 'failure';
  const isPending = status === 'pending';

  return (
    <div style={{ maxWidth: 640, margin: '0 auto', padding: 'var(--space-lg)' }}>
      {/* Result Banner */}
      <div className="card" style={{
        padding: 'var(--space-xl)',
        marginBottom: 'var(--space-xl)',
        textAlign: 'center',
        background: isPaid
          ? 'linear-gradient(135deg, rgba(46,204,113,0.1), rgba(46,204,113,0.04))'
          : isFailed
            ? 'linear-gradient(135deg, rgba(255,71,87,0.1), rgba(255,71,87,0.04))'
            : 'linear-gradient(135deg, rgba(255,215,0,0.1), rgba(255,215,0,0.04))',
        borderColor: isPaid ? 'rgba(46,204,113,0.3)' : isFailed ? 'rgba(255,71,87,0.3)' : 'rgba(255,215,0,0.3)',
      }}>
        <div style={{ fontSize: '3.5rem', marginBottom: 'var(--space-md)' }}>
          {isPaid ? '✅' : isFailed ? '❌' : '⏳'}
        </div>
        <h2 style={{
          fontSize: '1.5rem', fontWeight: 800, marginBottom: 'var(--space-sm)',
          color: isPaid ? 'var(--green)' : isFailed ? 'var(--red)' : 'var(--yellow)'
        }}>
          {isPaid ? '¡Señal pagada con éxito!'
           : isFailed ? 'El pago no se pudo procesar'
           : 'Pago en revisión'}
        </h2>
        <p style={{ color: 'var(--text-secondary)' }}>
          {isPaid
            ? 'Tu señal quedó retenida de forma segura. El dinero se libera cuando ambas partes confirmen la finalización.'
            : isFailed
              ? 'Podés intentar pagar de nuevo o elegir otro método.'
              : 'El pago está siendo procesado. Te notificaremos cuando se confirme.'}
        </p>
      </div>

      {/* Booking details */}
      {booking && (
        <div className="card" style={{ padding: 'var(--space-xl)', marginBottom: 'var(--space-xl)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-lg)' }}>
            <h3>Detalle de la reserva</h3>
            {(() => {
              const s = STATUS_LABELS[booking.status] || STATUS_LABELS.pending_payment;
              return (
                <span style={{
                  padding: '4px 12px', borderRadius: 20, fontSize: '0.8rem', fontWeight: 600,
                  background: `${s.color}22`, color: s.color, border: `1px solid ${s.color}44`,
                }}>
                  {s.icon} {s.label}
                </span>
              );
            })()}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)', color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Servicio</span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{booking.description}</span>
            </div>
            {booking.scheduled_date && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Fecha</span>
                <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                  {new Date(booking.scheduled_date + 'T00:00:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })}
                </span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Monto total</span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                ${booking.agreed_amount?.toLocaleString('es-AR')}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Señal pagada</span>
              <span style={{ color: 'var(--green)', fontWeight: 700 }}>
                ${booking.deposit_amount?.toLocaleString('es-AR')}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Resto a pagar</span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                ${(booking.agreed_amount - booking.deposit_amount)?.toLocaleString('es-AR')} (efectivo al finalizar)
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Provider info — only revealed after payment */}
      {isPaid && provider && (
        <div className="card" style={{
          padding: 'var(--space-xl)', marginBottom: 'var(--space-xl)',
          background: 'linear-gradient(135deg, rgba(255,107,53,0.08), rgba(255,107,53,0.03))',
          borderColor: 'rgba(255,107,53,0.25)',
        }}>
          <h3 style={{ marginBottom: 'var(--space-md)' }}>👤 Datos del prestador</h3>
          <p style={{ color: 'var(--text-tertiary)', fontSize: '0.82rem', marginBottom: 'var(--space-md)' }}>
            🔒 Esta información se revela únicamente después del pago de la señal.
          </p>

          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)', marginBottom: 'var(--space-lg)' }}>
            <div style={{
              width: 56, height: 56, borderRadius: '50%',
              background: 'linear-gradient(135deg, var(--orange), #e55a20)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'white', fontWeight: 800, fontSize: '1.3rem', flexShrink: 0,
            }}>
              {(provider.profiles?.full_name || '?').split(' ').map(n => n[0]).join('')}
            </div>
            <div>
              <strong style={{ fontSize: '1.1rem' }}>{provider.profiles?.full_name}</strong>
              <p style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>{provider.categories?.name}</p>
            </div>
          </div>

          {provider.phone && (
            <a
              href={`tel:${provider.phone}`}
              className="btn btn-primary btn-block"
              style={{ textDecoration: 'none', textAlign: 'center', display: 'block' }}
            >
              📞 Llamar: {provider.phone}
            </a>
          )}

          {provider.phone && (
            <a
              href={`https://wa.me/${provider.phone?.replace(/\D/g, '')}?text=Hola! Reservé tu servicio en OfiConnect.`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-block"
              style={{ textDecoration: 'none', textAlign: 'center', display: 'block', marginTop: 'var(--space-sm)' }}
            >
              💬 WhatsApp
            </a>
          )}
        </div>
      )}

      {/* Realtime GPS tracking */}
      {isPaid && (
        <div className="card" style={{ padding: 'var(--space-xl)', marginBottom: 'var(--space-xl)' }}>
          <h3 style={{ marginBottom: 'var(--space-md)' }}>📍 Seguimiento en tiempo real</h3>

          {liveLocation ? (
            <>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: 'var(--space-md)' }}>
                El prestador está compartiendo su ubicación en tiempo real.
              </p>
              <MapView
                providers={[]}
                height="280px"
                center={[liveLocation.lat, liveLocation.lng]}
                showUserMarker={false}
                liveMarker={liveLocation}
              />
            </>
          ) : (
            <div style={{ textAlign: 'center', padding: 'var(--space-xl)', color: 'var(--text-tertiary)' }}>
              <span style={{ fontSize: '2.5rem', display: 'block', marginBottom: 8 }}>📡</span>
              <p>El prestador aún no está compartiendo su ubicación.</p>
              <p style={{ fontSize: '0.82rem', marginTop: 4 }}>
                Cuando esté en camino, su posición aparecerá acá en tiempo real.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Confirm completion */}
      {booking && ['paid_escrow', 'in_progress', 'completed_by_provider'].includes(booking.status) && (
        <div className="card" style={{ padding: 'var(--space-xl)', marginBottom: 'var(--space-xl)' }}>
          <h3 style={{ marginBottom: 'var(--space-sm)' }}>🏁 Confirmar finalización</h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: 'var(--space-lg)' }}>
            {booking.status === 'completed_by_provider'
              ? 'El prestador indica que terminó el trabajo. ¿Confirmás que quedaste conforme?'
              : 'Cuando el trabajo esté terminado y estés conforme, confirmá la finalización para liberar el pago al prestador.'}
          </p>
          <button
            className="btn btn-primary btn-block"
            onClick={handleConfirmComplete}
            disabled={processing}
            style={{ background: 'linear-gradient(135deg, var(--green), #27ae60)' }}
          >
            {processing ? '...' : '✅ Confirmar — trabajo finalizado'}
          </button>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', textAlign: 'center', marginTop: 'var(--space-sm)' }}>
            Al confirmar se liberará el pago de la señal al prestador.
          </p>
        </div>
      )}

      {booking?.status === 'released' && (
        <div className="card" style={{ padding: 'var(--space-xl)', textAlign: 'center', marginBottom: 'var(--space-xl)', background: 'rgba(46,204,113,0.06)' }}>
          <span style={{ fontSize: '2.5rem' }}>💸</span>
          <h3 style={{ color: 'var(--green)', marginTop: 'var(--space-sm)' }}>¡Pago liberado!</h3>
          <p style={{ color: 'var(--text-secondary)' }}>El pago fue liberado al prestador. Gracias por usar OfiConnect.</p>
          <button className="btn btn-secondary mt-lg" onClick={() => navigate('/search')}>
            Buscar otro servicio
          </button>
        </div>
      )}

      {/* Failure action */}
      {isFailed && booking && (
        <button
          className="btn btn-primary btn-lg btn-block"
          onClick={() => navigate(`/checkout/${booking.id}`)}
        >
          🔄 Intentar pagar de nuevo
        </button>
      )}

      <button
        className="btn btn-secondary btn-block"
        style={{ marginTop: 'var(--space-md)' }}
        onClick={() => navigate('/')}
      >
        Ir al inicio
      </button>
    </div>
  );
}
