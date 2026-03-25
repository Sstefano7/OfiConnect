import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function RegisterPage() {
  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    password: '',
    user_type: 'client'
  });
  const { register, loading, error, clearError } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const success = await register(formData);
    if (success) {
      navigate(formData.user_type === 'provider' ? '/mi-perfil' : '/');
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">
          <div className="logo-icon">🔧</div>
          <h1>Ofi<span className="text-gradient">Connect</span></h1>
          <p>Creá tu cuenta en segundos</p>
        </div>

        {error && (
          <div className="error-alert">
            <span>⚠️</span>
            <span>{error}</span>
            <button onClick={clearError} style={{ marginLeft: 'auto', opacity: 0.7 }}>✕</button>
          </div>
        )}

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
              placeholder="Mínimo 6 caracteres"
              value={formData.password}
              onChange={handleChange}
              required
              minLength={6}
            />
          </div>

          <button
            id="register-submit"
            type="submit"
            className="btn btn-primary btn-block btn-lg"
            disabled={loading}
          >
            {loading ? <span className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }}></span> : 'Crear Cuenta'}
          </button>
        </form>

        <div className="auth-footer">
          ¿Ya tenés cuenta? <Link to="/login">Iniciá Sesión</Link>
        </div>
      </div>
    </div>
  );
}
