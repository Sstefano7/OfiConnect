-- ============================================================
-- OfiConnect – Tablas de Conversaciones y Mensajes
-- Ejecutar en el Editor SQL de Supabase
-- ============================================================

-- 1. Conversaciones (un registro por par cliente-proveedor)
CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  client_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  provider_id UUID REFERENCES public.providers(id) ON DELETE CASCADE NOT NULL,
  last_message TEXT DEFAULT '',
  last_message_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  unread_client INTEGER DEFAULT 0,    -- mensajes no leídos por el cliente
  unread_provider INTEGER DEFAULT 0,  -- mensajes no leídos por el proveedor
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  UNIQUE(client_id, provider_id)
);

-- Si la tabla ya existe, agregar las columnas (idempotente)
ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS unread_client INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS unread_provider INTEGER DEFAULT 0;

-- 2. Mensajes
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  conversation_id UUID REFERENCES public.conversations(id) ON DELETE CASCADE NOT NULL,
  sender_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  text TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- RLS
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- Conversaciones: solo los participantes pueden ver/editar
CREATE POLICY "Ver propias conversaciones" ON public.conversations
  FOR SELECT USING (auth.uid() = client_id OR auth.uid() = provider_id);

CREATE POLICY "Crear conversación como cliente" ON public.conversations
  FOR INSERT WITH CHECK (auth.uid() = client_id);

CREATE POLICY "Actualizar conversación propia" ON public.conversations
  FOR UPDATE USING (auth.uid() = client_id OR auth.uid() = provider_id);

-- Mensajes: solo participantes de la conversación
CREATE POLICY "Ver mensajes de mis conversaciones" ON public.messages
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id
      AND (c.client_id = auth.uid() OR c.provider_id = auth.uid())
    )
  );

CREATE POLICY "Enviar mensajes en mis conversaciones" ON public.messages
  FOR INSERT WITH CHECK (
    auth.uid() = sender_id AND
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id
      AND (c.client_id = auth.uid() OR c.provider_id = auth.uid())
    )
  );
