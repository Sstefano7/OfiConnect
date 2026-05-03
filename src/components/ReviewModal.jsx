import { useState } from 'react';
import { supabase } from '../lib/supabase';
import StarRating from './StarRating';

const CLIENT_TAGS_POSITIVE = [
  { label: 'Descripción clara', icon: '✅' },
  { label: 'Pago rápido', icon: '💸' },
  { label: 'Trato respetuoso', icon: '🤝' },
  { label: 'Puntual', icon: '⏰' },
];

const CLIENT_TAGS_NEGATIVE = [
  { label: 'No estaba en casa', icon: '🚪' },
  { label: 'Describió mal el problema', icon: '🔀' },
  { label: 'Intentó regatear después', icon: '💬' },
  { label: 'Canceló a último momento', icon: '📵' },
];

const CLIENT_TAGS_SEVERE = [
  { label: 'Acusación falsa', icon: '⚠️' },
  { label: 'Trato agresivo', icon: '😤' },
  { label: 'No cumplió con lo pactado', icon: '❌' },
];

/**
 * ReviewModal — modal de calificación post-servicio
 * Props:
 *   booking: objeto booking completo
 *   isProvider: boolean — determina si el formulario es de prestador (califica cliente) o cliente (califica prestador)
 *   onClose: fn
 *   onSuccess: fn
 */
