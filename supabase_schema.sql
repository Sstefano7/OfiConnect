-- Script de inicialización para Supabase: OfiConnect
-- Ejecutar todo este script en el Editor SQL de Supabase

-- ============== TABLAS ============== --

-- 1. Perfiles de usuario públicos y privados (Extiende Supabase Auth)
CREATE TABLE public.profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  full_name TEXT,
  user_type TEXT CHECK (user_type IN ('client', 'provider')) DEFAULT 'client',
  avatar_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. Categorías de oficios
CREATE TABLE public.categories (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  icon TEXT,
  color TEXT,
  description TEXT
);

-- 3. Perfiles de prestadores (Datos específicos extendidos)
CREATE TABLE public.providers (
  id UUID REFERENCES public.profiles(id) ON DELETE CASCADE PRIMARY KEY,
  category_id INTEGER REFERENCES public.categories(id) ON DELETE SET NULL,
  description TEXT,
  experience_years INTEGER DEFAULT 0,
  is_available BOOLEAN DEFAULT true,
  rating DECIMAL(3,2) DEFAULT 0.0,
  review_count INTEGER DEFAULT 0,
  jobs_completed INTEGER DEFAULT 0,
  phone TEXT,
  lat DECIMAL(9,6),
  lng DECIMAL(9,6),
  coverage_radius INTEGER DEFAULT 5, -- Radio en KM
  photos TEXT[] DEFAULT '{}' -- URLs de imágenes en el storage
);

-- 4. Reseñas
CREATE TABLE public.reviews (
  id SERIAL PRIMARY KEY,
  client_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider_id UUID REFERENCES public.providers(id) ON DELETE CASCADE,
  rating INTEGER CHECK (rating >= 1 AND rating <= 5) NOT NULL,
  comment TEXT,
  images JSONB DEFAULT '[]'::jsonb, -- Array de objetos con imágenes ({url, caption})
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ============== ROW LEVEL SECURITY (RLS) ============== --

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

-- Categorías (Todos pueden ver, solo admin inserta)
CREATE POLICY "Categorías visibles para todos" ON public.categories FOR SELECT USING (true);

-- Perfiles (Todos pueden ver perfiles, solo el dueño puede modificar)
CREATE POLICY "Perfiles visibles para todos" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "Usuarios pueden actualizar su propio perfil" ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- Proveedores (Todos pueden ver info básica, solo el dueño puede modificar su data de proveedor)
-- NOTA: El campo phone NO debe incluirse en queries SELECT públicas.
-- Para obtener el teléfono, usar una Edge Function que verifique que el usuario
-- tiene una relación activa (booking confirmado) con el proveedor.
CREATE POLICY "Proveedores visibles para todos" ON public.providers FOR SELECT USING (true);
CREATE POLICY "Proveedores pueden modificar su perfil comercial" ON public.providers FOR UPDATE USING (auth.uid() = id);

-- Reseñas (Todos pueden ver, clientes pueden crear si están auth)
CREATE POLICY "Reseñas visibles para todos" ON public.reviews FOR SELECT USING (true);
CREATE POLICY "Clientes autenticados pueden crear reseñas" ON public.reviews FOR INSERT WITH CHECK (auth.uid() = client_id);


-- ============== TRIGGERS ============== --

-- Crear perfil automáticamente al registrar un nuevo usuario en supabase auth
CREATE OR REPLACE FUNCTION public.handle_new_user() 
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, user_type)
  VALUES (new.id, new.raw_user_meta_data->>'full_name', COALESCE(new.raw_user_meta_data->>'user_type', 'client'));
  
  -- Si es proveedor, crear también su registro en providers
  IF (new.raw_user_meta_data->>'user_type' = 'provider') THEN
    INSERT INTO public.providers (id) VALUES (new.id);
  END IF;
  
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();


-- ============== DATOS MOCK (CATEGORÍAS) ============== --

INSERT INTO public.categories (id, name, icon, color, description) VALUES
(1, 'Plomería', '🔧', '#FF6B35', 'Reparaciones de agua, cañerías y desagües'),
(2, 'Electricidad', '⚡', '#FFD700', 'Instalaciones y reparaciones eléctricas'),
(3, 'Gasista', '🔥', '#FF4757', 'Instalaciones y reparaciones de gas'),
(4, 'Carpintería', '🪚', '#8B6914', 'Muebles, puertas y reparaciones en madera'),
(5, 'Pintura', '🎨', '#FF69B4', 'Pintura interior y exterior'),
(6, 'Cerrajería', '🔑', '#9B59B6', 'Cerraduras, llaves y seguridad'),
(7, 'Albañilería', '🧱', '#E67E22', 'Construcción y reparaciones generales'),
(8, 'Aire Acondicionado', '❄️', '#3498DB', 'Instalación y mantenimiento de A/C');
