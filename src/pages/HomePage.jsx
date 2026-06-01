import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { calculateDistance } from '../lib/geo';
import Seo from '../components/Seo';
import CategoryCard from '../components/CategoryCard';
import ProviderCard from '../components/ProviderCard';
import EmergencyButton from '../components/EmergencyButton';

export default function HomePage() {
  const [searchTerm, setSearchTerm] = useState('');
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [featuredProviders, setFeaturedProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userLocation, setUserLocation] = useState([-34.6037, -58.3816]); // Default: Buenos Aires

  useEffect(() => {
    if (navigator.geolocation) {
      let cancelled = false;
      navigator.geolocation.getCurrentPosition(
        (pos) => { if (!cancelled) setUserLocation([pos.coords.latitude, pos.coords.longitude]); },
        () => { if (!cancelled) console.warn('Ubicación no obtenida en Home'); }
      );
      return () => { cancelled = true; };
    }
  }, []);

  useEffect(() => {

    const fetchHomeData = async () => {
      setLoading(true);
      try {
        const [catRes, provRes] = await Promise.all([
          supabase.from('categories').select('*'),
          supabase
            .from('providers')
            .select(`
              id, category_id, description, experience_years,
              is_available, rating, review_count, lat, lng,
              profiles (full_name, avatar_url),
              categories (name, color, icon)
            `)
            .eq('is_available', true)
            .not('description', 'is', null)
            .neq('description', '')
            .not('phone', 'is', null)
            .neq('phone', '')
            .order('rating', { ascending: false })
            .limit(6)
        ]);

        if (catRes.data) setCategories(catRes.data);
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
            lat: p.lat,
            lng: p.lng
          }));
          setFeaturedProviders(formatted);
        }
      } catch (err) {
        console.error('Error cargando iniciales:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchHomeData();
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchTerm.trim()) {
      navigate(`/search?q=${encodeURIComponent(searchTerm)}`);
    }
  };

  return (
    <>
      <Seo title="Inicio" path="/" />
      <div>
      {/* Hero */}
      <section className="hero-section">
        <div className="hero-content">
          <h1 className="hero-title">
            Encontrá al <span className="text-gradient">profesional ideal</span> cerca tuyo
          </h1>
          <p className="hero-subtitle">
            Plomeros, electricistas, gasistas y más. Conectamos tu emergencia con la solución más cercana, en minutos.
          </p>
          <form className="hero-search search-box" onSubmit={handleSearch}>
            <span className="search-icon">🔍</span>
            <input
              id="hero-search"
              type="text"
              className="form-input"
              placeholder="¿Qué servicio necesitás? Ej: plomero, electricista..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </form>
          <EmergencyButton />
        </div>
      </section>

      {/* Categories */}
      <section className="section">
        <div className="section-header">
          <h2 className="section-title">
            Categorías de Servicios
          </h2>
          <button className="section-link" onClick={() => navigate('/search')}>
            Ver todas →
          </button>
        </div>
        <div className="categories-grid">
          {loading ? <p>Cargando categorías...</p> : categories.map(cat => (
            <CategoryCard key={cat.id} category={cat} />
          ))}
        </div>
      </section>

      {/* Featured Providers */}
      <section className="section">
        <div className="section-header">
          <h2 className="section-title">
            Profesionales Destacados
          </h2>
          <button className="section-link" onClick={() => navigate('/search')}>
            Ver todos →
          </button>
        </div>
        <div className="providers-grid">
          {loading ? <p>Cargando prestadores...</p> : featuredProviders.map(provider => (
            <ProviderCard 
              key={provider.id} 
              provider={{
                ...provider, 
                distance: calculateDistance(userLocation[0], userLocation[1], provider.lat, provider.lng)
              }} 
            />
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="section" style={{ paddingBottom: 'var(--space-3xl)' }}>
        <div className="section-header">
          <h2 className="section-title">¿Cómo funciona?</h2>
        </div>
        <div className="categories-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
          <div className="card card-body text-center">
            <span style={{ fontSize: '2.5rem', marginBottom: '12px', display: 'block' }}>🔍</span>
            <h3 style={{ fontSize: '1.1rem', marginBottom: '8px' }}>1. Buscá</h3>
            <p style={{ color: 'var(--text-tertiary)', fontSize: '0.9rem' }}>
              Elegí la categoría o usá la búsqueda para encontrar al profesional que necesitás.
            </p>
          </div>
          <div className="card card-body text-center">
            <span style={{ fontSize: '2.5rem', marginBottom: '12px', display: 'block' }}>📍</span>
            <h3 style={{ fontSize: '1.1rem', marginBottom: '8px' }}>2. Localizá</h3>
            <p style={{ color: 'var(--text-tertiary)', fontSize: '0.9rem' }}>
              Encontrá los profesionales más cercanos a tu ubicación en tiempo real.
            </p>
          </div>
          <div className="card card-body text-center">
            <span style={{ fontSize: '2.5rem', marginBottom: '12px', display: 'block' }}>💬</span>
            <h3 style={{ fontSize: '1.1rem', marginBottom: '8px' }}>3. Contactá</h3>
            <p style={{ color: 'var(--text-tertiary)', fontSize: '0.9rem' }}>
              Escribile por chat, coordinen la visita y resolvé tu problema.
            </p>
          </div>
        </div>
      </section>
    </div>
    </>
  );
}
