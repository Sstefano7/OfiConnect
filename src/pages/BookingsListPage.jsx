import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import MapView from '../components/MapView';
import ReviewModal from '../components/ReviewModal';
import DisputeModal from '../components/DisputeModal';
import ClientRiskBadge from '../components/ClientRiskBadge';
import BrandLoader from '../components/BrandLoader';
import { releaseBookingPayment } from '../services/mercadopago';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

const STATUS_LABELS = {
  pending_payment:         { label: 'Esperando pago',           color: '#FFD700', icon: '⏳' },
  paid_escrow:             { label: 'Pago retenido (escrow)',   color: '#2ECC71', icon: '🔒' },
  in_progress:             { label: 'En progreso',               color: '#3498DB', icon: '🔧' },
  completed_by_provider:   { label: 'Esperando confirmación',   color: '#9B59B6', icon: '🏁' },
  completed_by_client:     { label: 'Confirmado',                color: '#2ECC71', icon: '🎉' },
  released:                { label: 'Pago liberado',             color: '#2ECC71', icon: '💸' },
  cancelled:               { label: 'Cancelado',                 color: '#FF4757', icon: '❌' },
  disputed:                { label: 'En disputa',                color: '#FF6B35', icon: '⚠️' },
};

const DAYS_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MONTHS_ES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

// ── Helpers de semana ─────────────────────────────────────────────────────────
function getWeekStart(date) {
  const d = new Date(date);
  const day = d.getDay();
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return d;
}

function getWeekDays(weekStart) {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    return d;
  });
}

function toDateStr(date) {
  return date.toISOString().split('T')[0];
}

