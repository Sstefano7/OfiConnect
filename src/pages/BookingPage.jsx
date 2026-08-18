import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { createPaymentPreference, createCardPayment, calcCommission, calcProviderPayout } from '../services/mercadopago';
import BrandLoader from '../components/BrandLoader';

function ensureMpSdk() {
  return new Promise((resolve, reject) => {
    if (window.MercadoPago) return resolve();
    const script = document.createElement('script');
    script.src = 'https://sdk.mercadopago.com/js/v2';
    script.async = true;
    let settled = false;
    const done = (ok) => {
      if (!settled) {
        settled = true;
        ok ? resolve() : reject(new Error('No se pudo cargar el SDK de Mercado Pago.'));
      }
    };
    script.addEventListener('load', () => done(true));
    script.addEventListener('error', () => done(false));
    document.head.appendChild(script);
  });
}

export default function BookingPage() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  const brickContainerRef = useRef(null);
  const brickControllerRef = useRef(null);

  const publicKey = import.meta.env.VITE_MP_PUBLIC_KEY;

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

  // Montar el PaymentBrick (tarjeta + Pagar con Mercado Pago) cuando el booking está listo y pendiente de pago
  useEffect(() => {
    const buildBrick = async () => {
      if (!booking || booking.status !== 'pending_payment') return;
      if (!publicKey) {
        setError('Configuración de pago incompleta. Contactá a soporte para completar el pago.');
        return;
      }

      try {
        await ensureMpSdk();
      } catch (err) {
        console.error('Error cargando SDK de MercadoPago:', err);
        setError('No se pudo cargar el SDK de Mercado Pago. Reintentá en unos segundos.');
        return;
      }

      try {
        const { preferenceId } = await createPaymentPreference({ bookingId: booking.id });
        if (!preferenceId) {
          throw new Error('No se pudo crear la preferencia de pago.');
        }

        const mp = new window.MercadoPago(publicKey);
        const bricksBuilder = mp.bricks();

        if (brickControllerRef.current) {
          try { await brickControllerRef.current.unmount(); } catch { }
        }

        const controller = await bricksBuilder.create('payment', 'payment-brick', {
          initialization: {
            amount: Number(booking.agreed_amount),
            preferenceId,
            payer: { email: user?.email },
          },
          callbacks: {
            onReady: () => { },
            onSubmit: async ({ selectedPaymentMethod, formData }) => {
              if (selectedPaymentMethod === 'credit_card' || selectedPaymentMethod === 'debit_card') {
                setSubmitting(true);
                setError('');
                try {
                  const result = await createCardPayment({ bookingId: booking.id, cardData: formData });
                  if (result?.status === 'approved') {
                    setSuccess(true);
                  } else if (result?.status === 'pending' || result?.status === 'in_process') {
                    navigate(`/payment-result?status=pending&booking=${booking.id}`);
                  } else {
                    navigate(`/payment-result?status=failure&booking=${booking.id}`);
                  }
                } catch (err) {
                  console.error('Error procesando pago:', err);
                  setError(err.message || 'Error al procesar el pago. Intentá de nuevo.');
                } finally {
                  setSubmitting(false);
                }
              }
              // 'wallet_purchase' redirige a Mercado Pago; el usuario vuelve vía back_urls a /payment-result.
            },
            onError: (err) => {
              console.error('Brick error:', err);
              setError('Hubo un error en el formulario de pago.');
            },
          },
          customization: {
            paymentMethods: {
              creditCard: 'all',
              debitCard: 'all',
              mercadoPago: 'all',
            },
            visual: {
              style: {
                theme: 'default',
              },
            },
          },
        });

        brickControllerRef.current = controller;
      } catch (err) {
        console.error('Error building brick:', err);
        setError('No se pudo inicializar el pago. Recargá la página e intentá de nuevo.');
      }
    };

    buildBrick();

    return () => {
      if (brickControllerRef.current) {
        brickControllerRef.current.unmount().catch(() => { });
        brickControllerRef.current = null;
      }
    };
  }, [booking?.id, booking?.status, retryKey]);

  if (loading) {
    return <BrandLoader />;
  }

  if (error && !booking) {
    return (
      <div className="empty-state">
        <span className="empty-icon">⚠️</span>
        <h3>Reserva no encontrada</h3>
        <p>{error}</p>
        <button className="btn btn-primary mt-lg" onClick={() => navigate('/chat')}>Volver a Mis Chats</button>
      </div>
    );
  }

  if (!booking) return null;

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
          🔒 El pago se procesa de forma segura con Mercado Pago y se acredita
          directamente al prestador, descontando la comisión de OfiConnect.
        </div>
      </div>

      {error && (
        <>
          <div className="error-alert" style={{ marginBottom: 'var(--space-lg)' }}>
            <span>⚠️</span><span>{error}</span>
          </div>
          {booking?.status === 'pending_payment' && !submitting && (
            <button className="btn btn-secondary btn-block" style={{ marginBottom: 'var(--space-lg)' }} onClick={() => setRetryKey(k => k + 1)}>
              🔄 Reintentar
            </button>
          )}
        </>
      )}

      {success ? (
        <div className="success-alert" style={{ marginBottom: 'var(--space-lg)', padding: '20px', textAlign: 'center' }}>
          <div style={{ fontSize: '2.5rem', marginBottom: '8px' }}>✅</div>
          <strong>¡Pago aprobado!</strong>
          <p style={{ marginTop: 8, color: 'var(--text-secondary)' }}>
            El pago se acreditó y el prestador ya recibió su parte, menos la comisión de OfiConnect.
          </p>
          <button className="btn btn-primary btn-lg" style={{ marginTop: 'var(--space-lg)' }} onClick={() => navigate('/chat')}>
            Volver a Mis Chats
          </button>
        </div>
      ) : booking.status === 'pending_payment' ? (
        <>
          <div id="payment-brick" ref={brickContainerRef} />
          {submitting && (
            <div style={{ textAlign: 'center', marginTop: 'var(--space-lg)' }}>
              <span className="spinner" style={{ width: 24, height: 24, borderWidth: 3 }} />
              <p style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem', marginTop: 8 }}>Procesando pago…</p>
            </div>
          )}
        </>
      ) : (
        <button className="btn btn-secondary btn-lg btn-block" disabled>
          El pago ya fue procesado
        </button>
      )}
    </div>
  );
}