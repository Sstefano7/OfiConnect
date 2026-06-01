import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { createPaymentPreference } from '../services/mercadopago';

export default function BookingPage() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchBooking = async () => {
      if (!bookingId) return;
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from('bookings')
          .select(`
            id, description, agreed_amount, deposit_amount, status,
            client_id,
            providers ( id, phone, profiles(full_name), categories(name) )
          `)
          .eq('id', bookingId)
          .single();

        if (error || !data) {
          setError('No se pudo encontrar este presupuesto o fue cancelado.');
        } else {
          // Si no es el cliente que lo pidió
          if (data.client_id !== user.id) {
            setError('No tenés permiso para ver este presupuesto.');
          } else {
            setBooking(data);
          }
        }
      } catch (err) {
        console.error('Error fetching booking', err);
        setError('Ocurrió un error al cargar el pago.');
      } finally {
        setLoading(false);
      }
    };
    fetchBooking();
  }, [bookingId, user?.id]);

  const handlePayDeposit = async () => {
    if (!booking) return;
    setSubmitting(true);
    setError('');

    try {
      // La Edge Function obtiene los datos del booking desde Supabase.
      // Solo necesitamos pasar el bookingId — el Access Token nunca toca el cliente.
      const preference = await createPaymentPreference({ bookingId: booking.id });

      // Redirigir a MercadoPago (la preference_id ya se guardó en la Edge Function)
      window.location.href = preference.init_point;
    } catch (err) {
      console.error('Error procesando pago:', err);
      setError(err.message || 'Error al conectar con Mercado Pago. Intentá de nuevo.');
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '60px 0' }}>
        <span className="spinner" style={{ width: 40, height: 40, borderWidth: 3 }} />
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="empty-state">
        <span className="empty-icon">⚠️</span>
        <h3>Reserva no encontrada</h3>
        <p>{error}</p>
        <button className="btn btn-primary mt-lg" onClick={() => navigate('/chat')}>Volver a Mis Chats</button>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 600, margin: '0 auto', padding: 'var(--space-lg)' }}>
      {/* Header */}
      <div className="page-header" style={{ border: 'none', padding: '0 0 var(--space-md)' }}>
        <button className="back-btn" onClick={() => navigate(-1)}>←</button>
        <h2>💳 Checkout de Presupuesto</h2>
      </div>

      {/* Provider info */}
      <div className="card" style={{ padding: 'var(--space-lg)', marginBottom: 'var(--space-xl)', display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
        <div style={{
          width: 52, height: 52, borderRadius: '50%',
          background: 'linear-gradient(135deg, var(--orange), var(--orange-dark, #e55a20))',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: 'white', fontWeight: 800, fontSize: '1.2rem', flexShrink: 0
        }}>
          {(booking.providers.profiles?.full_name || 'PR').split(' ').map(n => n[0]).join('').toUpperCase()}
        </div>
        <div>
          <strong style={{ fontSize: '1.05rem' }}>{booking.providers.profiles?.full_name}</strong>
          <p style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem', marginTop: 2 }}>{booking.providers.categories?.name}</p>
        </div>
      </div>

      {/* Checkout Summary */}
      <div className="card" style={{ padding: 'var(--space-xl)', marginBottom: 'var(--space-xl)' }}>
        <h3 style={{ marginBottom: 'var(--space-lg)', color: 'var(--text-primary)' }}>Detalles del Servicio</h3>

        <div style={{ padding: '16px', background: 'var(--background)', borderRadius: '12px', marginBottom: '20px' }}>
          <p style={{ margin: 0, fontSize: '0.95rem', color: 'var(--text-secondary)' }}>
            {booking.description}
          </p>
        </div>

        {/* Breakdown */}
        <div className="payment-breakdown" style={{ marginTop: 'var(--space-xl)' }}>
          <div className="breakdown-row">
            <span>Monto total del trabajo</span>
            <strong>${booking.agreed_amount.toLocaleString('es-AR')}</strong>
          </div>
          <div className="breakdown-row total" style={{ borderTop: '2px dashed var(--border-color)', paddingTop: 'var(--space-md)' }}>
            <span>Seña a pagar ahora (30%)</span>
            <span style={{ color: 'var(--green)' }}>${booking.deposit_amount.toLocaleString('es-AR')}</span>
          </div>
        </div>
      </div>

      {error && (
        <div className="error-alert" style={{ marginBottom: 'var(--space-lg)' }}>
          <span>⚠️</span><span>{error}</span>
        </div>
      )}

      {booking.status === 'pending_payment' ? (
        <button
          onClick={handlePayDeposit}
          disabled={submitting}
          className="btn btn-primary btn-lg btn-block"
          style={{ background: 'var(--green)', padding: '16px', fontSize: '1.1rem', borderColor: 'var(--green)' }}
        >
          {submitting ? (
            <span className="spinner" style={{ width: 24, height: 24, borderWidth: 3 }} />
          ) : (
            '💳 Pagar Seña con Mercado Pago'
          )}
        </button>
      ) : (
        <button className="btn btn-secondary btn-lg btn-block" disabled>
          La seña ya fue pagada / gestionada
        </button>
      )}

      <p style={{ textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.85rem', marginTop: 'var(--space-lg)' }}>
        El dinero se retiene de forma segura hasta que el trabajo es completado (Modalidad Escrow).
      </p>
    </div>
  );
}
