import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase, supabaseConfigured } from '../lib/supabase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Fetch complete user profile from the database
  const getProfile = async (sessionUser) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', sessionUser.id)
        .single();

      if (error) {
        console.error('Error fetching profile:', error);
        // Fallback to metadata if profile row isn't ready yet (e.g. right after signup before trigger finishes)
        return {
          id: sessionUser.id,
          email: sessionUser.email,
          full_name: sessionUser.user_metadata?.full_name || 'Usuario',
          user_type: sessionUser.user_metadata?.user_type || 'client',
          avatar_url: null
        };
      }

      return {
        id: sessionUser.id,
        email: sessionUser.email,
        full_name: data.full_name,
        user_type: data.user_type,
        avatar_url: data.avatar_url
      };
    } catch (err) {
      console.error('Exception fetching profile:', err);
      return null;
    }
  };

  // Check initial session & subscribe to auth changes
  useEffect(() => {
    // If Supabase is not configured, skip auth and let user see the login page
    if (!supabaseConfigured) {
      console.warn('⚠️ Supabase no configurado. Saltando autenticación.');
      setLoading(false);
      return;
    }

    let authTimeout;

    const initializeAuth = async () => {
      setLoading(true);

      // Safety timeout: if getSession() hangs for more than 8 seconds, stop loading
      authTimeout = setTimeout(() => {
        console.warn('⚠️ Auth initialization timed out after 8s');
        setLoading(false);
      }, 8000);

      try {
        const { data, error } = await supabase.auth.getSession();
        
        if (error) throw error;

        if (data?.session?.user) {
          const profile = await getProfile(data.session.user);
          setUser(profile);
        } else {
          setUser(null);
        }
      } catch (err) {
        console.error('Auth Init Error:', err);
        setUser(null);
      } finally {
        clearTimeout(authTimeout);
        setLoading(false);
      }
    };

    initializeAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      // Set loading=true immediately so ProtectedRoute shows spinner while we resolve
      setLoading(true);
      // Per-event safety timeout: if handler hangs, unblock UI after 6 s
      const eventTimeout = setTimeout(() => {
        console.warn('⚠️ onAuthStateChange handler timed out');
        setLoading(false);
      }, 6000);
      try {
        if (session?.user) {
          const profile = await getProfile(session.user);
          setUser(profile);
        } else {
          setUser(null);
        }
      } catch (err) {
        console.error('Auth State Change Error:', err);
      } finally {
        clearTimeout(eventTimeout);
        setLoading(false);
      }
    });

    return () => {
      clearTimeout(authTimeout);
      subscription?.unsubscribe();
    };
  }, []);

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
      setError(
        err.message === 'Invalid login credentials'
          ? 'Credenciales incorrectas. Verificá tu email y contraseña.'
          : err.message
      );
      return false;
    }
  }, []);

  const loginWithGoogle = useCallback(async () => {
    setError(null);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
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
      if (data.password.length < 6) {
        throw new Error('La contraseña debe tener al menos 6 caracteres.');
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

  const updateUser = useCallback(async (updates) => {
    if (!user) return;
    try {
      const { error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', user.id);
        
      if (error) throw error;
      
      // Update local state
      setUser(prev => ({ ...prev, ...updates }));
    } catch (err) {
      console.error('Error updating profile:', err);
    }
  }, [user]);

  const clearError = useCallback(() => setError(null), []);

  return (
    <AuthContext.Provider value={{ user, loading, error, login, loginWithGoogle, register, logout, clearError, updateUser }}>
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
