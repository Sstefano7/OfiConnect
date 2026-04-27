import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localLoading, setLocalLoading] = useState(false);
  const [localError, setLocalError] = useState(null);
  const { login, loginWithGoogle, error, clearError, user } = useAuth();

  // Si el usuario ya fue seteado por onAuthStateChange luego del login,
  // el PublicRoute se encarga de redirigir. No navegamos manualmente
  // para evitar la race condition donde user todavía es null.
  useEffect(() => {
    if (user) setLocalLoading(false);
  }, [user]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError(null);
    clearError();
    setLocalLoading(true);
    try {
      const success = await login(email, password);
      // Si el login falló, apagamos el loading.
      // Si tuvo éxito, mantenemos localLoading=true hasta que
      // onAuthStateChange setee el user y PublicRoute redirija.
      if (!success) {
        setLocalLoading(false);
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
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">
          <div className="logo-icon">🔧</div>
          <h1>Ofi<span className="text-gradient">Connect</span></h1>
          <p>Encontrá profesionales cerca tuyo</p>
        </div>

        {(localError || error) && (
          <div className="error-alert">
            <span>⚠️</span>
            <span>{localError || error}</span>
            <button onClick={() => { setLocalError(null); clearError(); }} style={{ marginLeft: 'auto', opacity: 0.7 }}>✕</button>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Email</label>
            <input
              id="login-email"
              type="email"
              className="form-input"
              placeholder="tu@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Contraseña</label>
            <input
              id="login-password"
              type="password"
              className="form-input"
              placeholder="Tu contraseña"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button
            id="login-submit"
            type="submit"
            className="btn btn-primary btn-block btn-lg"
            disabled={localLoading}
          >
            {localLoading ? <span className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }}></span> : 'Iniciar Sesión'}
          </button>
        </form>

        <div className="auth-divider">o continuar con</div>

        <button
          id="login-google"
          className="google-btn"
          onClick={handleGoogle}
          disabled={localLoading}
        >
          <svg width="20" height="20" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
          </svg>
          Google
        </button>

        <div className="auth-footer">
          ¿No tenés cuenta? <Link to="/register">Registrate</Link>
        </div>
      </div>
    </div>
  );
}
