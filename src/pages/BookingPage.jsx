import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { createPaymentPreference, calcCommission, calcProviderPayout } from '../services/mercadopago';
import BrandLoader from '../components/BrandLoader';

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
            id, description, agreed_amount, status,
            client_id,
            providers ( id, profiles(full_name), categories(name) )
          `)
          .eq('id', bookingId)
          .single();

        if (error || !data) {
          setError('No se pudo encontrar este presupuesto o fue cancelado.');
        } else {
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

  const handlePayFull = async () => {
    if (!booking) return;
    setSubmitting(true);
    setError('');

    try {
      const preference = await createPaymentPreference({ bookingId: booking.id });
      window.location.href = preference.init_point;
    } catch (err) {
      console.error('Error procesando pago:', err);
      setError(err.message || 'Error al conectar con Mercado Pago. Intentá de nuevo.');
      setSubmitting(false);
    }
  };

  if (loading) {
    return <BrandLoader />;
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

  const total = booking.agreed_amount;
  const commission = calcCommission(total);
  const payout = calcProviderPayout(total);

  return (
    <div style={{ maxWidth: 600, margin: '0 auto', padding: 'var(--space-lg)' }}>
      {/* Header */}
      <div className="page-header" style={{ border: 'none', padding: '0 0 var(--space-md)' }}>
        <button className="back-btn" onClick={() => navigate(-1)}>←</button>
        <h2>💳 Checkout</h2>
      </div>

      {/* Provider info */}
      <div className="card" style={{ padding: 'var(--space-lg)', marginBottom: 'var(--space-xl)', display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
        <div style={{
          width: 52, height: 52, borderRadius: '50%',
          background: 'linear-gradient(135deg, var(--orange), #e55a20)',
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
        <h3 style={{ marginBottom: 'var(--space-lg)', color: 'var(--text-primary)' }}>Resumen del Pago</h3>

        <div style={{ padding: '16px', background: 'var(--background)', borderRadius: '12px', marginBottom: '20px' }}>
          <p style={{ margin: 0, fontSize: '0.95rem', color: 'var(--text-secondary)' }}>
            {booking.description}
          </p>
        </div>

        <div style={{ marginTop: 'var(--space-xl)' }}>
          <div className="breakdown-row">
            <span>Total del servicio</span>
            <strong>${total.toLocaleString('es-AR')}</strong>
          </div>
          <div className="breakdown-row" style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
            <span>Comisión OfiConnect (10%)</span>
            <span>−$ {commission.toLocaleString('es-AR')}</span>
          </div>
          <div className="breakdown-row total" style={{ borderTop: '2px dashed var(--border-color)', paddingTop: 'var(--space-md)' }}>
            <span>El prestador recibe</span>
            <span style={{ color: 'var(--green)' }}>$ {payout.toLocaleString('es-AR')}</span>
          </div>
        </div>

        <div style={{
          marginTop: 'var(--space-lg)', padding: '12px 16px',
          background: 'rgba(255,107,53,0.08)', borderRadius: 'var(--radius-md)',
          border: '1px solid rgba(255,107,53,0.2)',
          fontSize: '0.82rem', color: 'var(--text-secondary)',
        }}>
          🔒 El <strong>100% del pago</strong> queda retenido de forma segura en Mercado Pago
          (modalidad escrow). El dinero se libera al prestador cuando vos confirmes
          que el trabajo está completo, menos la comisión de OfiConnect.
        </div>
      </div>

      {error && (
        <div className="error-alert" style={{ marginBottom: 'var(--space-lg)' }}>
          <span>⚠️</span><span>{error}</span>
        </div>
      )}

      {booking.status === 'pending_payment' ? (
        <button
          onClick={handlePayFull}
          disabled={submitting}
          className="btn btn-primary btn-lg btn-block"
          style={{ background: 'linear-gradient(135deg, var(--orange), #e55a20)', padding: '16px', fontSize: '1.1rem', border: 'none' }}
        >
          {submitting ? (
            <span className="spinner" style={{ width: 24, height: 24, borderWidth: 3 }} />
          ) : (
            `💳 Pagar $${total.toLocaleString('es-AR')} con Mercado Pago`
          )}
        </button>
      ) : (
        <button className="btn btn-secondary btn-lg btn-block" disabled>
          El pago ya fue procesado
        </button>
      )}
    </div>
  );
}
