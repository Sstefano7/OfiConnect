import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import HomePage from './pages/HomePage';
import SearchPage from './pages/SearchPage';
import ProviderDetailPage from './pages/ProviderDetailPage';
import ChatPage from './pages/ChatPage';
import ProviderDashboard from './pages/ProviderDashboard';
import BookingPage from './pages/BookingPage';
import BookingsListPage from './pages/BookingsListPage';
import PaymentResultPage from './pages/PaymentResultPage';
import ProviderOnboarding from './pages/ProviderOnboarding';
import AdminVerificationPage from './pages/AdminVerificationPage';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const [graceExpired, setGraceExpired] = useState(false);

  // Grace period: esperamos 800ms antes de redirigir cuando user=null y loading=false.
  // Esto evita redirigir prematuramente mientras el listener PKCE procesa la sesión.
  useEffect(() => {
    if (!loading && !user) {
      const t = setTimeout(() => setGraceExpired(true), 800);
      return () => clearTimeout(t);
    }
    // Resetear si user o loading cambian
    setGraceExpired(false);
  }, [loading, user]);

  if (loading || (!user && !graceExpired)) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <div className="spinner" style={{ width: 40, height: 40, borderWidth: 3 }}></div>
      </div>
    );
  }
  
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function PublicRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <div className="spinner" style={{ width: 40, height: 40, borderWidth: 3 }}></div>
      </div>
    );
  }

  if (user) return <Navigate to="/" replace />;
  return children;
}


function AppRoutes() {
  return (
    <Routes>
      {/* Public Routes */}
      <Route path="/login" element={<PublicRoute><LoginPage /></PublicRoute>} />
      <Route path="/register" element={<PublicRoute><RegisterPage /></PublicRoute>} />

      {/* Protected Routes */}
      <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
        {/* Provider Only Routes */}
        <Route path="mi-perfil" element={<ProviderDashboard />} />
        <Route path="onboarding" element={<ProviderOnboarding />} />
        <Route index element={<HomePage />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="provider/:id" element={<ProviderDetailPage />} />
        <Route path="chat" element={<ChatPage />} />
        <Route path="chat/:providerId" element={<ChatPage />} />
        <Route path="checkout/:bookingId" element={<BookingPage />} />
        <Route path="reservas" element={<BookingsListPage />} />
        <Route path="payment-result" element={<PaymentResultPage />} />
        <Route path="admin/verificacion" element={<AdminVerificationPage />} />
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
