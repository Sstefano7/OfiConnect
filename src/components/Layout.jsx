import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Suspense, useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { getInstallPrompt, clearInstallPrompt } from '../main';

export default function Layout() {
  const { user, logout, becomeProvider, totalUnread } = useAuth();
  const navigate = useNavigate();
  const isProvider = user?.user_type === 'provider';
  const [isAdmin, setIsAdmin] = useState(false);
  
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [showInstall, setShowInstall] = useState(false);
  const [becomingProvider, setBecomingProvider] = useState(false);
  const dropdownRef = useRef(null);
  const [installDismissed, setInstallDismissed] = useState(
    localStorage.getItem('install_dismissed') === 'true'
  );

  useEffect(() => {
    const checkPrompt = () => {
      if (getInstallPrompt() && !installDismissed) {
        setShowInstall(true);
      }
    };
    checkPrompt();
    const interval = setInterval(checkPrompt, 3000);
    return () => clearInterval(interval);
  }, [installDismissed]);

  const handleInstall = async () => {
    const prompt = getInstallPrompt();
    if (!prompt) return;
    prompt.prompt();
    const result = await prompt.userChoice;
    if (result.outcome === 'accepted') {
      clearInstallPrompt();
      setShowInstall(false);
    }
  };

  const dismissInstall = () => {
    setShowInstall(false);
    setInstallDismissed(true);
    localStorage.setItem('install_dismissed', 'true');
  };

  const handleLogout = async () => {
    setIsMenuOpen(false);
    await logout();
    navigate('/login');
  };

  const handleBecomeProvider = async () => {
    if (becomingProvider) return;
    setBecomingProvider(true);
    try {
      const result = await becomeProvider();
      if (result?.success) {
        setIsMenuOpen(false);
        navigate('/onboarding');
      } else {
        console.error('becomeProvider falló:', result?.error);
        alert(result?.error || 'No se pudo convertir tu cuenta. Intentá de nuevo.');
      }
    } finally {
      setBecomingProvider(false);
    }
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!user) { setIsAdmin(false); return; }
    const checkAdmin = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const res = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/is-admin`,
          { headers: { Authorization: `Bearer ${session?.access_token}` } }
        );
        const data = await res.json();
        setIsAdmin(data.isAdmin);
      } catch {
        setIsAdmin(false);
      }
    };
    checkAdmin();
  }, [user]);

  const initials = user?.full_name
    ?.split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase() || 'U';

  return (
    <div className="app-layout">
      {/* Navbar */}
      <nav className="navbar">
        <div className="navbar-inner">
          <NavLink to="/" className="navbar-logo">
            <div className="logo-icon">🔧</div>
            <span>Ofi<span className="text-gradient">Connect</span></span>
          </NavLink>

          <div className="navbar-nav">
            <NavLink to="/" className={({ isActive }) => isActive ? 'active' : ''}>
              Inicio
            </NavLink>
            <NavLink to="/search" className={({ isActive }) => isActive ? 'active' : ''}>
              Buscar
            </NavLink>
            <NavLink to="/chat" className={({ isActive }) => isActive ? 'active' : ''} style={{ position: 'relative' }}>
              Mensajes
              {totalUnread > 0 && (
                <span className="badge-dot"></span>
              )}
            </NavLink>
            <NavLink to="/reservas" className={({ isActive }) => isActive ? 'active' : ''}>
              Reservas
            </NavLink>
            {isAdmin && (
              <NavLink to="/admin/verificacion" className={({ isActive }) => isActive ? 'active' : ''} style={{ color: 'var(--orange)', fontWeight: 'bold' }}>
                🛡️ Panel Admin
              </NavLink>
            )}
          </div>

          <div className="navbar-user" ref={dropdownRef} style={{ position: 'relative' }}>
            <span className="navbar-user-name">{user?.full_name}</span>
            <div 
              className="navbar-avatar" 
              onClick={() => setIsMenuOpen(!isMenuOpen)} 
              style={{ cursor: 'pointer', overflow: 'hidden' }}
            >
              {user?.avatar_url ? (
                <img src={user.avatar_url} alt={user.full_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                initials
              )}
            </div>

            {/* Dropdown Menu */}
            {isMenuOpen && (
              <div className="user-dropdown">
                <div className="user-dropdown-header">
                  <strong>{user?.full_name}</strong>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                    {isAdmin ? 'Administrador' : isProvider ? 'Proveedor de Servicio' : 'Cliente'}
                  </span>
                </div>
                {isAdmin && (
                  <button onClick={() => { setIsMenuOpen(false); navigate('/admin/verificacion'); }} className="user-dropdown-item">
                    🛡️ Panel Admin
                  </button>
                )}
                {isProvider && (
                  <button onClick={() => { setIsMenuOpen(false); navigate('/mi-perfil'); }} className="user-dropdown-item">
                    🛠️ Mi Perfil
                  </button>
                )}
                {!isProvider && !isAdmin && (
                  <button
                    onClick={handleBecomeProvider}
                    className="user-dropdown-item"
                    disabled={becomingProvider}
                    style={{ color: 'var(--orange)' }}
                  >
                    {becomingProvider ? 'Convirtiendo...' : '🛠️ Conviértete en prestador'}
                  </button>
                )}
                <button onClick={handleLogout} className="user-dropdown-item" style={{ color: 'var(--red)' }}>
                  🚪 Salir
                </button>
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* Install PWA Banner */}
      {showInstall && (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '10px 16px', gap: 12,
          background: 'linear-gradient(135deg, rgba(255,107,53,0.12), rgba(255,107,53,0.06))',
          borderBottom: '1px solid rgba(255,107,53,0.2)',
          fontSize: '0.85rem',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: '1.4rem' }}>🔧</span>
            <span>Instalá <strong>OfiConnect</strong> en tu celular para acceder más rápido</span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            <button onClick={handleInstall} className="btn btn-primary btn-sm">Instalar</button>
            <button onClick={dismissInstall} className="btn btn-secondary btn-sm" style={{ padding: '4px 10px' }}>Ahora no</button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="main-content">
        <Suspense fallback={
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            padding: '80px 20px', gap: 16,
          }}>
            <div style={{
              width: 56, height: 56, borderRadius: 16,
              background: 'linear-gradient(135deg, var(--orange), #e55a20)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '1.8rem',
              boxShadow: '0 8px 32px rgba(255,107,53,0.3)',
              animation: 'pulse 1.5s ease-in-out infinite',
            }}>
              🔧
            </div>
            <div className="spinner" style={{ width: 32, height: 32, borderWidth: 3 }} />
            <p style={{ color: 'var(--text-tertiary)', fontSize: '0.88rem' }}>OfiConnect</p>
          </div>
        }>
          <Outlet />
        </Suspense>
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="mobile-nav">
        <div className="mobile-nav-inner">
          <NavLink to="/" className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}>
            <span className="nav-icon">🏠</span>
            <span>Inicio</span>
          </NavLink>
          <NavLink to="/search" className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}>
            <span className="nav-icon">🔍</span>
            <span>Buscar</span>
          </NavLink>
          <NavLink to="/chat" className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}>
            <div style={{ position: 'relative' }}>
               <span className="nav-icon">💬</span>
               {totalUnread > 0 && <span className="badge-dot" style={{ top: -2, right: -4 }}></span>}
            </div>
            <span>Chat</span>
          </NavLink>
          <NavLink to="/reservas" className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}>
            <span className="nav-icon">📋</span>
            <span>Reservas</span>
          </NavLink>
          {isAdmin && (
            <NavLink to="/admin/verificacion" className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}>
              <span className="nav-icon">🛡️</span>
              <span>Admin</span>
            </NavLink>
          )}
        </div>
      </nav>

      {/* Footer */}
      <footer style={{
        textAlign: 'center', padding: 'var(--space-lg) var(--space-md)',
        borderTop: '1px solid var(--border-color)',
        fontSize: '0.78rem', color: 'var(--text-tertiary)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 4 }}>
          <span style={{
            width: 24, height: 24, borderRadius: 6,
            background: 'linear-gradient(135deg, var(--orange), #e55a20)',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '0.75rem',
          }}>🔧</span>
          <strong>OfiConnect</strong>
        </div>
        <p>Conectá con el profesional ideal cerca tuyo</p>
        <p style={{ marginTop: 4, opacity: 0.6 }}>© {new Date().getFullYear()} OfiConnect. Todos los derechos reservados.</p>
      </footer>
    </div>
  );
}
