import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

export default function ProviderOnboarding() {
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [form, setForm] = useState({
    avatar_url: '',
    category_id: '',
    phone: '',
    description: '',
    address: '',
    lat: null,
    lng: null
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isGettingGPS, setIsGettingGPS] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const { data, error } = await supabase.from('categories').select('*').order('id');
        if (data && !error) setCategories(data);
      } catch (err) {
        console.error('Error fetching categories:', err);
      }
    };
    fetchCategories();
  }, []);

  if (!user) return null;

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploadingAvatar(true);
    setError('');
    
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${user.id}/avatars/${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('oficonnect-media')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      const { data: pubData } = supabase.storage
        .from('oficonnect-media')
        .getPublicUrl(fileName);

      setForm((prev) => ({ ...prev, avatar_url: pubData.publicUrl }));
    } catch (err) {
      console.error('Error uploading avatar:', err);
      setError('No se pudo subir la imagen. Asegurate de que sea un archivo de imagen válido.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      setError('Tu navegador no soporta geolocalización');
      return;
    }
    setIsGettingGPS(true);
    setError('');

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const newLat = position.coords.latitude;
        const newLng = position.coords.longitude;
        
        try {
          // Reverse geocoding
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${newLat}&lon=${newLng}&zoom=14`);
          const data = await res.json();
          let newAddress = '';
          if (data?.address) {
            const addr = data.address;
            newAddress = addr.suburb || addr.neighbourhood || addr.city_district || addr.city || addr.town || data.display_name.split(',')[0];
          }
          setForm((prev) => ({ ...prev, lat: newLat, lng: newLng, address: newAddress }));
        } catch {
          setForm((prev) => ({ ...prev, lat: newLat, lng: newLng, address: 'Ubicación GPS guardada' }));
        } finally {
          setIsGettingGPS(false);
        }
      },
      (err) => {
        console.error('GPS error:', err);
        setError('No se pudo obtener tu ubicación. Por favor permití el acceso en el navegador.');
        setIsGettingGPS(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.avatar_url || !form.category_id || !form.phone || !form.description || !form.lat || !form.lng) {
      setError('Por favor, completá todos los campos obligatorios, incluyendo la foto y ubicación.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      // 1. Update Provider profile
      const { error: providerError } = await supabase.from('providers').update({
        category_id: parseInt(form.category_id),
        phone: form.phone,
        description: form.description,
        lat: form.lat,
        lng: form.lng,
      }).eq('id', user.id);

      if (providerError) throw providerError;

      // 2. Update Auth profile (avatar)
      const { error: profileError } = await supabase.from('profiles').update({
        avatar_url: form.avatar_url
      }).eq('id', user.id);

      if (profileError) throw profileError;

      // 3. Update local context
      updateUser({ avatar_url: form.avatar_url });

      // 4. Go to dashboard
      navigate('/mi-perfil');
    } catch (err) {
      console.error('Error saving onboarding data:', err);
      setError('Hubo un error al guardar tu información. Intentá de nuevo.');
      setLoading(false);
    }
  };

  return (
    <div className="auth-page" style={{ padding: '40px 20px' }}>
      <div className="auth-card" style={{ maxWidth: 600 }}>
        <div className="auth-logo">
          <h2>¡Bienvenido a Ofi<span className="text-gradient">Connect</span>!</h2>
          <p>Para mostrar tu perfil a los clientes, necesitamos algunos detalles más.</p>
        </div>

        {error && (
          <div className="error-alert" style={{ marginBottom: '20px' }}>
            <span>⚠️</span><span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* FOTO DE PERFIL */}
          <div className="form-group" style={{ textAlign: 'center', marginBottom: '30px' }}>
            <label className="form-label">Foto de Perfil <span style={{ color: 'var(--red)' }}>*</span></label>
            <div 
              style={{
                width: 120, height: 120, borderRadius: '50%', margin: '0 auto 15px',
                background: 'var(--surface-light)', border: '2px dashed var(--border-color)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                overflow: 'hidden', cursor: 'pointer', position: 'relative'
              }}
              onClick={() => fileInputRef.current?.click()}
            >
              {form.avatar_url ? (
                <img src={form.avatar_url} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <span style={{ fontSize: '3rem', color: 'var(--text-tertiary)' }}>📷</span>
              )}
              {uploadingAvatar && (
                <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <span className="spinner" style={{ width: 30, height: 30, borderWidth: 3 }}></span>
                </div>
              )}
            </div>
            <input 
              type="file" 
              accept="image/*" 
              ref={fileInputRef} 
              style={{ display: 'none' }} 
              onChange={handleFileChange}
            />
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => fileInputRef.current?.click()}>
              Subir Foto
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
            {/* CATEGORY */}
            <div className="form-group">
              <label className="form-label">¿A qué te dedicás? <span style={{ color: 'var(--red)' }}>*</span></label>
              <select
                name="category_id"
                className="form-input"
                value={form.category_id}
                onChange={handleChange}
                required
              >
                <option value="">Seleccioná un oficio...</option>
                {categories.map(cat => (
                  <option key={cat.id} value={cat.id}>{cat.name}</option>
                ))}
              </select>
            </div>

            {/* PHONE */}
            <div className="form-group">
              <label className="form-label">Teléfono / WhatsApp <span style={{ color: 'var(--red)' }}>*</span></label>
              <input
                type="tel"
                name="phone"
                className="form-input"
                placeholder="Ej: 11 1234-5678"
                value={form.phone}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          {/* DESCRIPTION */}
          <div className="form-group">
            <label className="form-label">Descripción de tu servicio <span style={{ color: 'var(--red)' }}>*</span></label>
            <textarea
              name="description"
              className="form-input"
              rows={3}
              placeholder="Contale a tus clientes qué hacés, tu experiencia, etc."
              value={form.description}
              onChange={handleChange}
              required
            />
          </div>

          {/* UBICACIÓN MANDATORIA */}
          <div className="form-group" style={{ marginBottom: '30px' }}>
            <label className="form-label">Tu Ubicación de Trabajo <span style={{ color: 'var(--red)' }}>*</span></label>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-tertiary)', marginBottom: '10px' }}>
              Necesitamos tu ubicación exacta para mostrarte a clientes cercanos.
            </p>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <button 
                type="button" 
                className="btn btn-secondary" 
                onClick={handleGetCurrentLocation}
                disabled={isGettingGPS}
                style={{ flexShrink: 0 }}
              >
                {isGettingGPS ? <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> : '📍 Usar Ubicación Actual'}
              </button>
              <input
                type="text"
                className="form-input"
                readOnly
                placeholder="Las coordenadas se guardarán solas"
                value={form.address || (form.lat ? `${form.lat.toFixed(4)}, ${form.lng.toFixed(4)}` : '')}
                style={{ flex: 1, backgroundColor: 'var(--surface)' }}
              />
            </div>
            {!form.lat && !isGettingGPS && (
              <span style={{ fontSize: '0.8rem', color: 'var(--red)', marginTop: '8px', display: 'block' }}>
                Requerido: Hacé clic en "Usar Ubicación Actual"
              </span>
            )}
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-lg btn-block"
            disabled={loading || uploadingAvatar || !form.lat}
          >
            {loading ? <span className="spinner" style={{ width: 24, height: 24, borderWidth: 3 }}></span> : 'Completar Mi Perfil'}
          </button>
        </form>
      </div>
    </div>
  );
}