export default function ReviewModal({ booking, isProvider, onClose, onSuccess }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [selectedTags, setSelectedTags] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const providerName = booking.providers?.profiles?.full_name || booking.provider_name || 'el prestador';
  const clientName = booking.profiles?.full_name || booking.client_name || 'el cliente';
  const targetName = isProvider ? clientName : providerName;

  const toggleTag = (label) => {
    setSelectedTags(prev =>
      prev.includes(label) ? prev.filter(t => t !== label) : [...prev, label]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (rating === 0) { setError('Seleccioná una calificación de 1 a 5 estrellas.'); return; }
    if (!isProvider && !comment.trim()) { setError('Escribí un comentario sobre tu experiencia.'); return; }

    setLoading(true);
    setError('');

    try {
      if (isProvider) {
        // Prestador califica al cliente → client_reviews
        const { error: dbError } = await supabase.from('client_reviews').insert({
          booking_id: booking.id,
          provider_id: booking.provider_id,
          client_id: booking.client_id,
          rating,
          tags: selectedTags,
          comment: comment.trim() || null,
        });
        if (dbError) {
          if (dbError.code === '23505') {
            setError('Ya calificaste a este cliente para esta reserva.');
          } else {
            throw dbError;
          }
          return;
        }
      } else {
        // Cliente califica al prestador → reviews
        const { error: dbError } = await supabase.from('reviews').insert({
          client_id: booking.client_id,
          provider_id: booking.provider_id,
          booking_id: booking.id,
          rating,
          comment: comment.trim(),
          images: JSON.stringify([]),
        });
        if (dbError) {
          if (dbError.code === '23505') {
            setError('Ya calificaste a este prestador para esta reserva.');
          } else {
            throw dbError;
          }
          return;
        }

        // Actualizar rating del prestador incrementalmente
        const { data: provData } = await supabase
          .from('providers')
          .select('rating, review_count')
          .eq('id', booking.provider_id)
          .single();

        if (provData) {
          const newCount = (provData.review_count || 0) + 1;
          const newRating = (((provData.rating || 0) * (provData.review_count || 0)) + rating) / newCount;
          await supabase.from('providers').update({
            rating: Math.round(newRating * 100) / 100,
            review_count: newCount,
          }).eq('id', booking.provider_id);
        }
      }

      onSuccess?.();
    } catch (err) {
      console.error('Error guardando calificación:', err);
      setError('Ocurrió un error al guardar la calificación. Intentá de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      style={{ zIndex: 1100 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: 'var(--bg-card)',
          borderRadius: 'var(--radius-xl)',
          padding: 'var(--space-xl)',
          maxWidth: 480,
          width: '94%',
          maxHeight: '90vh',
          overflowY: 'auto',
          animation: 'slideUp 0.3s ease',
          border: '1px solid var(--border-color)',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 'var(--space-lg)' }}>
          <div>
            <h3 style={{ fontSize: '1.1rem', marginBottom: 4 }}>
              ⭐ Calificar a {targetName}
            </h3>
            <p style={{ color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>
              Reserva #{booking.id?.slice(0, 8)} — {booking.description?.slice(0, 50)}{booking.description?.length > 50 ? '…' : ''}
            </p>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', fontSize: '1.2rem', cursor: 'pointer', padding: '0 4px', flexShrink: 0 }}
          >✕</button>
        </div>

        <form onSubmit={handleSubmit}>
          {/* Rating */}
          <div style={{ marginBottom: 'var(--space-lg)', textAlign: 'center' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: 'var(--space-sm)' }}>
              ¿Cómo fue tu experiencia?
            </label>
            <StarRating rating={rating} onRate={setRating} size="2rem" />
            {rating > 0 && (
              <div style={{ marginTop: 8, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                {['', 'Muy malo', 'Malo', 'Regular', 'Bueno', 'Excelente'][rating]}
              </div>
            )}
          </div>

          {/* Etiquetas predefinidas (solo para prestadores calificando clientes) */}
          {isProvider && (
            <div style={{ marginBottom: 'var(--space-lg)' }}>
              <label className="form-label" style={{ marginBottom: 'var(--space-sm)', display: 'block' }}>
                Etiquetas (opcional)
              </label>

              <div style={{ marginBottom: 8 }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginBottom: 6, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Positivo</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {CLIENT_TAGS_POSITIVE.map(({ label, icon }) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => toggleTag(label)}
                      style={{
                        padding: '4px 10px',
                        borderRadius: 20,
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        border: `1px solid ${selectedTags.includes(label) ? 'rgba(46,204,113,0.5)' : 'var(--border-color)'}`,
                        background: selectedTags.includes(label) ? 'rgba(46,204,113,0.12)' : 'transparent',
                        color: selectedTags.includes(label) ? '#2ecc71' : 'var(--text-secondary)',
                        cursor: 'pointer',
                        transition: 'all 0.15s',
                      }}
                    >
                      {icon} {label}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ marginBottom: 8 }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginBottom: 6, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>A mejorar</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {CLIENT_TAGS_NEGATIVE.map(({ label, icon }) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => toggleTag(label)}
                      style={{
                        padding: '4px 10px',
                        borderRadius: 20,
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        border: `1px solid ${selectedTags.includes(label) ? 'rgba(255,215,0,0.5)' : 'var(--border-color)'}`,
                        background: selectedTags.includes(label) ? 'rgba(255,215,0,0.1)' : 'transparent',
                        color: selectedTags.includes(label) ? '#FFD700' : 'var(--text-secondary)',
                        cursor: 'pointer',
                        transition: 'all 0.15s',
                      }}
                    >
                      {icon} {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginBottom: 6, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Graves</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {CLIENT_TAGS_SEVERE.map(({ label, icon }) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => toggleTag(label)}
                      style={{
                        padding: '4px 10px',
                        borderRadius: 20,
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        border: `1px solid ${selectedTags.includes(label) ? 'rgba(255,71,87,0.5)' : 'var(--border-color)'}`,
                        background: selectedTags.includes(label) ? 'rgba(255,71,87,0.1)' : 'transparent',
                        color: selectedTags.includes(label) ? '#FF4757' : 'var(--text-secondary)',
                        cursor: 'pointer',
                        transition: 'all 0.15s',
                      }}
                    >
                      {icon} {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Comentario */}
          <div className="form-group" style={{ marginBottom: 'var(--space-lg)' }}>
            <label className="form-label">
              Comentario {isProvider ? '(opcional)' : <span style={{ color: 'var(--red)' }}>*</span>}
            </label>
            <textarea
              className="form-input"
              rows={3}
              placeholder={isProvider
                ? 'Contá brevemente tu experiencia con este cliente (opcional)...'
                : 'Contá tu experiencia con este profesional...'}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              style={{ resize: 'vertical' }}
            />
          </div>

          {/* Error */}
          {error && (
            <div className="error-alert" style={{ marginBottom: 'var(--space-md)' }}>
              <span>⚠️</span><span>{error}</span>
            </div>
          )}

          {/* Actions */}
          <div style={{ display: 'flex', gap: 'var(--space-sm)' }}>
            <button
              type="submit"
              className="btn btn-primary"
              style={{ flex: 1 }}
              disabled={loading || rating === 0}
            >
              {loading ? <span className="spinner" style={{ width: 18, height: 18, borderWidth: 2 }} /> : '⭐ Publicar calificación'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={loading}>
              Cancelar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
