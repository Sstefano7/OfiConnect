import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import StarRating from '../components/StarRating';
import MapView from '../components/MapView';
import VerificationBadge from '../components/VerificationBadge';

export default function ProviderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [newReview, setNewReview] = useState({ rating: 0, comment: '', images: [] });
  const [lightboxImage, setLightboxImage] = useState(null);
  const [providerReviews, setProviderReviews] = useState([]);
  const [showPhone, setShowPhone] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const toastTimerRef = useRef(null);
  const [canReview, setCanReview] = useState(false);
  const [alreadyReviewed, setAlreadyReviewed] = useState(false);
  const [visibleReviews, setVisibleReviews] = useState(10);
  
  const [provider, setProvider] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchProvider = async () => {
      setLoading(true);
      try {
        const [pResult, rResult] = await Promise.all([
          supabase
            .from('providers')
            .select(`
              id, category_id, description, experience_years,
              is_available, rating, review_count, jobs_completed,
              phone, lat, lng, verification_status, matriculation_status,
              profiles (full_name, avatar_url),
              categories (name, color, icon)
            `)
            .eq('id', id)
            .single(),
          supabase
            .from('reviews')
            .select(`
              id, rating, comment, images, created_at,
              profiles (full_name)
            `)
            .eq('provider_id', id)
            .order('created_at', { ascending: false }),
        ]);

        const pData = pResult.data;
        const rData = rResult.data;

        if (pData) {
          setProvider({
            id: pData.id,
            full_name: pData.profiles?.full_name || 'Usuario',
            avatar_url: pData.profiles?.avatar_url,
            category_name: pData.categories?.name || '',
            color: pData.categories?.color || '#333',
            description: pData.description || '',
            experience_years: pData.experience_years,
            is_available: pData.is_available,
            rating: pData.rating,
            review_count: pData.review_count,
            jobs_completed: pData.jobs_completed || 0,
            phone: pData.phone || 'No especificado',
            lat: pData.lat,
            lng: pData.lng,
            verification_status: pData.verification_status || 'unverified',
            matriculation_status: pData.matriculation_status || 'none',
          });
        }

        if (rData) {
          setProviderReviews(rData.map(r => ({
            id: r.id,
            client_name: r.profiles?.full_name || 'Cliente anónimo',
            rating: r.rating,
            comment: r.comment,
            images: r.images || [],
            date: new Date(r.created_at).toLocaleDateString()
          })));
        }

        if (user) {
          const [bookingResult, reviewResult] = await Promise.all([
            supabase
              .from('bookings')
              .select('id')
              .eq('client_id', user.id)
              .eq('provider_id', id)
              .eq('status', 'released')
              .limit(1),
            supabase
              .from('reviews')
              .select('id')
              .eq('client_id', user.id)
              .eq('provider_id', id)
              .limit(1),
          ]);

          setCanReview(bookingResult.data && bookingResult.data.length > 0);
          setAlreadyReviewed(reviewResult.data && reviewResult.data.length > 0);
        }
      } catch (err) {
        console.error('Error cargando perfil:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchProvider();
    setVisibleReviews(10);
  }, [id, user?.id]);

  useEffect(() => {
    return () => clearTimeout(toastTimerRef.current);
  }, []);

  if (loading) {
    return <div style={{ padding: 'var(--space-2xl)', textAlign: 'center' }}>Cargando perfil...</div>;
  }

  if (!provider) {
    return (
      <div className="empty-state">
        <span className="empty-icon">😔</span>
        <h3>Profesional no encontrado</h3>
        <p>No pudimos encontrar este profesional. Puede que ya no esté disponible.</p>
        <button className="btn btn-primary mt-lg" onClick={() => navigate('/search')}>
          Volver a buscar
        </button>
      </div>
    );
  }

  const initials = provider.full_name.split(' ').map(n => n[0]).join('').toUpperCase();

  const handleAddImage = () => {
    if (!user) {
      alert("Debes iniciar sesión para subir fotos");
      return;
    }
    if (newReview.images.length >= 5) return;
    
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      
      const fileExt = file.name.split('.').pop();
      const fileName = `reviews/${provider.id}/${user.id}_${Date.now()}.${fileExt}`;
      
      const { data, error } = await supabase.storage
        .from('oficonnect-media')
        .upload(fileName, file);
        
      if (error) {
        console.error('Error subiendo imagen de reseña:', error);
        alert('Error al subir la imagen');
        return;
      }
      
      const { data: pubData } = supabase.storage
        .from('oficonnect-media')
        .getPublicUrl(fileName);
        
      setNewReview(prev => ({ ...prev, images: [...prev.images, pubData.publicUrl] }));
    };
    input.click();
  };

  const handleRemoveImage = (index) => {
    setNewReview(prev => ({ ...prev, images: prev.images.filter((_, i) => i !== index) }));
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!user) {
      alert("Debes iniciar sesión para dejar una reseña");
      return;
    }
    if (newReview.rating === 0 || !newReview.comment.trim()) return;
    
    try {
      const { data, error } = await supabase.from('reviews').insert([{
        client_id: user.id,
        provider_id: provider.id,
        rating: newReview.rating,
        comment: newReview.comment,
        images: newReview.images
      }]).select(`id, rating, comment, images, created_at, profiles(full_name)`).single();

      if (error) throw error;
      
      const newReviewMapped = {
        id: data.id,
        client_name: data.profiles?.full_name || 'Vos',
        rating: data.rating,
        comment: data.comment,
        images: newReview.images,
        date: new Date(data.created_at).toLocaleDateString()
      };
      
      setProviderReviews(prev => [newReviewMapped, ...prev]);
      setNewReview({ rating: 0, comment: '', images: [] });
      setShowReviewForm(false);
      setShowToast(true);
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setShowToast(false), 3000);
      
      // Update provider rating counts incrementally
      await supabase.from('providers')
        .update({ 
          review_count: provider.review_count + 1,
          rating: ((provider.rating * provider.review_count) + newReview.rating) / (provider.review_count + 1)
        })
        .eq('id', provider.id);
        
    } catch (err) {
      console.error('Error guardando reseña:', err);
      alert("Ocurrió un error al guardar tu reseña");
    }
  };

  return (
    <div className="provider-detail">
      {/* Back button */}
      <div className="page-header" style={{ border: 'none', padding: '0 0 var(--space-md)' }}>
        <button className="back-btn" onClick={() => navigate(-1)}>←</button>
        <h2>Perfil del Profesional</h2>
      </div>

      {/* Header / Cover */}
      <div className="provider-detail-header">
        <div
          className="provider-detail-cover"
          style={{ background: `linear-gradient(135deg, ${provider.color}50, ${provider.color}20)` }}
        >
          <div className="bg-shapes">
            <div style={{
              position: 'absolute', width: 250, height: 250, borderRadius: '50%',
              background: provider.color, opacity: 0.15, top: -60, right: -60,
            }}></div>
            <div style={{
              position: 'absolute', width: 180, height: 180, borderRadius: '50%',
              background: provider.color, opacity: 0.1, bottom: -40, left: -40,
            }}></div>
          </div>
          <div className="provider-detail-avatar" style={{ background: `linear-gradient(135deg, ${provider.color}, ${provider.color}cc)` }}>
            {provider.avatar_url ? (
              <img src={provider.avatar_url} alt={provider.full_name} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
            ) : (
              initials
            )}
          </div>
        </div>

        <div className="provider-detail-info">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <h1 className="provider-detail-name">{provider.full_name}</h1>
            <span className={`provider-card-badge ${provider.is_available ? 'available' : 'unavailable'}`}>
              {provider.is_available ? '● Disponible' : '● Ocupado'}
            </span>
            <VerificationBadge
              verificationStatus={provider.verification_status}
              matriculationStatus={provider.matriculation_status}
              size="md"
            />
          </div>
          <p className="provider-detail-category">{provider.category_name}</p>

          {/* Stats */}
          <div className="provider-detail-stats">
            <div className="stat-box">
              <span className="stat-value" style={{ color: 'var(--yellow)' }}>★ {provider.rating}</span>
              <span className="stat-label">{provider.review_count} reseñas</span>
            </div>
            <div className="stat-box">
              <span className="stat-value" style={{ color: 'var(--orange)' }}>{provider.experience_years}</span>
              <span className="stat-label">años experiencia</span>
            </div>
            <div className="stat-box">
              <span className="stat-value" style={{ color: 'var(--green)' }}>{provider.jobs_completed}</span>
              <span className="stat-label">trabajos</span>
            </div>
          </div>

          {/* Actions */}
          <div className="provider-detail-actions">
            <button className="btn btn-primary btn-lg" style={{ flex: 1 }} onClick={() => navigate(`/chat/${provider.id}`)}>
              💬 Escribir y Pedir Presupuesto
            </button>
            <button className="btn btn-secondary btn-lg" style={{ flex: 1 }} onClick={() => setShowPhone(!showPhone)}>
              📞 {showPhone ? provider.phone : 'Ver teléfono'}
            </button>
          </div>
        </div>
      </div>

      {/* Description */}
      <div className="provider-detail-section">
        <h3>Acerca de</h3>
        <p className="provider-detail-description">{provider.description}</p>
      </div>

      {/* Location Map */}
      <div className="provider-detail-section">
        <h3>📍 Ubicación y Zona de Cobertura</h3>
        <MapView
          providers={[provider]}
          height="250px"
          center={[provider.lat || -34.6037, provider.lng || -58.3816]}
          showUserMarker={false}
        />
      </div>

      {/* Reviews */}
      <div className="provider-detail-section">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-md)' }}>
          <h3>Reseñas ({providerReviews.length})</h3>
          {alreadyReviewed ? (
            <span style={{ fontSize: '0.82rem', color: '#2ecc71', fontWeight: 600 }}>✅ Ya dejaste tu reseña</span>
          ) : canReview ? (
            <button className="btn btn-secondary btn-sm" onClick={() => setShowReviewForm(!showReviewForm)}>
              ✏️ Escribir reseña
            </button>
          ) : (
            <button
              className="btn btn-secondary btn-sm"
              disabled
              title="Solo podés calificar a un prestador con quien completaste una reserva"
              style={{ opacity: 0.5, cursor: 'not-allowed' }}
            >
              ✏️ Escribir reseña
            </button>
          )}
        </div>

        {/* Review Form */}
        {showReviewForm && (
          <form onSubmit={handleSubmitReview} className="review-card" style={{ marginBottom: 'var(--space-lg)' }}>
            <div style={{ marginBottom: 'var(--space-md)' }}>
              <label className="form-label">Tu calificación</label>
              <StarRating rating={newReview.rating} onRate={(r) => setNewReview(prev => ({ ...prev, rating: r }))} size="1.5rem" />
            </div>
            <div className="form-group" style={{ marginBottom: 'var(--space-md)' }}>
              <label className="form-label">Tu comentario</label>
              <textarea
                className="form-input"
                rows={3}
                placeholder="Contá tu experiencia con este profesional..."
                value={newReview.comment}
                onChange={(e) => setNewReview(prev => ({ ...prev, comment: e.target.value }))}
                style={{ resize: 'vertical' }}
              ></textarea>
            </div>

            {/* Image upload area */}
            <div style={{ marginBottom: 'var(--space-md)' }}>
              <label className="form-label">📸 Fotos del trabajo realizado <span style={{ color: 'var(--text-tertiary)', fontWeight: 400 }}>(opcional, máx. 5)</span></label>
              <div style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap', marginTop: 'var(--space-sm)' }}>
                {newReview.images.map((img, index) => (
                  <div key={index} style={{
                    width: 80, height: 80,
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--surface)',
                    border: '1px solid var(--border-color)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    position: 'relative', overflow: 'hidden',
                  }}>
                    {typeof img === 'string' && img.startsWith('http') ? (
                      <img loading="lazy" src={img} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <span style={{ fontSize: '1.2rem' }}>🖼️</span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(index)}
                      style={{
                        position: 'absolute', top: -6, right: -6,
                        width: 20, height: 20, borderRadius: '50%',
                        background: 'var(--red)', color: 'white',
                        fontSize: '0.65rem', display: 'flex',
                        alignItems: 'center', justifyContent: 'center',
                        border: '2px solid var(--bg-card)', cursor: 'pointer',
                      }}
                    >✕</button>
                  </div>
                ))}
                {newReview.images.length < 5 && (
                  <button
                    type="button"
                    onClick={handleAddImage}
                    style={{
                      width: 80, height: 80,
                      borderRadius: 'var(--radius-sm)',
                      border: '2px dashed var(--border-color)',
                      background: 'transparent',
                      display: 'flex', flexDirection: 'column',
                      alignItems: 'center', justifyContent: 'center',
                      gap: 2, color: 'var(--text-tertiary)',
                      cursor: 'pointer', transition: 'all 0.2s',
                    }}
                    onMouseOver={(e) => { e.currentTarget.style.borderColor = 'var(--orange)'; e.currentTarget.style.color = 'var(--orange)'; }}
                    onMouseOut={(e) => { e.currentTarget.style.borderColor = 'var(--border-color)'; e.currentTarget.style.color = 'var(--text-tertiary)'; }}
                  >
                    <span style={{ fontSize: '1.3rem' }}>📷</span>
                    <span style={{ fontSize: '0.65rem' }}>Agregar</span>
                  </button>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 'var(--space-sm)' }}>
              <button type="submit" className="btn btn-primary btn-sm" disabled={!newReview.rating || !newReview.comment.trim()}>
                Publicar reseña
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowReviewForm(false)}>
                Cancelar
              </button>
            </div>
          </form>
        )}

        {/* Reviews List */}
        {providerReviews.slice(0, visibleReviews).map(review => (
          <div key={review.id} className="review-card">
            <div className="review-card-header">
              <div className="review-card-user">
                <div className="review-card-avatar" style={{ background: 'var(--orange)', color: 'white' }}>
                  {review.client_name[0]}
                </div>
                <span className="review-card-name">{review.client_name}</span>
              </div>
              <span className="review-card-date">{review.date}</span>
            </div>
            <StarRating rating={review.rating} readonly size="0.9rem" />
            <p className="review-card-comment">{review.comment}</p>
            {review.images && review.images.length > 0 && (
              <div style={{
                display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap',
                marginTop: 'var(--space-md)',
              }}>
                {review.images.map((img, idx) => (
                  <div
                    key={idx}
                    onClick={() => setLightboxImage(img)}
                    style={{
                      width: 90, height: 90,
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--surface)',
                      border: '1px solid var(--border-color)',
                      cursor: 'pointer', overflow: 'hidden',
                      transition: 'all 0.2s',
                    }}
                    onMouseOver={(e) => { e.currentTarget.style.transform = 'scale(1.08)'; e.currentTarget.style.boxShadow = `0 0 15px rgba(255,255,255,0.1)`; }}
                    onMouseOut={(e) => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.boxShadow = 'none'; }}
                  >
                    {typeof img === 'string' && img.startsWith('http') ? (
                      <img loading="lazy" src={img} alt="Trabajo adjunto" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2rem' }}>🖼️</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        {providerReviews.length > visibleReviews && (
          <div style={{ textAlign: 'center', marginTop: 'var(--space-lg)' }}>
            <button className="btn btn-secondary btn-sm" onClick={() => setVisibleReviews(prev => prev + 10)}>
              Ver más reseñas ({providerReviews.length - visibleReviews} restantes)
            </button>
          </div>
        )}
      </div>

      {/* Toast */}
      {showToast && (
        <div className="toast success">
          ✅ ¡Tu reseña se publicó con éxito!
        </div>
      )}

      {/* Lightbox */}
      {lightboxImage && (
        <div className="modal-overlay" onClick={() => setLightboxImage(null)}>
          <div onClick={(e) => e.stopPropagation()} style={{
            background: 'var(--bg-card)', borderRadius: 'var(--radius-xl)',
            padding: 'var(--space-xl)', maxWidth: 400, width: '90%',
            textAlign: 'center', animation: 'slideUp 0.3s ease',
          }}>
            <div style={{
              width: '100%', height: 350,
              borderRadius: 'var(--radius-md)',
              background: 'black',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              marginBottom: 'var(--space-md)', overflow: 'hidden'
            }}>
              {typeof lightboxImage === 'string' && lightboxImage.startsWith('http') ? (
                <img loading="lazy" src={lightboxImage} alt="Trabajo detallado" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
              ) : (
                <span style={{ fontSize: '5rem' }}>🖼️</span>
              )}
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: 'var(--space-md)' }}>
              Foto del trabajo realizado
            </p>
            <button className="btn btn-secondary btn-block" onClick={() => setLightboxImage(null)}>
              Cerrar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