// ── Vista de Agenda Semanal ───────────────────────────────────────────────────
function AgendaView({ bookings, navigate, isProvider }) {
  const [weekStart, setWeekStart] = useState(() => getWeekStart(new Date()));
  const [selectedBooking, setSelectedBooking] = useState(null);

  const days = getWeekDays(weekStart);
  const today = toDateStr(new Date());

  // Agrupar bookings por día
  const bookingsByDay = {};
  days.forEach(d => { bookingsByDay[toDateStr(d)] = []; });

  bookings.forEach(b => {
    if (b.scheduled_date && bookingsByDay[b.scheduled_date] !== undefined) {
      bookingsByDay[b.scheduled_date].push(b);
    }
  });

  // Reservas sin fecha agendada
  const unscheduled = bookings.filter(b => !b.scheduled_date);

  const prevWeek = () => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() - 7);
    setWeekStart(d);
  };

  const nextWeek = () => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + 7);
    setWeekStart(d);
  };

  const goToday = () => setWeekStart(getWeekStart(new Date()));

  const weekLabel = (() => {
    const end = days[6];
    if (weekStart.getMonth() === end.getMonth()) {
      return `${weekStart.getDate()} – ${end.getDate()} de ${MONTHS_ES[weekStart.getMonth()]} ${weekStart.getFullYear()}`;
    }
    return `${weekStart.getDate()} ${MONTHS_ES[weekStart.getMonth()]} – ${end.getDate()} ${MONTHS_ES[end.getMonth()]} ${end.getFullYear()}`;
  })();

  return (
    <div>
      {/* Header de navegación semanal */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        marginBottom: 'var(--space-lg)', flexWrap: 'wrap', gap: 'var(--space-sm)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
          <button
            className="btn btn-secondary btn-sm"
            onClick={prevWeek}
            style={{ padding: '6px 12px', fontSize: '1rem' }}
          >←</button>
          <button
            className="btn btn-secondary btn-sm"
            onClick={nextWeek}
            style={{ padding: '6px 12px', fontSize: '1rem' }}
          >→</button>
          <button className="btn btn-secondary btn-sm" onClick={goToday}>
            Hoy
          </button>
        </div>
        <span style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
          {weekLabel}
        </span>
      </div>

      {/* Grid semanal */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(7, 1fr)',
        gap: '6px',
        marginBottom: 'var(--space-xl)',
      }}>
        {days.map(day => {
          const dateStr = toDateStr(day);
          const isToday = dateStr === today;
          const dayBookings = bookingsByDay[dateStr] || [];

          return (
            <div key={dateStr} style={{
              minHeight: 90,
              background: isToday ? 'rgba(255,107,53,0.08)' : 'var(--surface)',
              border: `1px solid ${isToday ? 'rgba(255,107,53,0.4)' : 'var(--border-color)'}`,
              borderRadius: 'var(--radius-md)',
              padding: '8px 6px',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}>
              {/* Cabecera del día */}
              <div style={{ textAlign: 'center', marginBottom: 4 }}>
                <div style={{
                  fontSize: '0.7rem',
                  color: isToday ? 'var(--orange)' : 'var(--text-tertiary)',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                }}>
                  {DAYS_ES[day.getDay()]}
                </div>
                <div style={{
                  width: 28, height: 28,
                  borderRadius: '50%',
                  background: isToday ? 'var(--orange)' : 'transparent',
                  color: isToday ? 'white' : 'var(--text-primary)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  margin: '2px auto 0',
                  fontWeight: isToday ? 700 : 500,
                  fontSize: '0.88rem',
                }}>
                  {day.getDate()}
                </div>
              </div>

              {/* Eventos del día */}
              {dayBookings.map(b => {
                const s = STATUS_LABELS[b.status] || STATUS_LABELS.pending_payment;
                const name = isProvider ? b.profiles?.full_name : b.providers?.profiles?.full_name;
                return (
                  <button
                    key={b.id}
                    onClick={() => setSelectedBooking(selectedBooking?.id === b.id ? null : b)}
                    style={{
                      background: `${s.color}22`,
                      border: `1px solid ${s.color}55`,
                      borderLeft: `3px solid ${s.color}`,
                      borderRadius: 4,
                      padding: '4px 6px',
                      fontSize: '0.7rem',
                      color: 'var(--text-primary)',
                      textAlign: 'left',
                      cursor: 'pointer',
                      lineHeight: 1.3,
                      width: '100%',
                      transition: 'all 0.15s',
                    }}
                    title={`${s.icon} ${name || 'Reserva'} — ${b.scheduled_time || ''}`}
                  >
                    <div style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {s.icon} {name || 'Reserva'}
                    </div>
                    {b.scheduled_time && (
                      <div style={{ color: 'var(--text-tertiary)', fontSize: '0.65rem' }}>
                        🕐 {b.scheduled_time.slice(0, 5)}
                      </div>
                    )}
                  </button>
                );
              })}

              {dayBookings.length === 0 && (
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <span style={{ fontSize: '0.65rem', color: 'var(--text-tertiary)', opacity: 0.5 }}>—</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Panel de detalle de la reserva seleccionada */}
      {selectedBooking && (() => {
        const s = STATUS_LABELS[selectedBooking.status] || STATUS_LABELS.pending_payment;
        const name = isProvider ? selectedBooking.profiles?.full_name : selectedBooking.providers?.profiles?.full_name;
        return (
          <div className="card" style={{
            padding: 'var(--space-lg)',
            marginBottom: 'var(--space-xl)',
            borderLeft: `4px solid ${s.color}`,
            animation: 'slideUp 0.2s ease',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 'var(--space-md)' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: '1rem' }}>{name || 'Reserva'}</strong>
                  <span style={{
                    padding: '2px 8px', borderRadius: 20, fontSize: '0.72rem', fontWeight: 600,
                    background: `${s.color}22`, color: s.color, border: `1px solid ${s.color}44`,
                  }}>
                    {s.icon} {s.label}
                  </span>
                </div>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginTop: 4 }}>
                  {selectedBooking.description}
                </p>
              </div>
              <button
                onClick={() => setSelectedBooking(null)}
                style={{
                  background: 'none', border: 'none', color: 'var(--text-tertiary)',
                  fontSize: '1.2rem', cursor: 'pointer', padding: '0 4px', flexShrink: 0,
                }}
              >✕</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 'var(--space-sm)', fontSize: '0.85rem' }}>
              {selectedBooking.scheduled_date && (
                <div style={{ padding: '8px 12px', background: 'var(--background)', borderRadius: 'var(--radius-sm)' }}>
                  <div style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem', marginBottom: 2 }}>Fecha</div>
                  <div style={{ fontWeight: 600 }}>
                    📅 {new Date(selectedBooking.scheduled_date + 'T00:00:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })}
                    {selectedBooking.scheduled_time && ` a las ${selectedBooking.scheduled_time.slice(0, 5)}`}
                  </div>
                </div>
              )}
              {selectedBooking.location_address && (
                <div style={{ padding: '8px 12px', background: 'var(--background)', borderRadius: 'var(--radius-sm)' }}>
                  <div style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem', marginBottom: 2 }}>Dirección</div>
                  <div style={{ fontWeight: 600 }}>📍 {selectedBooking.location_address}</div>
                </div>
              )}
              <div style={{ padding: '8px 12px', background: 'var(--background)', borderRadius: 'var(--radius-sm)' }}>
                <div style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem', marginBottom: 2 }}>Total</div>
                <div style={{ fontWeight: 700, color: 'var(--green)' }}>
                  ${selectedBooking.agreed_amount?.toLocaleString('es-AR')}
                </div>
              </div>
            </div>

            <div style={{ marginTop: 'var(--space-md)', display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
              {!isProvider && selectedBooking.status === 'pending_payment' && (
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => navigate(`/checkout/${selectedBooking.id}`)}
                >
                  💳 Ir al Checkout
                </button>
              )}
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setSelectedBooking(null)}
              >
                Cerrar
              </button>
            </div>
          </div>
        );
      })()}

      {/* Reservas sin fecha */}
      {unscheduled.length > 0 && (
        <div>
          <h4 style={{ fontSize: '0.9rem', color: 'var(--text-tertiary)', marginBottom: 'var(--space-md)', fontWeight: 600 }}>
            📌 Sin fecha agendada ({unscheduled.length})
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
            {unscheduled.map(b => {
              const s = STATUS_LABELS[b.status] || STATUS_LABELS.pending_payment;
              const name = isProvider ? b.profiles?.full_name : b.providers?.profiles?.full_name;
              return (
                <div key={b.id} className="card" style={{
                  padding: 'var(--space-md)',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  borderLeft: `3px solid ${s.color}`,
                  gap: 'var(--space-md)',
                }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>{name || 'Reserva'}</span>
                    <p style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {b.description}
                    </p>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', flexShrink: 0 }}>
                    <span style={{
                      padding: '2px 8px', borderRadius: 20, fontSize: '0.72rem', fontWeight: 600,
                      background: `${s.color}22`, color: s.color,
                    }}>
                      {s.icon} {s.label}
                    </span>
                    {!isProvider && b.status === 'pending_payment' && (
                      <button className="btn btn-primary btn-sm" onClick={() => navigate(`/checkout/${b.id}`)}>
                        💳 Pagar
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {bookings.length === 0 && (
        <div className="empty-state">
          <span className="empty-icon">📅</span>
          <h3>Sin reservas agendadas</h3>
          <p>Cuando tengas turnos confirmados, aparecerán acá.</p>
        </div>
      )}
    </div>
  );
}

// ── Componente de Tracking GPS (para el proveedor) ───────────────────────────
function LocationSharer({ bookingId, providerId }) {
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState('');
  const watchRef = useRef(null);

  const stopSharing = async () => {
    if (watchRef.current) navigator.geolocation.clearWatch(watchRef.current);
    watchRef.current = null;
    setSharing(false);
    await supabase.from('providers').update({ is_sharing_location: false }).eq('id', providerId);
  };

  const startSharing = async () => {
    if (!navigator.geolocation) { setError('Tu navegador no soporta geolocalización'); return; }
    setError('');
    setSharing(true);
    await supabase.from('providers').update({ is_sharing_location: true }).eq('id', providerId);

    watchRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        await supabase.from('providers').update({
          realtime_lat: lat,
          realtime_lng: lng,
          location_updated_at: new Date().toISOString(),
        }).eq('id', providerId);
      },
      (err) => {
        console.error('GPS watch error:', err);
        setError('No se pudo acceder al GPS. Verificá los permisos.');
        setSharing(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
    );
  };

  useEffect(() => () => { if (watchRef.current) navigator.geolocation.clearWatch(watchRef.current); }, []);

  return (
    <div style={{ marginTop: 'var(--space-md)' }}>
      {error && <p style={{ color: 'var(--red)', fontSize: '0.83rem', marginBottom: 8 }}>⚠️ {error}</p>}
      {!sharing ? (
        <button className="btn btn-primary btn-sm" onClick={startSharing}>
          📍 Compartir mi ubicación al cliente
        </button>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
          <span style={{ color: 'var(--green)', fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 8, height: 8, background: 'var(--green)', borderRadius: '50%', display: 'inline-block', animation: 'ping 1s infinite' }} />
            Compartiendo ubicación en tiempo real
          </span>
          <button className="btn btn-secondary btn-sm" onClick={stopSharing}>Detener</button>
        </div>
      )}
    </div>
  );
}

// ── Página principal de reservas ─────────────────────────────────────────────
export default function BookingsListPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const isProvider = user?.user_type === 'provider';
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const [liveLocations, setLiveLocations] = useState({});
  const [view, setView] = useState('list'); // 'list' | 'agenda'

  // Review & Dispute modals
  const [reviewModal, setReviewModal] = useState(null); // booking object or null
  const [disputeModal, setDisputeModal] = useState(null); // booking object or null
  const [reviewedBookings, setReviewedBookings] = useState(new Set()); // IDs ya calificados

  useEffect(() => {
    const fetchBookings = async () => {
      const query = isProvider
        ? supabase
            .from('bookings')
            .select(`*, profiles!bookings_client_id_fkey(full_name, client_rating, client_review_count, dispute_count, risk_level)`)
            .eq('provider_id', user.id)
            .order('created_at', { ascending: false })
        : supabase
            .from('bookings')
            .select(`*, providers(is_sharing_location, realtime_lat, realtime_lng, profiles(full_name), categories(name))`)
            .eq('client_id', user.id)
            .order('created_at', { ascending: false });

      const { data, error } = await query;
      if (!error) setBookings(data || []);
      setLoading(false);
    };
    if (user) fetchBookings();

    // Cargar qué reservas ya fueron calificadas por este usuario
    const fetchReviewed = async () => {
      if (!user) return;
      const table = isProvider ? 'client_reviews' : 'reviews';
      const col = isProvider ? 'provider_id' : 'client_id';
      const { data } = await supabase
        .from(table)
        .select('booking_id')
        .eq(col, user.id)
        .not('booking_id', 'is', null);
      if (data) setReviewedBookings(new Set(data.map(r => r.booking_id)));
    };
    fetchReviewed();
  }, [user, isProvider]);

  // Realtime: watch bookings table
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel('bookings_realtime')
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'bookings',
        filter: isProvider ? `provider_id=eq.${user.id}` : `client_id=eq.${user.id}`,
      }, (payload) => {
        setBookings(prev => prev.map(b => b.id === payload.new.id ? { ...b, ...payload.new } : b));
      })
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [user, isProvider]);

  // Realtime: watch provider location
  useEffect(() => {
    if (isProvider || bookings.length === 0) return;
    const providerIds = [...new Set(bookings.map(b => b.provider_id))];
    const channel = supabase
      .channel('provider_locations')
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'providers',
      }, (payload) => {
        const p = payload.new;
        if (providerIds.includes(p.id) && p.is_sharing_location) {
          setLiveLocations(prev => ({ ...prev, [p.id]: { lat: p.realtime_lat, lng: p.realtime_lng } }));
        }
      })
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [bookings, isProvider]);

  const handleCancelRefund = async (booking) => {
    const confirmed = window.confirm(
      booking.mp_payment_id
        ? '¿Cancelar la reserva? El pago será reembolsado al cliente (menos comisiones de MP).'
        : '¿Cancelar la reserva?'
    );
    if (!confirmed) return;

    setProcessing(booking.id);
    try {
      if (booking.mp_payment_id && booking.mp_payment_status === 'approved') {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error('No hay sesión activa');

        const res = await fetch(`${SUPABASE_URL}/functions/v1/refund-booking`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ bookingId: booking.id }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error al procesar el reembolso');
        alert(data.message || '✅ Reembolso procesado exitosamente');
      } else {
        await supabase.from('bookings')
          .update({ status: 'cancelled', updated_at: new Date().toISOString() })
          .eq('id', booking.id);
      }

      setBookings(prev => prev.map(b => b.id === booking.id ? { ...b, status: 'cancelled' } : b));
    } catch (err) {
      console.error(err);
      alert('Error: ' + err.message);
    } finally {
      setProcessing(null);
    }
  };

  const handleAction = async (bookingId, newStatus, providerId) => {
    setProcessing(bookingId);
    try {
      // Liberar escrow real cuando el cliente confirma la finalización
      if (newStatus === 'released') {
        await releaseBookingPayment({ bookingId });
      } else {
        await supabase.from('bookings')
          .update({ status: newStatus, updated_at: new Date().toISOString() })
          .eq('id', bookingId);
      }

      setBookings(prev => prev.map(b => b.id === bookingId ? { ...b, status: newStatus } : b));
    } catch (err) {
      console.error(err);
      alert('Error: ' + err.message);
    } finally {
      setProcessing(null);
    }
  };

  if (loading) {
    return <BrandLoader />;
  }

  return (
    <div style={{ maxWidth: 780, margin: '0 auto', padding: 'var(--space-lg)' }}>
      {/* Header con toggle de vista */}
      <div className="page-header" style={{ flexWrap: 'wrap', gap: 'var(--space-sm)' }}>
        <h2>📋 Mis Reservas</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', marginLeft: 'auto', flexWrap: 'wrap' }}>
          {/* Toggle Lista / Agenda */}
          <div style={{
            display: 'flex',
            background: 'var(--surface)',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-md)',
            padding: 3,
            gap: 2,
          }}>
            <button
              onClick={() => setView('list')}
              style={{
                padding: '5px 14px',
                borderRadius: 'calc(var(--radius-md) - 2px)',
                border: 'none',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.2s',
                background: view === 'list' ? 'var(--orange)' : 'transparent',
                color: view === 'list' ? 'white' : 'var(--text-tertiary)',
              }}
            >
              ☰ Lista
            </button>
            <button
              onClick={() => setView('agenda')}
              style={{
                padding: '5px 14px',
                borderRadius: 'calc(var(--radius-md) - 2px)',
                border: 'none',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.2s',
                background: view === 'agenda' ? 'var(--orange)' : 'transparent',
                color: view === 'agenda' ? 'white' : 'var(--text-tertiary)',
              }}
            >
              📅 Agenda
            </button>
          </div>
          {!isProvider && (
            <button className="btn btn-secondary btn-sm" onClick={() => navigate('/search')}>
              + Nueva reserva
            </button>
          )}
        </div>
      </div>

      {/* Vista Agenda */}
      {view === 'agenda' && (
        <AgendaView bookings={bookings} navigate={navigate} isProvider={isProvider} />
      )}

      {/* Vista Lista */}
      {view === 'list' && (
        bookings.length === 0 ? (
          <div className="empty-state">
            <span className="empty-icon">📋</span>
            <h3>Sin reservas</h3>
            <p>{isProvider ? 'Cuando un cliente te reserve, aparecerá acá.' : 'Todavía no hiciste ninguna reserva.'}</p>
            {!isProvider && (
              <button className="btn btn-primary mt-lg" onClick={() => navigate('/search')}>
                Buscar profesionales
              </button>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
            {bookings.map(booking => {
              const s = STATUS_LABELS[booking.status] || STATUS_LABELS.pending_payment;
              const isExpanded = expandedId === booking.id;
              const live = liveLocations[booking.provider_id];
              const provName = isProvider
                ? booking.profiles?.full_name
                : booking.providers?.profiles?.full_name;
              const provCategory = isProvider ? 'Cliente' : booking.providers?.categories?.name;
              const isPaid = ['paid_escrow', 'in_progress', 'completed_by_provider', 'completed_by_client', 'released'].includes(booking.status);
              const isReleased = booking.status === 'released';
              const alreadyReviewed = reviewedBookings.has(booking.id);

              // Datos de riesgo del cliente (solo visibles para prestadores)
              const clientProfile = booking.profiles;

              return (
                <div key={booking.id} className="card" style={{ padding: 'var(--space-lg)', cursor: 'pointer' }}>
                  {/* Booking header */}
                  <div
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-md)' }}
                    onClick={() => setExpandedId(isExpanded ? null : booking.id)}
                  >
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', flexWrap: 'wrap', marginBottom: 4 }}>
                        <strong>{provName || (isProvider ? 'Cliente' : 'Prestador')}</strong>
                        <span style={{ color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>• {provCategory}</span>
                        {/* Badge de riesgo del cliente — solo para prestadores */}
                        {isProvider && clientProfile && (
                          <ClientRiskBadge
                            riskLevel={clientProfile.risk_level || 'normal'}
                            clientRating={clientProfile.client_rating}
                            clientReviewCount={clientProfile.client_review_count || 0}
                            disputeCount={clientProfile.dispute_count || 0}
                          />
                        )}
                      </div>
                      <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: 4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                        {booking.description}
                      </p>
                      {(booking.scheduled_date || booking.scheduled_time || booking.location_address) && (
                        <div style={{ marginTop: 'var(--space-sm)', padding: 'var(--space-sm) var(--space-md)', background: 'rgba(255,255,255,0.03)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', display: 'inline-block' }}>
                          {booking.scheduled_date && (
                            <div style={{ color: 'var(--text-primary)', fontSize: '0.85rem', fontWeight: 600, marginBottom: 2 }}>
                              📅 {booking.scheduled_date} {booking.scheduled_time && `a las ${booking.scheduled_time}`}
                            </div>
                          )}
                          {booking.location_address && (
                            <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                              📍 {booking.location_address}
                            </div>
                          )}
                        </div>
                      )}
                      <p style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem', marginTop: 8 }}>
                        Creado el {new Date(booking.created_at).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </p>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 'var(--space-xs)', flexShrink: 0 }}>
                      <span style={{
                        padding: '3px 10px', borderRadius: 20, fontSize: '0.75rem', fontWeight: 600, whiteSpace: 'nowrap',
                        background: `${s.color}22`, color: s.color, border: `1px solid ${s.color}44`,
                      }}>
                        {s.icon} {s.label}
                      </span>
                      <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                        ${booking.agreed_amount?.toLocaleString('es-AR')}
                      </span>
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                        🔒 Escrow 100%
                      </span>
                    </div>
                  </div>

                  {/* Expanded content */}
                  {isExpanded && (
                    <div style={{ marginTop: 'var(--space-lg)', borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-lg)' }}>
                      {/* Realtime GPS tracking (cliente) */}
                      {!isProvider && isPaid && (
                        <div style={{ marginBottom: 'var(--space-lg)' }}>
                          <h4 style={{ marginBottom: 'var(--space-sm)', fontSize: '0.95rem' }}>📍 Ubicación del prestador</h4>
                          {live ? (
                            <MapView
                              providers={[]}
                              height="220px"
                              center={[live.lat, live.lng]}
                              showUserMarker={false}
                              liveMarker={{ lat: live.lat, lng: live.lng, label: provName }}
                            />
                          ) : (
                            <p style={{ color: 'var(--text-tertiary)', fontSize: '0.88rem' }}>
                              El prestador aún no está compartiendo su ubicación. Verás su posición acá cuando esté en camino.
                            </p>
                          )}
                        </div>
                      )}

                      {/* GPS sharing button (proveedor) */}
                      {isProvider && ['paid_escrow', 'in_progress'].includes(booking.status) && (
                        <div style={{ marginBottom: 'var(--space-lg)' }}>
                          <LocationSharer bookingId={booking.id} providerId={user.id} />
                        </div>
                      )}

                      {/* Disputa en curso — countdown */}
                      {booking.status === 'disputed' && (() => {
                        let autoRelease = null;
                        try { const n = JSON.parse(booking.notes); autoRelease = n?.auto_release_at; } catch {}
                        const hoursLeft = autoRelease
                          ? Math.max(0, Math.round((new Date(autoRelease) - new Date()) / 3600000))
                          : null;
                        return (
                          <div style={{
                            marginBottom: 'var(--space-lg)',
                            padding: 'var(--space-md)',
                            background: 'rgba(255,71,87,0.07)',
                            border: '1px solid rgba(255,71,87,0.25)',
                            borderRadius: 'var(--radius-md)',
                          }}>
                            <p style={{ color: '#FF4757', fontWeight: 600, fontSize: '0.9rem', marginBottom: 4 }}>
                              ⏸ Disputa en curso — pago congelado
                            </p>
                            {hoursLeft !== null && (
                              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                                El pago se liberará automáticamente al prestador en aprox. <strong>{hoursLeft}hs</strong> si no hay acuerdo.
                              </p>
                            )}
                            <p style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: 6 }}>
                              ⚖️ OfiConnect no interviene en disputas. Podés resolver el conflicto por los canales legales correspondientes.
                            </p>
                          </div>
                        );
                      })()}

                      {/* Calificación post-servicio */}
                      {isReleased && (
                        <div style={{ marginBottom: 'var(--space-lg)' }}>
                          {alreadyReviewed ? (
                            <div style={{
                              padding: 'var(--space-sm) var(--space-md)',
                              background: 'rgba(46,204,113,0.08)',
                              border: '1px solid rgba(46,204,113,0.2)',
                              borderRadius: 'var(--radius-md)',
                              fontSize: '0.85rem',
                              color: '#2ecc71',
                              fontWeight: 600,
                            }}>
                              ✅ Ya calificaste esta reserva
                            </div>
                          ) : (
                            <button
                              className="btn btn-primary btn-sm"
                              style={{ background: 'linear-gradient(135deg, #FFD700, #f39c12)', color: '#1a1a1a', border: 'none' }}
                              onClick={(e) => { e.stopPropagation(); setReviewModal(booking); }}
                            >
                              ⭐ Calificar {isProvider ? 'al cliente' : 'al prestador'}
                            </button>
                          )}
                        </div>
                      )}

                      {/* Actions */}
                      <div style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
                        {/* Provider actions */}
                        {isProvider && booking.status === 'paid_escrow' && (
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => handleAction(booking.id, 'in_progress', booking.provider_id)}
                            disabled={processing === booking.id}
                          >
                            🔧 Marcar en progreso
                          </button>
                        )}
                        {isProvider && booking.status === 'in_progress' && (
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => handleAction(booking.id, 'completed_by_provider', booking.provider_id)}
                            disabled={processing === booking.id}
                            style={{ background: 'linear-gradient(135deg, #9B59B6, #8e44ad)' }}
                          >
                            🏁 Marcar como terminado
                          </button>
                        )}

                        {/* Client actions */}
                        {!isProvider && booking.status === 'pending_payment' && (
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => navigate(`/checkout/${booking.id}`)}
                          >
                            💳 Pagar señal pendiente
                          </button>
                        )}
                        {!isProvider && ['completed_by_provider'].includes(booking.status) && (
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => handleAction(booking.id, 'released', booking.provider_id)}
                            disabled={processing === booking.id}
                            style={{ background: 'linear-gradient(135deg, var(--green), #27ae60)' }}
                          >
                            ✅ Confirmar finalización
                          </button>
                        )}

                        {/* Cancelar reserva (cliente) */}
                        {!isProvider && (booking.status === 'pending_payment' || (booking.status === 'paid_escrow' && booking.mp_payment_status === 'approved')) && (
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleCancelRefund(booking)}
                            disabled={processing === booking.id}
                            style={{ color: 'var(--red)', borderColor: 'var(--red)' }}
                          >
                            {booking.mp_payment_id ? '↩ Cancelar y reembolsar' : '❌ Cancelar reserva'}
                          </button>
                        )}

                        {/* Dispute — ahora abre modal */}
                        {['paid_escrow', 'in_progress', 'completed_by_provider'].includes(booking.status) && (
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={(e) => { e.stopPropagation(); setDisputeModal(booking); }}
                            disabled={processing === booking.id}
                            style={{ color: 'var(--red)', borderColor: 'var(--red)' }}
                          >
                            ⚠️ Reportar problema
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      )}

      {/* Modal de calificación */}
      {reviewModal && (
        <ReviewModal
          booking={reviewModal}
          isProvider={isProvider}
          onClose={() => setReviewModal(null)}
          onSuccess={() => {
            setReviewedBookings(prev => new Set([...prev, reviewModal.id]));
            setReviewModal(null);
          }}
        />
      )}

      {/* Modal de disputa */}
      {disputeModal && (
        <DisputeModal
          booking={disputeModal}
          onClose={() => setDisputeModal(null)}
          onSuccess={() => {
            setBookings(prev => prev.map(b =>
              b.id === disputeModal.id ? { ...b, status: 'disputed' } : b
            ));
            setDisputeModal(null);
          }}
        />
      )}
    </div>
  );
}
