-- Habilitar realtime para las tablas del chat.
-- Las tablas creadas via SQL Editor NO se agregan solas a supabase_realtime,
-- por eso los mensajes no se actualizaban en vivo (habia que salir y reentrar).
-- Ejecutar en el SQL Editor de Supabase.

alter publication supabase_realtime add table public.conversations;
alter publication supabase_realtime add table public.messages;

-- Verificar:
-- select tablename from pg_publication_tables where pubname = 'supabase_realtime';