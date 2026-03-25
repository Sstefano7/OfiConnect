import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { categories } from '../data/mockData';
import StarRating from '../components/StarRating';
import MapView from '../components/MapView';

export default function ProviderDashboard() {
  const { user, updateUser } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const [profile, setProfile] = useState({
    full_name: user?.full_name || '',
    avatar_url: user?.avatar_url || '',
    category_id: 1,
    category_name: 'Plomería',
    description: '',
    experience_years: 1,
    phone: '',
    is_available: true,
    coverage_radius: 5,
    lat: -34.6037,
    lng: -58.3816,
    photos: [],
    rating: 0,
    review_count: 0,
    jobs_completed: 0,
  });

  const [formData, setFormData] = useState({ ...profile });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchProviderData = async () => {
      if (!user) return;
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from('providers')
          .select('*, categories(name)')
          .eq('id', user.id)
          .single();

        if (data && !error) {
          const fetchedProfile = {
            full_name: user.full_name,
            avatar_url: user.avatar_url,
            category_id: data.category_id || 1,
            category_name: data.categories?.name || 'Plomería',
            description: data.description || '',
            experience_years: data.experience_years || 1,
            phone: data.phone || '',
            is_available: data.is_available,
            coverage_radius: data.coverage_radius || 5,
            lat: data.lat || -34.6037,
            lng: data.lng || -58.3816,
            photos: data.photos || [],
            rating: data.rating || 0,
            review_count: data.review_count || 0,
            jobs_completed: data.jobs_completed || 0,
          };
          setProfile(fetchedProfile);
          setFormData(fetchedProfile);
        }
      } catch (err) {
        console.error('Error fetching provider profile:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchProviderData();
  }, [user]);

  const handleChange = (e) => {
    const { name, value, type } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'number' ? parseInt(value) || 0 : value
    }));
  };

  const handleCategoryChange = (e) => {
    const catId = parseInt(e.target.value);
    const cat = categories.find(c => c.id === catId);
    setFormData(prev => ({
      ...prev,
      category_id: catId,
      category_name: cat?.name || ''
    }));
  };

  const handleToggleAvailability = () => {
    const newStatus = !profile.is_available;
    setProfile(prev => ({ ...prev, is_available: newStatus }));
    showNotification(newStatus ? '✅ Ahora estás visible para los clientes' : '⏸️ Tu perfil está oculto temporalmente');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!user) return;
    
    try {
      // Guardar en profile (auth)
      await supabase.from('profiles').update({
        full_name: formData.full_name,
        avatar_url: formData.avatar_url
      }).eq('id', user.id);
      
      // Guardar en providers
      await supabase.from('providers').update({
        category_id: formData.category_id,
        description: formData.description,
        experience_years: formData.experience_years,
        phone: formData.phone,
        coverage_radius: formData.coverage_radius,
        photos: formData.photos,
        is_available: formData.is_available
      }).eq('id', user.id);
      
      setProfile({ ...formData });
      setIsEditing(false);
      showNotification('✅ Perfil actualizado con éxito');
      if (updateUser) {
        updateUser({ full_name: formData.full_name, avatar_url: formData.avatar_url });
      }
    } catch (err) {
      console.error('Error enviando a supabase', err);
      showNotification('❌ Ocurrió un error al guardar');
    }
  };

  const handleCancel = () => {
    setFormData({ ...profile });
    setIsEditing(false);
  };

  const selectAndUploadFile = async (folder, callback) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      
      showNotification('⏳ Subiendo imagen...');
      const fileExt = file.name.split('.').pop();
      const fileName = `${user.id}/${folder}/${Date.now()}.${fileExt}`;
      
      const { data, error } = await supabase.storage
        .from('oficonnect-media')
        .upload(fileName, file);
        
      if (error) {
        console.error('Error subiendo foto:', error);
        showNotification('❌ Error al subir la imagen');
        return;
      }
      
      const { data: pubData } = supabase.storage
        .from('oficonnect-media')
        .getPublicUrl(fileName);
        
      callback(pubData.publicUrl);
    };
    input.click();
  };

  const handlePhotoUpload = () => {
    selectAndUploadFile('portfolio', (url) => {
      setProfile(prev => ({ ...prev, photos: [...prev.photos, url] }));
      setFormData(prev => ({ ...prev, photos: [...prev.photos, url] }));
      showNotification('✅ Foto agregada a tu portfolio');
      
      // Auto-save photos
      supabase.from('providers').update({
        photos: [...formData.photos, url]
      }).eq('id', user.id);
    });
  };

  const handleRemovePhoto = (index) => {
    const updatedPhotos = profile.photos.filter((_, i) => i !== index);
    setProfile(prev => ({ ...prev, photos: updatedPhotos }));
    setFormData(prev => ({ ...prev, photos: updatedPhotos }));
    
    // Auto-save photos array
    supabase.from('providers').update({
      photos: updatedPhotos
    }).eq('id', user.id);
  };

  const handleAvatarUpload = () => {
    selectAndUploadFile('avatars', (url) => {
      setFormData(prev => ({ ...prev, avatar_url: url }));
      showNotification('✅ Foto lista. Acordate de guardar los cambios.');
    });
  };

  const showNotification = (msg) => {
    setToastMessage(msg);
    setShowToast(true);
    setTimeout(() => setShowToast(false), 3000);
  };

  const initials = profile.full_name
    ?.split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase() || 'P';

  const currentCategory = categories.find(c => c.id === profile.category_id);
  const providerColor = currentCategory?.color || '#FF6B35';

  const profileComplete = profile.description && profile.phone && profile.category_id;

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: 'var(--space-lg)' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-xl)' }}>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 800 }}>Mi Perfil Profesional</h1>
          <p style={{ color: 'var(--text-tertiary)', marginTop: 'var(--space-xs)' }}>
            Configurá tu perfil para que los clientes te encuentren
          </p>
        </div>
        {!isEditing && (
          <button className="btn btn-primary" onClick={() => setIsEditing(true)}>
            ✏️ Editar perfil
          </button>
        )}
      </div>

      {/* Profile completeness warning */}
      {!profileComplete && (
        <div className="error-alert" style={{ 
          background: 'rgba(255, 215, 0, 0.1)', 
          borderColor: 'rgba(255, 215, 0, 0.3)',
          color: 'var(--yellow)',
          marginBottom: 'var(--space-xl)' 
        }}>
          <span>⚠️</span>
          <div>
            <strong>Perfil incompleto — no sos visible para los clientes</strong>
            <p style={{ fontSize: '0.85rem', marginTop: '4px', color: 'var(--text-secondary)' }}>
              Completá tu <strong>descripción</strong>, <strong>teléfono</strong> y <strong>categoría</strong> para aparecer en las búsquedas.
            </p>
          </div>
        </div>
      )}

      {/* Availability Toggle - always visible */}
      <div className="card" style={{ marginBottom: 'var(--space-xl)', padding: 'var(--space-lg)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ fontSize: '1.1rem', marginBottom: '4px' }}>Estado de Disponibilidad</h3>
            <p style={{ color: 'var(--text-tertiary)', fontSize: '0.9rem' }}>
              {profile.is_available
                ? 'Tu perfil es visible. Los clientes pueden contactarte.'
                : 'Tu perfil está oculto. Los clientes no te verán en las búsquedas.'}
            </p>
          </div>
          <button
            id="availability-toggle"
            className={`btn ${profile.is_available ? 'btn-primary' : 'btn-secondary'}`}
            onClick={handleToggleAvailability}
            style={{ 
              minWidth: 160,
              background: profile.is_available 
                ? 'linear-gradient(135deg, var(--green), var(--green-dark))' 
                : 'var(--surface)',
              boxShadow: profile.is_available ? '0 0 20px rgba(46, 204, 113, 0.3)' : 'none'
            }}
          >
            {profile.is_available ? '● Disponible' : '○ No disponible'}
          </button>
        </div>
      </div>

      {/* Profile Card Preview / Edit Form */}
      {isEditing ? (
        <form onSubmit={handleSave}>
          <div className="card" style={{ padding: 'var(--space-xl)', marginBottom: 'var(--space-xl)' }}>
            <h3 style={{ fontSize: '1.2rem', marginBottom: 'var(--space-lg)' }}>Datos del Perfil</h3>

            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)', marginBottom: 'var(--space-lg)' }}>
              <div style={{ 
                width: 80, height: 80, borderRadius: '50%', 
                background: `linear-gradient(135deg, ${providerColor}, ${providerColor}aa)`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: 'white', fontSize: '2rem', fontWeight: 800, overflow: 'hidden'
              }}>
                {formData.avatar_url ? (
                  <img src={formData.avatar_url} alt="Profile" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  initials
                )}
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleAvatarUpload}>
                📸 Cambiar foto de perfil
              </button>
            </div>

            <div className="form-group">
              <label className="form-label">Nombre completo</label>
              <input
                type="text"
                name="full_name"
                className="form-input"
                value={formData.full_name}
                onChange={handleChange}
                placeholder="Tu nombre profesional"
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Categoría / Oficio</label>
              <select
                name="category_id"
                className="form-select"
                value={formData.category_id}
                onChange={handleCategoryChange}
              >
                {categories.map(cat => (
                  <option key={cat.id} value={cat.id}>
                    {cat.icon} {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Descripción profesional</label>
              <textarea
                name="description"
                className="form-input"
                rows={4}
                value={formData.description}
                onChange={handleChange}
                placeholder="Describí tu experiencia, especialidades y servicios que ofrecés..."
                style={{ resize: 'vertical' }}
                maxLength={500}
              ></textarea>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                  Tip: Sé específico sobre tus especialidades para que los clientes te encuentren más fácil.
                </p>
                <span style={{
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  color: formData.description.length >= 480 ? 'var(--red)' : formData.description.length >= 400 ? 'var(--yellow)' : 'var(--text-tertiary)'
                }}>
                  {formData.description.length}/500
                </span>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-md)' }}>
              <div className="form-group">
                <label className="form-label">Teléfono de contacto</label>
                <input
                  type="tel"
                  name="phone"
                  className="form-input"
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder="+54 11 1234-5678"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Años de experiencia</label>
                <input
                  type="number"
                  name="experience_years"
                  className="form-input"
                  value={formData.experience_years}
                  onChange={handleChange}
                  min={0}
                  max={50}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Radio de cobertura (km)</label>
                <input
                  type="number"
                  name="coverage_radius"
                  className="form-input"
                  value={formData.coverage_radius}
                  onChange={handleChange}
                  min={1}
                  max={50}
                />
              </div>
            </div>
          </div>

          {/* Photos */}
          <div className="card" style={{ padding: 'var(--space-xl)', marginBottom: 'var(--space-xl)' }}>
            <h3 style={{ fontSize: '1.2rem', marginBottom: 'var(--space-lg)' }}>📸 Portfolio de Trabajos</h3>
            <p style={{ color: 'var(--text-tertiary)', fontSize: '0.9rem', marginBottom: 'var(--space-md)' }}>
              Agregá fotos de tus trabajos anteriores para generar confianza con los clientes.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 'var(--space-md)' }}>
              {formData.photos.map((photo, index) => (
                <div key={index} style={{
                  height: 120,
                  background: 'var(--surface)',
                  borderRadius: 'var(--radius-md)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  position: 'relative',
                  border: '1px solid var(--border-color)',
                  overflow: 'hidden'
                }}>
                  {photo.startsWith('http') ? (
                    <img src={photo} alt="Trabajo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <span style={{ fontSize: '2rem' }}>🖼️</span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemovePhoto(index)}
                    style={{
                      position: 'absolute', top: 4, right: 4,
                      width: 24, height: 24, borderRadius: '50%',
                      background: 'rgba(255,71,87,0.8)', color: 'white',
                      fontSize: '0.7rem', display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}
                  >
                    ✕
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={handlePhotoUpload}
                style={{
                  height: 120,
                  background: 'var(--surface)',
                  borderRadius: 'var(--radius-md)',
                  border: '2px dashed var(--border-color)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                  color: 'var(--text-tertiary)',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
                onMouseOver={(e) => { e.currentTarget.style.borderColor = 'var(--orange)'; e.currentTarget.style.color = 'var(--orange)'; }}
                onMouseOut={(e) => { e.currentTarget.style.borderColor = 'var(--border-color)'; e.currentTarget.style.color = 'var(--text-tertiary)'; }}
              >
                <span style={{ fontSize: '1.5rem' }}>+</span>
                <span style={{ fontSize: '0.8rem' }}>Agregar foto</span>
              </button>
            </div>
          </div>

          {/* Save/Cancel buttons */}
          <div style={{ display: 'flex', gap: 'var(--space-md)' }}>
            <button type="submit" className="btn btn-primary btn-lg" style={{ flex: 1 }}>
              💾 Guardar cambios
            </button>
            <button type="button" className="btn btn-secondary btn-lg" onClick={handleCancel}>
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        /* Profile Preview */
        <>
          <div className="provider-detail-header" style={{ marginBottom: 'var(--space-xl)' }}>
            <div
              className="provider-detail-cover"
              style={{ background: `linear-gradient(135deg, ${providerColor}50, ${providerColor}20)` }}
            >
              <div className="bg-shapes">
                <div style={{
                  position: 'absolute', width: 250, height: 250, borderRadius: '50%',
                  background: providerColor, opacity: 0.15, top: -60, right: -60,
                }}></div>
                <div style={{
                  position: 'absolute', width: 180, height: 180, borderRadius: '50%',
                  background: providerColor, opacity: 0.1, bottom: -40, left: -40,
                }}></div>
              </div>
              <div className="provider-detail-avatar" style={{ background: `linear-gradient(135deg, ${providerColor}, ${providerColor}cc)` }}>
                {profile.avatar_url ? (
                  <img src={profile.avatar_url} alt={profile.full_name} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
                ) : (
                  initials
                )}
              </div>
            </div>

            <div className="provider-detail-info">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <h1 className="provider-detail-name">
                  {profile.full_name || 'Tu nombre'}
                </h1>
                <span className={`provider-card-badge ${profile.is_available ? 'available' : 'unavailable'}`}>
                  {profile.is_available ? '● Disponible' : '● No disponible'}
                </span>
              </div>
              <p className="provider-detail-category">
                {currentCategory?.icon} {profile.category_name || 'Sin categoría'}
              </p>

              <div className="provider-detail-stats">
                <div className="stat-box">
                  <span className="stat-value" style={{ color: 'var(--yellow)' }}>
                    {profile.rating > 0 ? `★ ${profile.rating}` : '—'}
                  </span>
                  <span className="stat-label">{profile.review_count} reseñas</span>
                </div>
                <div className="stat-box">
                  <span className="stat-value" style={{ color: 'var(--orange)' }}>{profile.experience_years}</span>
                  <span className="stat-label">años experiencia</span>
                </div>
                <div className="stat-box">
                  <span className="stat-value" style={{ color: 'var(--green)' }}>{profile.jobs_completed}</span>
                  <span className="stat-label">trabajos</span>
                </div>
              </div>
            </div>
          </div>

          {/* Description */}
          <div className="card" style={{ padding: 'var(--space-xl)', marginBottom: 'var(--space-xl)' }}>
            <h3 style={{ marginBottom: 'var(--space-md)' }}>Acerca de</h3>
            {profile.description ? (
              <p style={{ color: 'var(--text-secondary)', lineHeight: 1.8 }}>{profile.description}</p>
            ) : (
              <p style={{ color: 'var(--text-tertiary)', fontStyle: 'italic' }}>
                Agregá una descripción para que los clientes sepan más sobre tu experiencia.
              </p>
            )}
          </div>

          {/* Contact Info */}
          <div className="card" style={{ padding: 'var(--space-xl)', marginBottom: 'var(--space-xl)' }}>
            <h3 style={{ marginBottom: 'var(--space-md)' }}>📞 Datos de contacto</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-md)' }}>
              <div>
                <span style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>Teléfono</span>
                <p style={{ fontWeight: 600, marginTop: 4 }}>{profile.phone || 'No configurado'}</p>
              </div>
              <div>
                <span style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>Radio de cobertura</span>
                <p style={{ fontWeight: 600, marginTop: 4 }}>{profile.coverage_radius} km</p>
              </div>
              <div>
                <span style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>Email</span>
                <p style={{ fontWeight: 600, marginTop: 4 }}>{user?.email}</p>
              </div>
            </div>
          </div>

          {/* Photos */}
          <div className="card" style={{ padding: 'var(--space-xl)', marginBottom: 'var(--space-xl)' }}>
            <h3 style={{ marginBottom: 'var(--space-md)' }}>📸 Portfolio ({profile.photos.length} fotos)</h3>
            {profile.photos.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 'var(--space-md)' }}>
                {profile.photos.map((photo, index) => (
                  <div key={index} style={{
                    height: 120,
                    background: 'var(--surface)',
                    borderRadius: 'var(--radius-md)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1px solid var(--border-color)',
                    overflow: 'hidden'
                  }}>
                    {photo.startsWith('http') ? (
                      <img src={photo} alt={`Trabajo ${index}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <span style={{ fontSize: '2rem' }}>🖼️</span>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ color: 'var(--text-tertiary)', fontStyle: 'italic' }}>
                Todavía no subiste fotos. Editá tu perfil para agregar fotos de tus trabajos.
              </p>
            )}
          </div>

          {/* Location */}
          <div className="card" style={{ padding: 'var(--space-xl)' }}>
            <h3 style={{ marginBottom: 'var(--space-md)' }}>📍 Ubicación y cobertura</h3>
            <MapView 
              providers={[{
                ...profile,
                id: 0,
                color: providerColor,
                distance: 0,
                review_count: profile.review_count,
              }]} 
              height="250px" 
            />
          </div>
        </>
      )}

      {/* Toast */}
      {showToast && (
        <div className="toast success">
          {toastMessage}
        </div>
      )}
    </div>
  );
}
