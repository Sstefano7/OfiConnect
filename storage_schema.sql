-- Script de configuración para Supabase Storage: OfiConnect
-- Ejecutar este script en el Editor SQL de Supabase

-- ============== BUCKETS ============== --

-- Crear un bucket público para almacenar las imágenes (avatars, portfolio, reseñas)
INSERT INTO storage.buckets (id, name, public) 
VALUES ('oficonnect-media', 'oficonnect-media', true)
ON CONFLICT (id) DO NOTHING;

-- ============== ROW LEVEL SECURITY (RLS) ============== --

-- 1. Lectura Pública: Archivos fuera de la carpeta verification/ son públicos
CREATE POLICY "Archivos multimedia públicos" 
ON storage.objects FOR SELECT 
USING (
  bucket_id = 'oficonnect-media'
  AND storage.foldername(name)[1] != 'verification'
);

-- 2. Lectura restringida: Solo el dueño puede leer sus documentos de verificación
CREATE POLICY "Documentos de verificación privados" 
ON storage.objects FOR SELECT 
USING (
  bucket_id = 'oficonnect-media'
  AND storage.foldername(name)[1] = 'verification'
  AND auth.uid() = owner
);

-- 2. Subida Restringida: Solo usuarios autenticados pueden subir archivos
CREATE POLICY "Usuarios autenticados pueden subir archivos" 
ON storage.objects FOR INSERT 
WITH CHECK (
  bucket_id = 'oficonnect-media' 
  AND auth.role() = 'authenticated'
);

-- 3. Edición/Borrado: Solo el dueño (quien la subió) puede actualizar o borrar la imagen
CREATE POLICY "Usuarios pueden actualizar sus propios archivos" 
ON storage.objects FOR UPDATE 
USING (
  bucket_id = 'oficonnect-media' 
  AND auth.uid() = owner
);

CREATE POLICY "Usuarios pueden borrar sus propios archivos" 
ON storage.objects FOR DELETE 
USING (
  bucket_id = 'oficonnect-media' 
  AND auth.uid() = owner
);
