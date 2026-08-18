import { useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import CaptchaGate from '../components/CaptchaGate';
import Seo from '../components/Seo';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

export default function RegisterPage() {
  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    password: '',
    user_type: 'client'
  });
  const [localLoading, setLocalLoading] = useState(false);
  const [localError, setLocalError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [captchaToken, setCaptchaToken] = useState(null);
  const [captchaPassed, setCaptchaPassed] = useState(false);

  const { register, error, clearError } = useAuth();
  const navigate = useNavigate();

  const handleCaptchaVerified = useCallback((token) => {
    if (token) {
      setCaptchaToken(token);
      setCaptchaPassed(true);
    }
  }, []);

  const handleChange = (e) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError(null);
    clearError();
    setSuccessMessage(null);
    
    if (!acceptedTerms) {
      setLocalError('Debes aceptar los Términos y Condiciones para registrarte.');
      return;
    }

    // Verify captcha
    if (import.meta.env.VITE_TURNSTILE_SITE_KEY) {
      if (!captchaToken) {
        setLocalError('Completá la verificación de seguridad.');
        return;
      }
      const captchaRes = await fetch(`${SUPABASE_URL}/functions/v1/verify-turnstile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: captchaToken }),
      });
      const captchaData = await captchaRes.json();
      if (!captchaData.success) {
        setLocalError('Verificación de seguridad fallada. Intentá de nuevo.');
        setCaptchaToken(null);
        setCaptchaPassed(false);
        return;
      }
    }
    
    setLocalLoading(true);

    try {
      const result = await register(formData);

      if (result?.success) {
        if (result.needsConfirmation) {
          // Email confirmation required — don't navigate, show a message
          setSuccessMessage(
            '¡Cuenta creada! Revisá tu correo y hacé clic en el enlace de confirmación para activar tu cuenta.'
          );
        } else {
          // Auto-confirmed
          // Si es proveedor, llevarlo al Onboarding obligatorio
          navigate(formData.user_type === 'provider' ? '/onboarding' : '/');
        }
      } else {
        setLocalError(error || 'Ocurrió un error al crear la cuenta.');
      }
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setLocalLoading(false);
    }
  };

  // If registration succeeded and needs email confirmation, show success screen
  if (successMessage) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <div className="auth-logo">
            <div className="logo-icon">✅</div>
            <h1>Ofi<span className="text-gradient">Connect</span></h1>
            <p>Verificá tu correo</p>
          </div>
          <div style={{
            background: 'var(--green-10, rgba(34,197,94,0.1))',
            border: '1px solid var(--green, #22c55e)',
            borderRadius: 'var(--radius-md)',
            padding: 'var(--space-lg)',
            textAlign: 'center',
            color: 'var(--text-primary)',
            lineHeight: 1.6,
            marginBottom: 'var(--space-lg)'
          }}>
            <span style={{ fontSize: '2rem', display: 'block', marginBottom: '12px' }}>📧</span>
            <strong>¡Registración exitosa!</strong>
            <p style={{ marginTop: '8px', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              {successMessage}
            </p>
          </div>
          <div className="auth-footer">
            ¿Ya confirmaste? <Link to="/login">Iniciá Sesión</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <Seo title="Crear Cuenta" path="/register" />
      <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">
          <div className="logo-icon">🔧</div>
          <h1>Ofi<span className="text-gradient">Connect</span></h1>
          <p>Creá tu cuenta en segundos</p>
        </div>

        {(localError || error) && (
          <div className="error-alert">
            <span>⚠️</span>
            <span>{localError || error}</span>
            <button onClick={() => { setLocalError(null); clearError(); }} style={{ marginLeft: 'auto', opacity: 0.7 }}>✕</button>
          </div>
        )}

        <CaptchaGate passed={captchaPassed} onVerified={handleCaptchaVerified}>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">¿Cómo querés usar OfiConnect?</label>
            <div className="role-selector">
              <div
                className={`role-option ${formData.user_type === 'client' ? 'selected' : ''}`}
                onClick={() => setFormData(prev => ({ ...prev, user_type: 'client' }))}
              >
                <span className="role-icon">🏠</span>
                <span className="role-name">Cliente</span>
                <span className="role-desc">Busco profesionales</span>
              </div>
              <div
                className={`role-option ${formData.user_type === 'provider' ? 'selected' : ''}`}
                onClick={() => setFormData(prev => ({ ...prev, user_type: 'provider' }))}
              >
                <span className="role-icon">🛠️</span>
                <span className="role-name">Prestador</span>
                <span className="role-desc">Ofrezco servicios</span>
              </div>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Nombre completo</label>
            <input
              id="register-name"
              type="text"
              name="full_name"
              className="form-input"
              placeholder="Tu nombre completo"
              value={formData.full_name}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Email</label>
            <input
              id="register-email"
              type="email"
              name="email"
              className="form-input"
              placeholder="tu@email.com"
              value={formData.email}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Contraseña</label>
            <input
              id="register-password"
              type="password"
              name="password"
              className="form-input"
              placeholder="Mínimo 8 caracteres, 1 mayúscula, 1 número"
              value={formData.password}
              onChange={handleChange}
              required
              minLength={8}
            />
          </div>

          <div className="form-group" style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', marginTop: '10px', marginBottom: '20px' }}>
            <input
              type="checkbox"
              id="terms"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              required
              style={{ marginTop: '4px', cursor: 'pointer', width: '18px', height: '18px' }}
            />
            <label htmlFor="terms" style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
              He leído y acepto los{' '}
              <button
                type="button"
                onClick={() => setShowTermsModal(true)}
                style={{ background: 'none', border: 'none', color: 'var(--blue)', textDecoration: 'underline', cursor: 'pointer', padding: 0, fontWeight: 600 }}
              >
                Términos y Condiciones
              </button>
              {' '}para el uso de la plataforma.
            </label>
          </div>

          <button
            id="register-submit"
            type="submit"
            className="btn btn-primary btn-block btn-lg"
            disabled={localLoading || !acceptedTerms}
          >
            {localLoading ? <span className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }}></span> : 'Crear Cuenta'}
          </button>
        </form>
        </CaptchaGate>

        <div className="auth-footer">
          ¿Ya tenés cuenta? <Link to="/login">Iniciá Sesión</Link>
        </div>
      </div>

      {showTermsModal && (
        <div className="modal-overlay" onClick={() => setShowTermsModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 600, maxHeight: '85vh', overflowY: 'auto' }}>
            <div className="modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2>Términos y Condiciones</h2>
              <button onClick={() => setShowTermsModal(false)} style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer' }}>✕</button>
            </div>
            <div className="modal-body" style={{ lineHeight: 1.6, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              <h3 style={{ color: 'var(--text-primary)', marginTop: '15px' }}>1. Naturaleza del Servicio</h3>
              <p>OfiConnect actúa exclusivamente como un intermediario tecnológico que facilita el contacto entre usuarios (Clientes) y profesionales independientes (Prestadores). OfiConnect no es el empleador ni el contratista directo de los Prestadores.</p>

              <h3 style={{ color: 'var(--text-primary)', marginTop: '15px' }}>2. Exención de Responsabilidad</h3>
              <p>OfiConnect queda estrictamente exento de cualquier responsabilidad por daños, perjuicios, incumplimientos, accidentes, robo, mala praxis o cualquier otro inconveniente que pudiera surgir durante o como consecuencia de los trabajos realizados. Cualquier reclamo, garantía o disputa legal deberá resolverse de forma directa y exclusiva entre el Cliente y el Prestador.</p>

              <h3 style={{ color: 'var(--text-primary)', marginTop: '15px' }}>3. Tarifas y Porcentajes</h3>
              <p>Para el mantenimiento de la plataforma tecnológica, OfiConnect cobra una comisión del <strong>10%</strong> sobre el valor total del trabajo realizado (o retenida a través de la seña, según el modelo aplicable). Este porcentaje es aceptado al momento de utilizar la plataforma y registrarse. Las tarifas pueden estar sujetas a modificaciones notificadas previamente.</p>
              
              <h3 style={{ color: 'var(--text-primary)', marginTop: '15px' }}>4. Veracidad de la Información</h3>
              <p>Los usuarios garantizan que la información proporcionada (identidad, certificaciones, ubicación) es verdadera, exacta y actual, asumiendo plena responsabilidad civil y penal en caso de fraude, engaño o suplantación de identidad.</p>
            </div>
            <div className="modal-actions" style={{ marginTop: '20px', paddingTop: '15px', borderTop: '1px solid var(--border-color)' }}>
              <button className="btn btn-primary btn-block" onClick={() => { setAcceptedTerms(true); setShowTermsModal(false); }}>
                Aceptar Términos
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </>
  );
}
