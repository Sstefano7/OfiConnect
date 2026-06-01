import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Suspense, useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

export default function Layout() {
  const { user, logout, totalUnread } = useAuth();
  const navigate = useNavigate();
  const isProvider = user?.user_type === 'provider';
  const [isAdmin, setIsAdmin] = useState(false);
  
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const dropdownRef = useRef(null);

  const handleLogout = async () => {
    setIsMenuOpen(false);
    await logout();
    navigate('/login');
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
                <button onClick={handleLogout} className="user-dropdown-item" style={{ color: 'var(--red)' }}>
                  🚪 Salir
                </button>
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="main-content">
        <Suspense fallback={
          <div style={{ display: 'flex', justifyContent: 'center', padding: '60px 0' }}>
            <div className="spinner" style={{ width: 40, height: 40, borderWidth: 3 }}></div>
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
    </div>
  );
}
