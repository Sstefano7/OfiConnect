import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isProvider = user?.user_type === 'provider';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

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
            <NavLink to="/chat" className={({ isActive }) => isActive ? 'active' : ''}>
              Mensajes
            </NavLink>
            {isProvider && (
              <NavLink to="/mi-perfil" className={({ isActive }) => isActive ? 'active' : ''}>
                Mi Perfil
              </NavLink>
            )}
            <button onClick={handleLogout}>
              Salir
            </button>
          </div>

          <div className="navbar-user">
            <span className="navbar-user-name">{user?.full_name}</span>
            <div className="navbar-avatar" onClick={() => navigate(isProvider ? '/mi-perfil' : '/')} style={{ cursor: 'pointer', overflow: 'hidden' }}>
              {user?.avatar_url ? (
                <img src={user.avatar_url} alt={user.full_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                initials
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="main-content">
        <Outlet />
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
            <span className="nav-icon">💬</span>
            <span>Chat</span>
            <span className="badge">1</span>
          </NavLink>
          {isProvider ? (
            <NavLink to="/mi-perfil" className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}>
              <span className="nav-icon">🛠️</span>
              <span>Mi Perfil</span>
            </NavLink>
          ) : (
            <button className="mobile-nav-item" onClick={handleLogout}>
              <span className="nav-icon">👤</span>
              <span>Perfil</span>
            </button>
          )}
        </div>
      </nav>
    </div>
  );
}
