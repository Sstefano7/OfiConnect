import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

export default function ProviderOnboarding() {
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const dniInputRef = useRef(null);
  const selfieInputRef = useRef(null);
  const certInputRef = useRef(null);

  const [step, setStep] = useState(1); // 1: datos básicos, 2: verificación

  const [form, setForm] = useState({
    avatar_url: '',
    category_id: '',
    phone: '',
    description: '',
    address: '',
    lat: null,
    lng: null,
  });

  const [verification, setVerification] = useState({
    id_front_url: '',
    selfie_url: '',
    cert_url: '',
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isGettingGPS, setIsGettingGPS] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingDni, setUploadingDni] = useState(false);
  const [uploadingSelfie, setUploadingSelfie] = useState(false);
  const [uploadingCert, setUploadingCert] = useState(false);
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
      const { error: uploadError } = await supabase.storage.from('oficonnect-media').upload(fileName, file);
      if (uploadError) throw uploadError;
      const { data: pubData } = supabase.storage.from('oficonnect-media').getPublicUrl(fileName);
      setForm((prev) => ({ ...prev, avatar_url: pubData.publicUrl }));
    } catch (err) {
      console.error('Error uploading avatar:', err);
      setError('No se pudo subir la imagen. Asegurate de que sea un archivo de imagen válido.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const uploadVerificationDoc = async (file, folder, setUploading, field) => {
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const ext = file.name.split('.').pop();
      const path = `${user.id}/verification/${folder}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('oficonnect-media').upload(path, file);
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from('oficonnect-media').getPublicUrl(path);
      setVerification(prev => ({ ...prev, [field]: pub.publicUrl }));
    } catch (err) {
      console.error(`Error subiendo ${folder}:`, err);
      setError('No se pudo subir el archivo. Intentá de nuevo.');
    } finally {
      setUploading(false);
    }
  };

  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) { setError('Tu navegador no soporta geolocalización'); return; }
    setIsGettingGPS(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const newLat = position.coords.latitude;
        const newLng = position.coords.longitude;
        try {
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

  const handleStep1 = async (e) => {
    e.preventDefault();
    if (!form.avatar_url || !form.category_id || !form.phone || !form.description || !form.lat || !form.lng) {
      setError('Por favor, completá todos los campos obligatorios, incluyendo la foto y ubicación.');
      return;
    }
    setError('');
    setStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!verification.id_front_url || !verification.selfie_url) {
      setError('Debés subir la foto del DNI y la selfie para continuar. Esto es obligatorio para aparecer en las búsquedas.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { error: providerError } = await supabase.from('providers').update({
        category_id: parseInt(form.category_id),
        phone: form.phone,
        description: form.description,
        lat: form.lat,
        lng: form.lng,
        id_front_url: verification.id_front_url,
        selfie_url: verification.selfie_url,
        cert_url: verification.cert_url || null,
        verification_status: 'pending_verification',
        matriculation_status: verification.cert_url ? 'pending_matriculation' : 'none',
      }).eq('id', user.id);
      if (providerError) throw providerError;

      const { error: profileError } = await supabase.from('profiles').update({
        avatar_url: form.avatar_url,
      }).eq('id', user.id);
      if (profileError) throw profileError;

      updateUser({ avatar_url: form.avatar_url });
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
        {/* Progress indicator */}
        <div style={{ display: 'flex', gap: 0, marginBottom: 'var(--space-xl)' }}>
          {[1, 2].map((s) => (
            <div key={s} style={{ flex: 1, position: 'relative' }}>
              <div style={{
                height: 4, borderRadius: s === 1 ? '4px 0 0 4px' : '0 4px 4px 0',
                background: step >= s ? 'var(--orange)' : 'var(--border-color)',
                transition: 'background 0.3s ease',
              }} />
              <div style={{
                position: 'absolute', top: 8,
                left: s === 1 ? 0 : 'auto', right: s === 2 ? 0 : 'auto',
                fontSize: '0.72rem', color: step >= s ? 'var(--orange)' : 'var(--text-tertiary)',
                fontWeight: 600, whiteSpace: 'nowrap',
              }}>
                {s === 1 ? 'Paso 1 — Datos' : 'Paso 2 — Verificación'}
              </div>
            </div>
          ))}
        </div>

        <div className="auth-logo" style={{ marginTop: 'var(--space-lg)' }}>
          <h2>
            {step === 1
              ? <>¡Bienvenido a Ofi<span className="text-gradient">Connect</span>!</>
              : <>Verificación de <span className="text-gradient">Identidad</span></>}
          </h2>
          <p>
            {step === 1
              ? 'Para mostrar tu perfil a los clientes, necesitamos algunos detalles más.'
              : 'Necesitamos verificar tu identidad para garantizar la seguridad de la plataforma.'}
          </p>
        </div>

        {error && (
          <div className="error-alert" style={{ marginBottom: '20px' }}>
            <span>⚠️</span><span>{error}</span>
          </div>
        )}

        {/* ── STEP 1: Datos básicos ── */}
        {step === 1 && (
          <form onSubmit={handleStep1}>
            {/* FOTO DE PERFIL */}
            <div className="form-group" style={{ textAlign: 'center', marginBottom: '30px' }}>
              <label className="form-label">Foto de Perfil <span style={{ color: 'var(--red)' }}>*</span></label>
              <div
                style={{
                  width: 120, height: 120, borderRadius: '50%', margin: '0 auto 15px',
                  background: 'var(--surface-light)', border: '2px dashed var(--border-color)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  overflow: 'hidden', cursor: 'pointer', position: 'relative',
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
                    <span className="spinner" style={{ width: 30, height: 30, borderWidth: 3 }} />
                  </div>
                )}
              </div>
              <input type="file" accept="image/*" ref={fileInputRef} style={{ display: 'none' }} onChange={handleFileChange} />
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => fileInputRef.current?.click()}>
                Subir Foto
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
              <div className="form-group">
                <label className="form-label">¿A qué te dedicás? <span style={{ color: 'var(--red)' }}>*</span></label>
                <select name="category_id" className="form-input" value={form.category_id} onChange={handleChange} required>
                  <option value="">Seleccioná un oficio...</option>
                  {categories.map(cat => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Teléfono / WhatsApp <span style={{ color: 'var(--red)' }}>*</span></label>
                <input type="tel" name="phone" className="form-input" placeholder="Ej: 11 1234-5678" value={form.phone} onChange={handleChange} required />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Descripción de tu servicio <span style={{ color: 'var(--red)' }}>*</span></label>
              <textarea name="description" className="form-input" rows={3} placeholder="Contale a tus clientes qué hacés, tu experiencia, etc." value={form.description} onChange={handleChange} required />
            </div>

            <div className="form-group" style={{ marginBottom: '30px' }}>
              <label className="form-label">Tu Ubicación de Trabajo <span style={{ color: 'var(--red)' }}>*</span></label>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-tertiary)', marginBottom: '10px' }}>
                Necesitamos tu ubicación exacta para mostrarte a clientes cercanos.
              </p>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                <button type="button" className="btn btn-secondary" onClick={handleGetCurrentLocation} disabled={isGettingGPS} style={{ flexShrink: 0 }}>
                  {isGettingGPS ? <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> : '📍 Usar Ubicación Actual'}
                </button>
                <input
                  type="text" className="form-input" readOnly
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

            <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={uploadingAvatar || !form.lat}>
              Continuar → Verificación de Identidad
            </button>
          </form>
        )}

        {/* ── STEP 2: Verificación de Identidad ── */}
        {step === 2 && (
          <form onSubmit={handleSubmit}>
            {/* Info box */}
            <div style={{
              padding: 'var(--space-md)',
              background: 'rgba(255,107,53,0.06)',
              border: '1px solid rgba(255,107,53,0.2)',
              borderRadius: 'var(--radius-md)',
              marginBottom: 'var(--space-xl)',
              fontSize: '0.85rem',
              color: 'var(--text-secondary)',
              lineHeight: 1.6,
            }}>
              🔒 <strong>¿Por qué necesitamos esto?</strong><br />
              La verificación de identidad protege tanto a clientes como a prestadores. Tu perfil será visible en las búsquedas una vez que revisemos tus documentos (<strong>proceso de 24-48hs</strong>). Los documentos se almacenan de forma segura y solo son accesibles por el equipo de OfiConnect.
            </div>

            {/* DNI Frente */}
            <div style={{ marginBottom: 'var(--space-lg)' }}>
              <label className="form-label" style={{ marginBottom: 'var(--space-sm)', display: 'block' }}>
                📄 Foto del DNI (frente) <span style={{ color: 'var(--red)' }}>*</span>
              </label>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', marginBottom: 'var(--space-sm)' }}>
                Asegurate de que el número de DNI y tu nombre sean legibles.
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
                <div
                  onClick={() => !uploadingDni && dniInputRef.current?.click()}
                  style={{
                    width: 160, height: 100, borderRadius: 'var(--radius-md)',
                    border: `2px dashed ${verification.id_front_url ? 'rgba(46,204,113,0.5)' : 'var(--border-color)'}`,
                    background: verification.id_front_url ? 'rgba(46,204,113,0.05)' : 'var(--surface)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    cursor: 'pointer', overflow: 'hidden', position: 'relative',
                    flexShrink: 0,
                  }}
                >
                  {verification.id_front_url ? (
                    <img src={verification.id_front_url} alt="DNI" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : uploadingDni ? (
                    <span className="spinner" style={{ width: 24, height: 24, borderWidth: 2 }} />
                  ) : (
                    <div style={{ textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>
                      <div style={{ fontSize: '2rem' }}>🪪</div>
                      <div>Subir foto</div>
                    </div>
                  )}
                </div>
                <div style={{ flex: 1 }}>
                  {verification.id_front_url ? (
                    <div style={{ color: '#2ecc71', fontSize: '0.85rem', fontWeight: 600 }}>✅ DNI cargado correctamente</div>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ marginTop: 8 }}
                    onClick={() => dniInputRef.current?.click()}
                    disabled={uploadingDni}
                  >
                    {verification.id_front_url ? '🔄 Cambiar foto' : '📷 Subir DNI'}
                  </button>
                </div>
                <input
                  type="file" accept="image/*" ref={dniInputRef} style={{ display: 'none' }}
                  onChange={(e) => uploadVerificationDoc(e.target.files[0], 'dni', setUploadingDni, 'id_front_url')}
                />
              </div>
            </div>

            {/* Selfie con DNI */}
            <div style={{ marginBottom: 'var(--space-lg)' }}>
              <label className="form-label" style={{ marginBottom: 'var(--space-sm)', display: 'block' }}>
                🤳 Selfie sosteniéndolo <span style={{ color: 'var(--red)' }}>*</span>
              </label>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', marginBottom: 'var(--space-sm)' }}>
                Tomá una foto tuya sosteniendo el DNI con tu cara y el documento visibles.
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
                <div
                  onClick={() => !uploadingSelfie && selfieInputRef.current?.click()}
                  style={{
                    width: 100, height: 100, borderRadius: '50%',
                    border: `2px dashed ${verification.selfie_url ? 'rgba(46,204,113,0.5)' : 'var(--border-color)'}`,
                    background: verification.selfie_url ? 'rgba(46,204,113,0.05)' : 'var(--surface)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    cursor: 'pointer', overflow: 'hidden', position: 'relative',
                    flexShrink: 0,
                  }}
                >
                  {verification.selfie_url ? (
                    <img src={verification.selfie_url} alt="Selfie" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : uploadingSelfie ? (
                    <span className="spinner" style={{ width: 24, height: 24, borderWidth: 2 }} />
                  ) : (
                    <div style={{ textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>
                      <div style={{ fontSize: '2rem' }}>🤳</div>
                    </div>
                  )}
                </div>
                <div style={{ flex: 1 }}>
                  {verification.selfie_url ? (
                    <div style={{ color: '#2ecc71', fontSize: '0.85rem', fontWeight: 600 }}>✅ Selfie cargada correctamente</div>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ marginTop: 8 }}
                    onClick={() => selfieInputRef.current?.click()}
                    disabled={uploadingSelfie}
                  >
                    {verification.selfie_url ? '🔄 Cambiar selfie' : '📷 Subir selfie'}
                  </button>
                </div>
                <input
                  type="file" accept="image/*" ref={selfieInputRef} style={{ display: 'none' }}
                  onChange={(e) => uploadVerificationDoc(e.target.files[0], 'selfie', setUploadingSelfie, 'selfie_url')}
                />
              </div>
            </div>

            {/* Divider */}
            <div style={{ borderTop: '1px solid var(--border-color)', margin: 'var(--space-xl) 0' }}>
              <div style={{
                display: 'inline-block',
                background: 'var(--bg-card)',
                padding: '0 var(--space-md)',
                marginTop: -12,
                color: 'var(--text-tertiary)',
                fontSize: '0.8rem',
                fontWeight: 600,
              }}>
                CERTIFICACIÓN PROFESIONAL (OPCIONAL)
              </div>
            </div>

            {/* Certificado profesional */}
            <div style={{ marginBottom: 'var(--space-xl)' }}>
              <label className="form-label" style={{ marginBottom: 'var(--space-sm)', display: 'block' }}>
                🎓 Certificado o matrícula profesional
              </label>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', marginBottom: 'var(--space-sm)', lineHeight: 1.6 }}>
                Si tenés un certificado de capacitación, título o matrícula profesional (ej: Curso de Electricista, Matrícula de Gasista), subilo acá para obtener el badge <strong style={{ color: '#818cf8' }}>🎓 Certificado</strong> y mayor visibilidad en los resultados.
              </p>

              {/* Accepted formats info */}
              <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginBottom: 'var(--space-md)', padding: 'var(--space-sm)', background: 'var(--surface)', borderRadius: 'var(--radius-sm)' }}>
                📎 Formatos aceptados: JPG, PNG, PDF • Máximo 10 MB
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => certInputRef.current?.click()}
                  disabled={uploadingCert}
                  style={{
                    border: `1px dashed ${verification.cert_url ? 'rgba(129,140,248,0.5)' : 'var(--border-color)'}`,
                    background: verification.cert_url ? 'rgba(99,102,241,0.06)' : 'transparent',
                    color: verification.cert_url ? '#818cf8' : 'var(--text-secondary)',
                  }}
                >
                  {uploadingCert
                    ? <><span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> Subiendo...</>
                    : verification.cert_url
                      ? '🔄 Cambiar certificado'
                      : '📎 Subir certificado'}
                </button>
                {verification.cert_url && (
                  <span style={{ color: '#818cf8', fontSize: '0.85rem', fontWeight: 600 }}>
                    ✅ Certificado cargado
                  </span>
                )}
              </div>
              <input
                type="file" accept="image/*,application/pdf" ref={certInputRef} style={{ display: 'none' }}
                onChange={(e) => uploadVerificationDoc(e.target.files[0], 'cert', setUploadingCert, 'cert_url')}
              />
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
              <button
                type="submit"
                className="btn btn-primary btn-lg btn-block"
                disabled={loading || uploadingDni || uploadingSelfie || uploadingCert}
              >
                {loading
                  ? <span className="spinner" style={{ width: 24, height: 24, borderWidth: 3 }} />
                  : '✅ Enviar documentos y completar perfil'}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setStep(1); setError(''); }}>
                ← Volver al paso anterior
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
