import { lazy, Suspense, useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import ErrorBoundary from './components/ErrorBoundary';
import BrandLoader from './components/BrandLoader';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const HomePage = lazy(() => import('./pages/HomePage'));
const SearchPage = lazy(() => import('./pages/SearchPage'));
const ProviderDetailPage = lazy(() => import('./pages/ProviderDetailPage'));
const ChatPage = lazy(() => import('./pages/ChatPage'));
const ProviderDashboard = lazy(() => import('./pages/ProviderDashboard'));
const BookingPage = lazy(() => import('./pages/BookingPage'));
const BookingsListPage = lazy(() => import('./pages/BookingsListPage'));
const PaymentResultPage = lazy(() => import('./pages/PaymentResultPage'));
const ProviderOnboarding = lazy(() => import('./pages/ProviderOnboarding'));
const AdminVerificationPage = lazy(() => import('./pages/AdminVerificationPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const TermsPage = lazy(() => import('./pages/TermsPage'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'));

function PageLoader() {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', background: '#0a0a0a' }}>
      <BrandLoader />
    </div>
  );
}

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const [graceExpired, setGraceExpired] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      const t = setTimeout(() => setGraceExpired(true), 800);
      return () => clearTimeout(t);
    }
    setGraceExpired(false);
  }, [loading, user]);

  if (loading || (!user && !graceExpired)) {
    return <PageLoader />;
  }
  
  if (!user) return <Navigate to="/login" replace />;
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>;
}

function PublicRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) return <PageLoader />;
  if (user) return <Navigate to="/" replace />;
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>;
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

      {/* 404 — Alias público (no requiere auth) */}
      <Route path="/terms" element={<TermsPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default function App() {
  return (
    <HelmetProvider>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AuthProvider>
          <ErrorBoundary>
            <AppRoutes />
          </ErrorBoundary>
        </AuthProvider>
      </BrowserRouter>
    </HelmetProvider>
  );
}
