import { useState, useMemo, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { calculateDistance } from '../lib/geo';
import ProviderCard from '../components/ProviderCard';
import MapView from '../components/MapView';
import VerificationBadge from '../components/VerificationBadge';

export default function SearchPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [viewMode, setViewMode] = useState('grid'); // 'grid', 'list', 'map'
  const [searchQuery, setSearchQuery] = useState('');
  const [showAvailableOnly, setShowAvailableOnly] = useState(false);
  const [verificationFilter, setVerificationFilter] = useState('verified'); // 'all' | 'verified' | 'matriculated'
  const [gpsError, setGpsError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [userLocation, setUserLocation] = useState([-34.6037, -58.3816]); // Default: Buenos Aires
  
  const [categories, setCategories] = useState([]);
  const [providers, setProviders] = useState([]);
  const [visibleCount, setVisibleCount] = useState(20);
  const PAGE_SIZE = 20;

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const [catRes, provRes] = await Promise.all([
          supabase.from('categories').select('*'),
          supabase.from('providers').select(`
            id, category_id, description, experience_years,
            is_available, rating, review_count, lat, lng,
            coverage_radius, verification_status, matriculation_status,
            profiles (full_name, avatar_url),
            categories (name, color, icon)
          `)
          .not('description', 'is', null)
          .neq('description', '')
          .not('phone', 'is', null)
          .neq('phone', '')
          .not('category_id', 'is', null)
        ]);

        if (catRes.data) {
          setCategories(catRes.data);
        }

        if (provRes.data) {
          const formatted = provRes.data.map(p => ({
            id: p.id,
            full_name: p.profiles?.full_name || 'Usuario',
            avatar_url: p.profiles?.avatar_url,
            category_id: p.category_id,
            category_name: p.categories?.name || '',
            color: p.categories?.color || '#333',
            description: p.description || '',
            experience_years: p.experience_years,
            is_available: p.is_available,
            rating: p.rating,
            review_count: p.review_count,
            lat: p.lat,
            lng: p.lng,
            coverage_radius: p.coverage_radius || 5,
            verification_status: p.verification_status || 'unverified',
            matriculation_status: p.matriculation_status || 'none',
          }));
          setProviders(formatted);
        }
      } catch (err) {
        console.error('Error fetching search data:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();

    setVisibleCount(20);
    const catId = searchParams.get('category');
    const q = searchParams.get('q');
    if (catId) setSelectedCategory(parseInt(catId));
    if (q) setSearchQuery(q);

    if (!navigator.geolocation) {
      setGpsError(true);
    } else {
      let cancelled = false;
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (cancelled) return;
          setUserLocation([pos.coords.latitude, pos.coords.longitude]);
          setGpsError(false);
        },
        (err) => {
          if (cancelled) return;
          console.warn('GPS error:', err.message);
          setGpsError(true);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
      );
      return () => { cancelled = true; };
    }
  }, [searchParams]);

  const filteredProviders = useMemo(() => {
    let result = [...providers];

    // Filtro de verificación
    if (verificationFilter === 'verified') {
      result = result.filter(p => p.verification_status === 'verified' || p.matriculation_status === 'matriculated');
    } else if (verificationFilter === 'matriculated') {
      result = result.filter(p => p.matriculation_status === 'matriculated');
    }

    if (selectedCategory) {
      result = result.filter(p => p.category_id === selectedCategory);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(p =>
        p.full_name.toLowerCase().includes(q) ||
        p.category_name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    }

    if (showAvailableOnly) {
      result = result.filter(p => p.is_available);
    }

    // Calcular distancia solo para los proveedores ya filtrados
    result = result.map(p => ({
      ...p,
      distance: calculateDistance(userLocation[0], userLocation[1], p.lat, p.lng)
    }));

    // Ordenar: certificados primero, luego verificados, luego por distancia
    result.sort((a, b) => {
      const rankA = a.matriculation_status === 'matriculated' ? 0 : a.verification_status === 'verified' ? 1 : 2;
      const rankB = b.matriculation_status === 'matriculated' ? 0 : b.verification_status === 'verified' ? 1 : 2;
      if (rankA !== rankB) return rankA - rankB;
      const distA = a.distance === '-' ? Infinity : parseFloat(a.distance);
      const distB = b.distance === '-' ? Infinity : parseFloat(b.distance);
      return distA - distB;
    });
    
    return result;
  }, [providers, selectedCategory, searchQuery, showAvailableOnly, userLocation, verificationFilter]);

  return (
    <div className="search-page">
      {/* Search bar */}
      <div style={{ marginBottom: 'var(--space-lg)' }}>
        <div className="search-box">
          <span className="search-icon">🔍</span>
          <input
            id="search-input"
            type="text"
            className="form-input"
            placeholder="Buscar por nombre, oficio o servicio..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* GPS Error */}
      {gpsError && (
        <div className="error-alert" style={{ marginBottom: 'var(--space-lg)' }}>
          <span>📍</span>
          <div>
            <strong>GPS no disponible</strong>
            <p style={{ fontSize: '0.85rem', marginTop: '4px', color: 'var(--text-secondary)' }}>
              Activá la ubicación para ver profesionales cercanos, o buscá por nombre o categoría.
            </p>
          </div>
          <button onClick={() => setGpsError(false)} style={{ opacity: 0.7 }}>✕</button>
        </div>
      )}

      {/* Filtros de verificación */}
      <div style={{ marginBottom: 'var(--space-md)' }}>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', fontWeight: 600, marginRight: 4 }}>Mostrar:</span>
          {[
            { key: 'verified', label: '✅ Verificados', title: 'Prestadores con identidad confirmada' },
            { key: 'matriculated', label: '🎓 Certificados', title: 'Prestadores con certificación profesional' },
            { key: 'all', label: 'Todos', title: 'Incluye prestadores sin verificar' },
          ].map(opt => (
            <button
              key={opt.key}
              title={opt.title}
              className={`filter-chip ${verificationFilter === opt.key ? 'active' : ''}`}
              onClick={() => setVerificationFilter(opt.key)}
              style={opt.key === 'all' ? { opacity: 0.7 } : {}}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-lg)', flexWrap: 'wrap', gap: 'var(--space-sm)' }}>
        <div className="search-filters">
          <button
            className={`filter-chip ${!selectedCategory ? 'active' : ''}`}
            onClick={() => setSelectedCategory(null)}
          >
            Todos los oficios
          </button>
          {categories.map(cat => (
            <button
              key={cat.id}
              className={`filter-chip ${selectedCategory === cat.id ? 'active' : ''}`}
              onClick={() => setSelectedCategory(selectedCategory === cat.id ? null : cat.id)}
            >
              {cat.icon} {cat.name}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-sm)', alignItems: 'center' }}>
          <button
            className={`filter-chip ${showAvailableOnly ? 'active' : ''}`}
            onClick={() => setShowAvailableOnly(!showAvailableOnly)}
          >
            ✅ Solo disponibles
          </button>
          <div className="search-view-toggle">
            <button
              className={`toggle-btn ${viewMode === 'grid' ? 'active' : ''}`}
              onClick={() => setViewMode('grid')}
            >
              🔲 Grid
            </button>
            <button
              className={`toggle-btn ${viewMode === 'list' ? 'active' : ''}`}
              onClick={() => setViewMode('list')}
            >
              📋 Lista
            </button>
            <button
              className={`toggle-btn ${viewMode === 'map' ? 'active' : ''}`}
              onClick={() => setViewMode('map')}
            >
              🗺️ Mapa
            </button>
          </div>
        </div>
      </div>

      {/* Results count */}
      <p style={{ color: 'var(--text-tertiary)', marginBottom: 'var(--space-lg)', fontSize: '0.9rem' }}>
        {filteredProviders.length} profesionales encontrados
        {selectedCategory && ` en ${categories.find(c => c.id === selectedCategory)?.name}`}
      </p>

      {/* Map View */}
      {viewMode === 'map' && (
        <div style={{ marginBottom: 'var(--space-xl)' }}>
          <MapView providers={filteredProviders} center={userLocation} />
        </div>
      )}

      {/* Results */}
      {filteredProviders.length === 0 ? (
        <div className="empty-state">
          <span className="empty-icon">📭</span>
          <h3>No se encontraron profesionales</h3>
          <p>
            {selectedCategory
              ? 'No hay prestadores disponibles en esta categoría. Probá ampliando la búsqueda.'
              : 'No hay resultados para tu búsqueda. Intentá con otros términos.'}
          </p>
          <button
            className="btn btn-secondary"
            style={{ marginTop: 'var(--space-lg)' }}
            onClick={() => { setSelectedCategory(null); setSearchQuery(''); }}
          >
            Limpiar filtros
          </button>
        </div>
      ) : viewMode === 'list' ? (
        <div>
          {filteredProviders.slice(0, visibleCount).map(provider => (
            <div
              className="provider-list-item"
              onClick={() => navigate(`/provider/${provider.id}`)}
            >
              <div
                className="provider-list-avatar"
                style={{ background: `linear-gradient(135deg, ${provider.color}, ${provider.color}aa)` }}
              >
                {provider.full_name.split(' ').map(n => n[0]).join('').toUpperCase()}
              </div>
              <div className="provider-list-info">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <div className="provider-list-name">{provider.full_name}</div>
                  <VerificationBadge
                    verificationStatus={provider.verification_status}
                    matriculationStatus={provider.matriculation_status}
                    showLabel={false}
                  />
                </div>
                <div className="provider-list-category">
                  {provider.category_name} • {provider.experience_years} años exp.
                  {!provider.is_available && <span style={{ color: 'var(--red)', marginLeft: '8px' }}>● Ocupado</span>}
                </div>
              </div>
              <div className="provider-list-right">
                <div className="provider-list-rating">
                  <span style={{ color: 'var(--yellow)' }}>★</span> {provider.rating}
                </div>
                <div className="provider-list-distance">📍 {provider.distance} km</div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="providers-grid">
          {filteredProviders.slice(0, visibleCount).map(provider => (
            <ProviderCard key={provider.id} provider={provider} />
          ))}
        </div>
      )}

      {filteredProviders.length > visibleCount && (
        <div style={{ textAlign: 'center', marginTop: 'var(--space-xl)' }}>
          <button
            className="btn btn-secondary"
            onClick={() => setVisibleCount(prev => prev + PAGE_SIZE)}
          >
            Cargar más ({filteredProviders.length - visibleCount} restantes)
          </button>
        </div>
      )}
    </div>
  );
}
