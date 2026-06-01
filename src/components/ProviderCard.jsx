import { memo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import VerificationBadge from './VerificationBadge';

function renderStars(rating) {
  const full = Math.floor(rating);
  const half = rating % 1 >= 0.5;
  let stars = '';
  for (let i = 0; i < full; i++) stars += '★';
  if (half) stars += '★';
  for (let i = stars.length; i < 5; i++) stars += '☆';
  return stars;
}

function ProviderCard({ provider }) {
  const navigate = useNavigate();

  const initials = provider.full_name
    .split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase();

  const handleCardClick = useCallback(() => navigate(`/provider/${provider.id}`), [provider.id, navigate]);
  const handleChatClick = useCallback((e) => { e.stopPropagation(); navigate(`/chat/${provider.id}`); }, [provider.id, navigate]);
  const handleProfileClick = useCallback((e) => { e.stopPropagation(); navigate(`/provider/${provider.id}`); }, [provider.id, navigate]);

  return (
    <div
      className="provider-card"
      onClick={handleCardClick}
      style={{ borderColor: `${provider.color}30` }}
    >
      <div className="provider-card-header" style={{ background: `linear-gradient(135deg, ${provider.color}40, ${provider.color}15)` }}>
        <div className="provider-card-bg">
          <div className="bg-shapes">
            <div style={{
              position: 'absolute',
              width: 150,
              height: 150,
              borderRadius: '50%',
              background: provider.color,
              opacity: 0.15,
              top: -30,
              right: -30,
            }}></div>
            <div style={{
              position: 'absolute',
              width: 100,
              height: 100,
              borderRadius: '50%',
              background: provider.color,
              opacity: 0.1,
              bottom: -20,
              left: -20,
            }}></div>
          </div>
        </div>
        <div className="provider-card-avatar" style={{ background: `linear-gradient(135deg, ${provider.color}, ${provider.color}aa)` }}>
          {provider.avatar_url ? (
            <img src={provider.avatar_url} alt={provider.full_name} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
          ) : (
            initials
          )}
        </div>
        <span className={`provider-card-badge ${provider.is_available ? 'available' : 'unavailable'}`}>
          {provider.is_available ? '● Disponible' : '● Ocupado'}
        </span>
        {(provider.verification_status === 'verified' || provider.matriculation_status === 'matriculated') && (
          <span style={{ position: 'absolute', top: 8, left: 8 }}>
            <VerificationBadge
              verificationStatus={provider.verification_status}
              matriculationStatus={provider.matriculation_status}
              showLabel={false}
            />
          </span>
        )}
        <span className="provider-card-category-tag">
          {provider.category_name}
        </span>
      </div>
      <div className="provider-card-body">
        <h3 className="provider-card-name">{provider.full_name}</h3>
        <p className="provider-card-profession">{provider.category_name} • {provider.experience_years} años exp.</p>
        <div className="provider-card-meta">
          <div className="provider-card-rating">
            <span className="stars">{renderStars(provider.rating)}</span>
            <span style={{ fontWeight: 700 }}>{provider.rating}</span>
            <span className="count">({provider.review_count})</span>
          </div>
          <div className="provider-card-distance">
            📍 {provider.distance} km
          </div>
        </div>
      </div>
      <div className="provider-card-footer">
        <button
          className="btn btn-primary btn-sm"
          style={{ flex: 1 }}
          onClick={handleChatClick}
        >
          💬 Contactar
        </button>
        <button
          className="btn btn-secondary btn-sm"
          style={{ flex: 1 }}
          onClick={handleProfileClick}
        >
          Ver perfil
        </button>
      </div>
    </div>
  );
}

export default memo(ProviderCard);
