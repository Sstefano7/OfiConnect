import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import CaptchaGate from '../components/CaptchaGate';
import Seo from '../components/Seo';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localLoading, setLocalLoading] = useState(false);
  const [localError, setLocalError] = useState(null);
  const [captchaToken, setCaptchaToken] = useState(null);
  const [captchaPassed, setCaptchaPassed] = useState(false);
  const { login, loginWithGoogle, error, clearError, user } = useAuth();

  useEffect(() => {
    if (user) setLocalLoading(false);
  }, [user]);

  const handleCaptchaVerified = useCallback((token) => {
    if (token) {
      setCaptchaToken(token);
      setCaptchaPassed(true);
    }
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError(null);
    clearError();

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
      const success = await login(email, password);
      setLocalLoading(false);
      if (!success) {
        return;
      }
    } catch (err) {
      setLocalError(err.message);
      setLocalLoading(false);
    }
  };

  const handleGoogle = async () => {
    setLocalLoading(true);
    await loginWithGoogle();
    setLocalLoading(false);
  };

  return (
    <>
      <Seo title="Iniciar Sesión" path="/login" />
      <div className="auth-page" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'var(--space-lg)', background: 'linear-gradient(135deg, #0a0a0a 0%, #1a1a2e 50%, #0a0a0a 100%)' }}>
        <div style={{
        width: '100%', maxWidth: 420,
        animation: 'slideUp 0.4s ease',
      }}>
        {/* Logo / Branding Header */}
        <div style={{ textAlign: 'center', marginBottom: 'var(--space-xl)' }}>
          <div style={{
            width: 64, height: 64, borderRadius: 18,
            background: 'linear-gradient(135deg, var(--orange), #e55a20)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 12px',
            fontSize: '2rem',
            boxShadow: '0 8px 32px rgba(255,107,53,0.3)',
          }}>
            🔧
          </div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 800, letterSpacing: '-0.02em' }}>
            Ofi<span className="text-gradient">Connect</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', marginTop: 4 }}>
            Conectá con el profesional ideal cerca tuyo
          </p>
        </div>

        {/* Card */}
        <div className="card" style={{
          padding: 'var(--space-xl) var(--space-xl) var(--space-lg)',
          border: '1px solid var(--border-color)',
          background: 'rgba(18,18,18,0.8)',
          backdropFilter: 'blur(12px)',
        }}>
          <CaptchaGate passed={captchaPassed} onVerified={handleCaptchaVerified}>
          {/* Welcome message */}
          <div style={{ marginBottom: 'var(--space-lg)' }}>
            <h2 style={{ fontSize: '1.2rem', fontWeight: 700, marginBottom: 4 }}>
              👋 ¡Bienvenido de vuelta!
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
              Ingresá tus datos para continuar
            </p>
          </div>

          {/* Error */}
          {(localError || error) && (
            <div className="error-alert" style={{ animation: 'slideUp 0.2s ease' }}>
              <span>⚠️</span>
              <span>{localError || error}</span>
              <button onClick={() => { setLocalError(null); clearError(); }} style={{ marginLeft: 'auto', opacity: 0.7, background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}>✕</button>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">📧 Email</label>
              <input
                id="login-email"
                type="email"
                className="form-input"
                placeholder="tu@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>

            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="form-label">🔒 Contraseña</label>
                <button
                  type="button"
                  style={{
                    background: 'none', border: 'none', color: 'var(--orange)',
                    fontSize: '0.78rem', cursor: 'pointer', padding: 0,
                    textDecoration: 'underline', textUnderlineOffset: 2,
                  }}
                  onClick={() => alert('Función próximamente. Contactanos para recuperar tu acceso.')}
                >
                  Olvidé mi contraseña
                </button>
              </div>
              <input
                id="login-password"
                type="password"
                className="form-input"
                placeholder="Tu contraseña"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>

            <button
              id="login-submit"
              type="submit"
              className="btn btn-primary btn-block btn-lg"
              disabled={localLoading}
              style={{
                background: localLoading ? 'var(--text-tertiary)' : 'linear-gradient(135deg, var(--orange), #e55a20)',
                opacity: localLoading ? 0.7 : 1,
                transition: 'all 0.2s',
                marginTop: 'var(--space-sm)',
              }}
            >
              {localLoading ? (
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <span className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }}></span>
                  Ingresando...
                </span>
              ) : 'Iniciar Sesión'}
            </button>
          </form>

          {/* Divider */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 'var(--space-md)',
            margin: 'var(--space-lg) 0',
            color: 'var(--text-tertiary)', fontSize: '0.82rem',
          }}>
            <div style={{ flex: 1, height: 1, background: 'var(--border-color)' }} />
            <span>o continuar con</span>
            <div style={{ flex: 1, height: 1, background: 'var(--border-color)' }} />
          </div>

          {/* Google Button */}
          <button
            id="login-google"
            className="btn btn-block btn-lg"
            onClick={handleGoogle}
            disabled={localLoading}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
              padding: '12px 16px',
              background: 'white',
              color: '#333',
              border: '1px solid #ddd',
              borderRadius: 'var(--radius-md)',
              fontWeight: 600,
              fontSize: '0.95rem',
              cursor: localLoading ? 'not-allowed' : 'pointer',
              opacity: localLoading ? 0.6 : 1,
              transition: 'all 0.2s',
              width: '100%',
            }}
            onMouseOver={(e) => { if (!localLoading) { e.currentTarget.style.background = '#f5f5f5'; e.currentTarget.style.borderColor = '#ccc'; } }}
            onMouseOut={(e) => { e.currentTarget.style.background = 'white'; e.currentTarget.style.borderColor = '#ddd'; }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            Continuar con Google
          </button>

          {/* Register link */}
          <div style={{ textAlign: 'center', marginTop: 'var(--space-lg)', color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
            ¿No tenés cuenta?{' '}
            <Link to="/register" style={{ color: 'var(--orange)', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 2 }}>
              Crear cuenta
            </Link>
          </div>
        </CaptchaGate>
      </div>

        {/* Security footer */}
        <div style={{ textAlign: 'center', marginTop: 'var(--space-lg)', color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>
          <p style={{ marginBottom: 4 }}>🔒 Tus datos están seguros con nosotros</p>
          <Link to="/" style={{ color: 'var(--text-tertiary)', textDecoration: 'underline', textUnderlineOffset: 2 }}>
            Términos y condiciones
          </Link>
        </div>
      </div>
    </div>
    </>
  );
}
