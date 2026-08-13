import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { supabase, supabaseConfigured } from '../lib/supabase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [totalUnread, setTotalUnread] = useState(0);
  const [connectionSlow, setConnectionSlow] = useState(false); // true cuando Supabase tarda (cold start)
  const isMountedRef = useRef(true);

  useEffect(() => () => { isMountedRef.current = false; }, []);

  const PROFILE_TIMEOUT = 8000; // ms — si getProfile excede esto, usa fallback

  // Perfil inmediato desde la sesión/metadata (localStorage, sin red).
  // Permite renderear la app al instante; luego getProfileWithTimeout
  // rellena los datos completos en background.
  const instantProfileFromSession = (sessionUser) => ({
    id: sessionUser.id,
    email: sessionUser.email,
    full_name: sessionUser.user_metadata?.full_name || 'Usuario',
    user_type: sessionUser.user_metadata?.user_type || 'client',
    avatar_url: null
  });

  // Setea el perfil al instante y lo refresca en background con la DB.
  const setProfileFromSession = (sessionUser) => {
    setUser(instantProfileFromSession(sessionUser));
    getProfileWithTimeout(sessionUser).then((profile) => {
      if (isMountedRef.current) setUser(profile);
    });
  };

  // Fetch complete user profile from the database with a timeout.
  // NEVER rejects: if the DB is slow (Supabase cold start) or errors,
  // it falls back to the session metadata so the user is never logged out
  // just because the profile query was slow.
  const getProfileWithTimeout = async (sessionUser) => {
    const fallback = instantProfileFromSession(sessionUser);

    try {
      return await Promise.race([
        getProfile(sessionUser),
        new Promise((_, reject) => setTimeout(() => reject(new Error('getProfile timeout')), PROFILE_TIMEOUT)),
      ]);
    } catch (err) {
      console.warn('getProfile fallback (timeout/error):', err.message);
      return fallback;
    }
  };

  // Fetch complete user profile from the database.
  // IMPORTANT: always returns a user object — never null — so the app never
  // redirects to login when the session is valid but the DB query is slow.
  const getProfile = async (sessionUser) => {
    const fallback = instantProfileFromSession(sessionUser);

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', sessionUser.id)
        .single();

      if (error || !data) {
        console.warn('getProfile fallback (no DB row yet):', error?.message);
        return fallback;
      }

      return {
        id: sessionUser.id,
        email: sessionUser.email,
        full_name: data.full_name || fallback.full_name,
        user_type: data.user_type || fallback.user_type,
        avatar_url: data.avatar_url
      };
    } catch (err) {
      // Network/unexpected error — never block login, use metadata fallback
      console.error('Exception fetching profile (using fallback):', err);
      return fallback;
    }
  };

  // Check initial session & subscribe to auth changes
  useEffect(() => {
    if (!supabaseConfigured) {
      console.warn('⚠️ Supabase no configurado. Saltando autenticación.');
      setLoading(false);
      return;
    }

    let isMounted = true;
    let authTimeout;
    let slowTimeout;

    const setupAuth = async () => {
      setLoading(true);

      // Avisamos al usuario a los 5s que la conexión es lenta (cold start de Supabase).
      // A los 12s desistimos y dejamos la UI libre para no bloquear la pantalla.
      slowTimeout = setTimeout(() => {
        if (isMounted) setConnectionSlow(true);
      }, 5000);

      authTimeout = setTimeout(() => {
        if (isMounted) {
          console.warn('⚠️ Auth initialization timeout (12s) - Posible Cold Start en Supabase.');
          setConnectionSlow(false);
          setLoading(false);
        }
      }, 12000);

      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;

        if (data?.session?.user && isMounted) {
          // Render al instante con el perfil del metadata (localStorage, sin red).
          // El perfil completo de la DB se rellena en background cuando responde.
          setProfileFromSession(data.session.user);
        } else if (isMounted) {
          setUser(null);
        }
      } catch (err) {
        console.error('Auth Init Error:', err);
        if (isMounted) setUser(null);
      } finally {
        clearTimeout(authTimeout);
        clearTimeout(slowTimeout);
        if (isMounted) {
          setConnectionSlow(false);
          setLoading(false);
        }
      }
    };

    setupAuth();

    // Cuando la pestaña vuelve a primer plano, refrescamos la sesión explícitamente.
    // En background los timers se congelan (autoRefreshToken pierde la ventana),
    // así que al volver re-negociamos el refresh token mientras haya red.
    const onVisibilityChange = async () => {
      if (document.visibilityState !== 'visible' || !isMounted) return;
      try {
        const { data } = await supabase.auth.getSession();
        if (data?.session && isMounted) {
          const expiresAt = data.session.expires_at ? data.session.expires_at * 1000 : 0;
          if (expiresAt - Date.now() < 120000) {
            await supabase.auth.refreshSession();
          }
        }
      } catch (err) {
        // Transient network error — no matar la sesión, el próximo refocus reintenta.
        console.warn('Refocus refresh skipped:', err.message);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      // Ignoramos INITIAL_SESSION porque setupAuth ya lo maneja
      if (event === 'INITIAL_SESSION') return;
      
      const isAuthEvent = event === 'SIGNED_IN' || event === 'SIGNED_OUT';
      if (isAuthEvent) setLoading(true);

      try {
        if (session?.user && isMounted) {
          setProfileFromSession(session.user);
        } else if (isMounted) {
          setUser(null);
        }
      } catch (err) {
        console.error('Auth State Change Error:', err);
        if (isMounted) setUser(null);
      } finally {
        if (isMounted) setLoading(false);
      }
    });

    return () => {
      isMounted = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      clearTimeout(authTimeout);
      clearTimeout(slowTimeout);
      subscription?.unsubscribe();
    };
  }, []);

  // Poll over unread messages globally 
  useEffect(() => {
    if (!user) {
      setTotalUnread(0);
      return;
    }
    
    let isMounted = true;
    
    const fetchUnread = async () => {
      try {
        const isProvider = user.user_type === 'provider';
        const unreadColumn = isProvider ? 'unread_provider' : 'unread_client';
        const filterColumn = isProvider ? 'provider_id' : 'client_id';
        
        const { data, error } = await supabase
          .from('conversations')
          .select(unreadColumn)
          .eq(filterColumn, user.id);
          
        if (error) throw error;
        
        const sum = data.reduce((acc, curr) => acc + (curr[unreadColumn] || 0), 0);
        if (isMounted) setTotalUnread(sum);
      } catch (err) {
        console.error('Error fetching unread count:', err);
      }
    };

    fetchUnread();
    
    // Subscribe to realtime conversations table to catch unread increments
    const channel = supabase.channel('global-unread-listener')
      .on('postgres_changes', { 
        event: 'UPDATE', 
        schema: 'public', 
        table: 'conversations',
        filter: user.user_type === 'provider' ? `provider_id=eq.${user.id}` : `client_id=eq.${user.id}`
      }, () => {
        fetchUnread(); // Recalculate on any update to our conversations
      })
      .subscribe();
      
    return () => {
      isMounted = false;
      supabase.removeChannel(channel);
    };
  }, [user]);

  const login = useCallback(async (email, password) => {
    // Do NOT touch global loading here - that would hide the login page while submitting.
    // LoginPage.jsx manages its own localLoading state.
    setError(null);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;
      return true;
    } catch (err) {
      const msg = err.message || '';
      if (msg === 'Invalid login credentials') {
        setError('Credenciales incorrectas. Verificá tu email y contraseña.');
      } else if (msg.includes('Email not confirmed')) {
        setError('Tu cuenta aún no está verificada. Revisá tu correo y hacé clic en el enlace de confirmación.');
      } else {
        setError(msg);
      }
      return false;
    }
  }, []);

  const loginWithGoogle = useCallback(async () => {
    setError(null);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      });
      if (error) throw error;
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    }
  }, []);

  const register = useCallback(async (data) => {
    setError(null);
    try {
      if (data.password.length < 8) {
        throw new Error('La contraseña debe tener al menos 8 caracteres.');
      }
      if (!/[A-Z]/.test(data.password)) {
        throw new Error('La contraseña debe contener al menos una mayúscula.');
      }
      if (!/[a-z]/.test(data.password)) {
        throw new Error('La contraseña debe contener al menos una minúscula.');
      }
      if (!/[0-9]/.test(data.password)) {
        throw new Error('La contraseña debe contener al menos un número.');
      }

      const { data: signUpData, error } = await supabase.auth.signUp({
        email: data.email,
        password: data.password,
        options: {
          data: {
            full_name: data.full_name,
            user_type: data.user_type || 'client'
          }
        }
      });

      if (error) {
        if (error.message.includes('User already registered')) {
          throw new Error('Este correo ya está registrado. Intentá iniciar sesión.');
        }
        throw error;
      }

      // If email confirmation is required, signUpData.session will be null
      const needsConfirmation = !signUpData?.session;
      return { success: true, needsConfirmation };
    } catch (err) {
      setError(err.message);
      return { success: false };
    }
  }, []);

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    // onAuthStateChange will fire and set user to null
    setError(null);
  }, []);

  const userRef = useRef(user);
  userRef.current = user;

  const updateUser = useCallback(async (updates) => {
    const currentUser = userRef.current;
    if (!currentUser) return;
    try {
      const { error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', currentUser.id);
        
      if (error) throw error;
      
      setUser(prev => ({ ...prev, ...updates }));
    } catch (err) {
      console.error('Error updating profile:', err);
    }
  }, []);

  // Convierte una cuenta de cliente a prestador: actualiza el rol en profiles
  // y crea la fila en providers (requiere la policy INSERT de 008_become_provider.sql).
  const becomeProvider = useCallback(async () => {
    const currentUser = userRef.current;
    if (!currentUser) return { success: false, error: 'Sin sesión' };
    try {
      const { error: profileError } = await supabase
        .from('profiles')
        .update({ user_type: 'provider' })
        .eq('id', currentUser.id);
      if (profileError) throw profileError;

      const { error: providerError } = await supabase
        .from('providers')
        .insert({ id: currentUser.id });
      if (providerError) throw providerError;

      setUser(prev => ({ ...prev, user_type: 'provider' }));
      return { success: true };
    } catch (err) {
      console.error('Error becoming provider:', err);
      return { success: false, error: err.message };
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const stableUser = useMemo(() => user, [
    user?.id,
    user?.email,
    user?.full_name,
    user?.user_type,
    user?.avatar_url,
  ]);

  const contextValue = useMemo(() => ({
    user: stableUser,
    loading,
    error,
    login,
    loginWithGoogle,
    register,
    logout,
    clearError,
    updateUser,
    becomeProvider,
    totalUnread,
    connectionSlow,
  }), [
    stableUser,
    loading,
    error,
    login,
    loginWithGoogle,
    register,
    logout,
    clearError,
    updateUser,
    becomeProvider,
    totalUnread,
    connectionSlow,
  ]);

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
