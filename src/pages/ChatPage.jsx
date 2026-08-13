import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

import { detectContactInfo } from '../lib/contactFilter';
import { releaseBookingPayment } from '../services/mercadopago';
import BrandLoader from '../components/BrandLoader';

export default function ChatPage() {
  const { providerId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [activeChatId, setActiveChatId] = useState(null);
  const [chats, setChats] = useState([]);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [loadingChats, setLoadingChats] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [showQuoteModal, setShowQuoteModal] = useState(false);
  const [quoteForm, setQuoteForm] = useState({ description: '', amount: '', date: '', time: '', location: '' });
  const [sendingQuote, setSendingQuote] = useState(false);
  const [bookingStatuses, setBookingStatuses] = useState({}); // { [bookingId]: status }
  const messagesEndRef = useRef(null);
  const realtimeRef = useRef(null);
  const privacyInsertedRef = useRef({});
  const blockedAttemptsRef = useRef({});
  const [blockedToast, setBlockedToast] = useState('');

  const isProvider = user?.user_type === 'provider';

  // activeChat se deriva de chats + activeChatId
  const activeChat = chats.find(c => c.id === activeChatId) ?? null;

  // ── Mapper: convierte fila de DB → objeto de chat para el estado ──────────
  const mapClientChat = (c) => ({
    id: c.id,
    provider_id: c.provider_id,
    provider_name: c.providers?.profiles?.full_name || 'Prestador',
    provider_category: c.providers?.categories?.name || 'Servicio',
    last_message: c.last_message || '',
    timestamp: c.last_message_at
      ? new Date(c.last_message_at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
      : '',
  });

  const mapProviderChat = (c) => ({
    id: c.id,
    other_id: c.client_id,
    provider_name: c.profiles?.full_name || 'Cliente',
    provider_category: 'Cliente',
    last_message: c.last_message || '',
    timestamp: c.last_message_at
      ? new Date(c.last_message_at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
      : '',
  });

  // ── Merge helper: agrega/actualiza chats sin borrar los existentes ─────────
  const mergeChat = useCallback((newChat) => {
    setChats(prev => {
      const idx = prev.findIndex(c => c.id === newChat.id);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = { ...prev[idx], ...newChat };
        return updated;
      }
      return [newChat, ...prev];
    });
  }, []);

  // ── Cargar TODAS las conversaciones ──────────────────────────────────────
  const loadConversations = useCallback(async () => {
    if (!user) return;
    setLoadingChats(true);
    try {
      const query = isProvider
        ? supabase
            .from('conversations')
            .select(`id, client_id, last_message, last_message_at, profiles!conversations_client_id_fkey(full_name)`)
            .eq('provider_id', user.id)
            .order('last_message_at', { ascending: false })
        : supabase
            .from('conversations')
            .select(`id, provider_id, last_message, last_message_at, providers(profiles(full_name), categories(name))`)
            .eq('client_id', user.id)
            .order('last_message_at', { ascending: false });

      const { data, error } = await query;
      if (error) throw error;

      // MERGE: no reemplazar — fusionar con el estado actual para no
      // borrar conversaciones recién creadas que todavía no están guardadas en DB
      const fetched = (data || []).map(isProvider ? mapProviderChat : mapClientChat);
      setChats(prev => {
        const fetchedIds = new Set(fetched.map(c => c.id));
        // Conversaciones que solo existen en estado local (recién creadas)
        const localOnly = prev.filter(c => !fetchedIds.has(c.id));
        return [...fetched, ...localOnly];
      });
    } catch (err) {
      console.error('Error cargando conversaciones:', err);
    } finally {
      setLoadingChats(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, isProvider]);

  // ── Efecto inicial: cargar lista de conversaciones ───────────────────────
  // Para PROVEEDORES: siempre carga (ellos nunca usan openConversation)
  // Para CLIENTES sin providerId: carga normal
  // Para CLIENTES con providerId: openConversation se encarga (evita race condition)
  useEffect(() => {
    if (!user) return;
    if (!isProvider && providerId) return; // Cliente con providerId → openConversation lo maneja
    loadConversations();
  }, [user?.id, isProvider, loadConversations]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Abrir/crear conversación cuando se navega con providerId ─────────────
  useEffect(() => {
    if (!providerId || !user || isProvider) return;

    const openConversation = async () => {
      try {
        // 1. Buscar conversación existente con todos los datos necesarios
        const { data: existing } = await supabase
          .from('conversations')
          .select(`
            id, provider_id, last_message, last_message_at,
            providers ( profiles(full_name), categories(name) )
          `)
          .eq('client_id', user.id)
          .eq('provider_id', providerId)
          .maybeSingle();

        if (existing) {
          // Agregar al estado (o actualizar si ya existe) y activar
          mergeChat(mapClientChat(existing));
          setActiveChatId(existing.id);
          setLoadingChats(false);
          // Cargar resto de conversaciones en segundo plano
          loadConversations();
          return;
        }

        // 2. No existe → buscar info del proveedor y crear conversación
        const { data: provData, error: provErr } = await supabase
          .from('providers')
          .select('id, profiles(full_name), categories(name)')
          .eq('id', providerId)
          .maybeSingle();

        if (provErr || !provData) {
          console.error('Proveedor no encontrado:', providerId);
          setLoadingChats(false);
          return;
        }

        const { data: newConv, error: convErr } = await supabase
          .from('conversations')
          .insert({ client_id: user.id, provider_id: providerId, last_message: '' })
          .select('id')
          .single();

        if (convErr) throw convErr;

        // Send privacy auto-message when conversation is first created
        const privacyMessage = '🔒 Este chat es privado y seguro. OfiConnect protege tus datos de contacto. Toda comunicación sobre el servicio debe hacerse aquí.';
        await supabase.from('messages').insert({
          conversation_id: newConv.id,
          sender_id: user.id,
          text: `[SYSTEM] ${privacyMessage}`,
        });
        await supabase.from('conversations').update({
          last_message: '🔒 Chat protegido',
          last_message_at: new Date().toISOString(),
        }).eq('id', newConv.id);

        const newChat = {
          id: newConv.id,
          provider_id: providerId,
          provider_name: provData.profiles?.full_name || 'Prestador',
          provider_category: provData.categories?.name || 'Servicio',
          last_message: '',
          timestamp: '',
        };

        // Agregar al estado y activar
        mergeChat(newChat);
        setActiveChatId(newConv.id);
        setLoadingChats(false);
        // Cargar resto de conversaciones en segundo plano
        loadConversations();
      } catch (err) {
        console.error('Error abriendo conversación:', err);
        setLoadingChats(false);
      }
    };

    openConversation();
  }, [providerId, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Cargar mensajes + Realtime cuando cambia el chat activo ──────────────
  useEffect(() => {
    if (!activeChatId || !user) { setMessages([]); return; }

    const loadMessages = async () => {
      setLoadingMessages(true);
      try {
        const { data, error } = await supabase
          .from('messages')
          .select('id, sender_id, text, created_at')
          .eq('conversation_id', activeChatId)
          .order('created_at', { ascending: true });

        if (error) throw error;
        setMessages((data || []).map(m => ({
          id: m.id,
          sender: m.sender_id === user.id ? 'me' : 'other',
          text: m.text,
          time: new Date(m.created_at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
        })));

        // Fetchear status real de todas las cotizaciones en esta conversación
        const quoteMessages = (data || []).filter(m => m.text.startsWith('[QUOTE]'));
        if (quoteMessages.length > 0) {
          const bookingIds = quoteMessages.map(m => {
            try { return JSON.parse(m.text.replace('[QUOTE]', '')).booking_id; } catch { return null; }
          }).filter(Boolean);

          if (bookingIds.length > 0) {
            const { data: bookings } = await supabase
              .from('bookings')
              .select('id, status')
              .in('id', bookingIds);
            if (bookings) {
              const statusMap = {};
              bookings.forEach(b => { statusMap[b.id] = b.status; });
              setBookingStatuses(prev => ({ ...prev, ...statusMap }));
            }
          }
        }
        
        // Reset unread count for current user
        const unreadColumn = isProvider ? 'unread_provider' : 'unread_client';
        await supabase.from('conversations').update({ [unreadColumn]: 0 }).eq('id', activeChatId);
      } catch (err) {
        console.error('Error cargando mensajes:', err);
      } finally {
        setLoadingMessages(false);
      }
    };

    const insertPrivacyMessageIfNeeded = async () => {
      const { data: msgCheck, error: msgErr } = await supabase
        .from('messages')
        .select('id')
        .eq('conversation_id', activeChatId)
        .limit(1);

      if (!msgErr && (!msgCheck || msgCheck.length === 0) && !privacyInsertedRef.current[activeChatId]) {
        privacyInsertedRef.current[activeChatId] = true;
        const privacyMessage = '🔒 Este chat es privado y seguro. OfiConnect protege tus datos de contacto. Toda comunicación sobre el servicio debe hacerse aquí.';
        await supabase.from('messages').insert({
          conversation_id: activeChatId,
          sender_id: user.id,
          text: `[SYSTEM] ${privacyMessage}`,
        });
        await supabase.from('conversations').update({
          last_message: '🔒 Chat protegido',
          last_message_at: new Date().toISOString(),
        }).eq('id', activeChatId);
        // Reload messages after insert
        loadMessages();
      }
    };

    loadMessages();
    insertPrivacyMessageIfNeeded();

    // Realtime: mensajes nuevos en este chat
    if (realtimeRef.current) supabase.removeChannel(realtimeRef.current);

    realtimeRef.current = supabase
      .channel(`messages:${activeChatId}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'messages',
        filter: `conversation_id=eq.${activeChatId}`,
      }, (payload) => {
        const m = payload.new;
        setMessages(prev => {
          if (prev.find(msg => msg.id === m.id)) return prev;
          return [...prev, {
            id: m.id,
            sender: m.sender_id === user.id ? 'me' : 'other',
            text: m.text,
            time: new Date(m.created_at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
          }];
        });
        // Push notification when tab is hidden
        if (document.hidden && m.sender_id !== user.id && 'Notification' in window && Notification.permission === 'granted') {
          const body = m.text.startsWith('[QUOTE]')
            ? '📋 Recibiste un presupuesto nuevo'
            : m.text.startsWith('[SYSTEM]')
              ? m.text.replace('[SYSTEM]', '').trim()
              : m.text;
          new Notification('OfiConnect - Nuevo mensaje', { body, icon: '/favicon.ico' });
        }
      })
      .subscribe();

    return () => {
      if (realtimeRef.current) { supabase.removeChannel(realtimeRef.current); realtimeRef.current = null; }
    };
  }, [activeChatId, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fallback: si el realtime no está activo (tablas sin publicación), polleamos
  // mensajes cada 7s para que el chat se actualice solo sin salir y reentrar.
  useEffect(() => {
    if (!activeChatId || !user) return;

    const pollMessages = async () => {
      try {
        const { data, error } = await supabase
          .from('messages')
          .select('id, sender_id, text, created_at')
          .eq('conversation_id', activeChatId)
          .order('created_at', { ascending: true });
        if (error) throw error;

        setMessages(prev => {
          const existingIds = new Set(prev.map(m => m.id));
          const incoming = (data || []).map(m => ({
            id: m.id,
            sender: m.sender_id === user.id ? 'me' : 'other',
            text: m.text,
            time: new Date(m.created_at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
          }));
          const merged = [...prev];
          let added = false;
          incoming.forEach(m => {
            if (!existingIds.has(m.id)) { merged.push(m); added = true; }
          });
          return added ? merged : prev;
        });
      } catch (err) {
        console.warn('Chat poll fallback:', err.message);
      }
    };

    const interval = setInterval(pollMessages, 7000);
    return () => { clearInterval(interval); };
  }, [activeChatId, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-scroll al último mensaje
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  // ── Enviar mensaje ────────────────────────────────────────────────────────
  const handleSend = useCallback(async (e) => {
    e.preventDefault();
    if (!newMessage.trim() || !activeChatId || !user || sending) return;
    const text = newMessage.trim();

    // Detectar intento de compartir contacto
    const threats = detectContactInfo(text);
    if (threats.length > 0) {
      const convId = activeChatId;
      const attempts = (blockedAttemptsRef.current[convId] || 0) + 1;
      blockedAttemptsRef.current[convId] = attempts;
      setNewMessage('');
      setBlockedToast(`📵 No está permitido compartir ${threats.join(', ')}. Usá el chat de la plataforma.`);
      setTimeout(() => setBlockedToast(''), 4000);

      // System message after 3 blocked attempts
      if (attempts === 3) {
        try {
          await supabase.from('messages').insert({
            conversation_id: convId,
            sender_id: user.id,
            text: '[SYSTEM] ⚠️ Esta conversación está siendo monitoreada. Compartir datos de contacto viola las normas de OfiConnect.',
          });
          await supabase.from('conversations').update({
            last_message: '⚠️ Se detectaron intentos de compartir contacto',
            last_message_at: new Date().toISOString(),
          }).eq('id', convId);
        } catch (err) {
          console.error('Error inserting warning:', err);
        }
      }
      return;
    }

    setNewMessage('');
    setSending(true);
    try {
      const { data, error } = await supabase
        .from('messages')
        .insert({ conversation_id: activeChatId, sender_id: user.id, text })
        .select('id, created_at')
        .single();

      if (error) throw error;

      const time = new Date(data.created_at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });

      // Actualizar conversación con último mensaje
      await supabase
        .from('conversations')
        .update({ last_message: text, last_message_at: data.created_at })
        .eq('id', activeChatId);

      // Agregar mensaje optimistamente (realtime deduplicará)
      setMessages(prev => prev.find(m => m.id === data.id) ? prev : [...prev, { id: data.id, sender: 'me', text, time }]);
      mergeChat({ id: activeChatId, last_message: text, timestamp: time });
    } catch (err) {
      console.error('Error enviando mensaje:', err);
    } finally {
      setSending(false);
    }
  }, [newMessage, activeChatId, user?.id, sending, mergeChat]);

  const handleSendQuote = async (e) => {
    e.preventDefault();
    if (!quoteForm.description.trim() || !quoteForm.amount || sendingQuote || !activeChat) return;

    setSendingQuote(true);
    try {
      const amount = parseFloat(quoteForm.amount);

      // Obtener client_id: primero desde el estado local, sino hacer query de respaldo
      let clientId = activeChat.other_id;
      if (!clientId) {
        const { data: conv, error: convErr } = await supabase
          .from('conversations')
          .select('client_id')
          .eq('id', activeChatId)
          .single();
        if (convErr || !conv) throw new Error('No se pudo identificar al cliente de esta conversación.');
        clientId = conv.client_id;
      }

      const { data: booking, error: bookingErr } = await supabase.from('bookings').insert({
        client_id: clientId,
        provider_id: user.id,
        description: quoteForm.description,
        agreed_amount: amount,
        status: 'pending_payment',
        scheduled_date: quoteForm.date || null,
        scheduled_time: quoteForm.time || null,
        location_address: quoteForm.location || null
      }).select('id').single();

      if (bookingErr) throw bookingErr;

      const payload = {
        booking_id: booking.id,
        description: quoteForm.description,
        total: amount,
        date: quoteForm.date,
        time: quoteForm.time,
        location: quoteForm.location
      };
      const text = `[QUOTE]${JSON.stringify(payload)}`;

      const { data, error } = await supabase
        .from('messages')
        .insert({ conversation_id: activeChatId, sender_id: user.id, text })
        .select('id, created_at')
        .single();
      if (error) throw error;

      const time = new Date(data.created_at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
      await supabase.from('conversations').update({ last_message: '📋 Presupuesto enviado', last_message_at: data.created_at }).eq('id', activeChatId);

      setMessages(prev => prev.find(m => m.id === data.id) ? prev : [...prev, { id: data.id, sender: 'me', text, time }]);
      mergeChat({ id: activeChatId, last_message: '📋 Presupuesto enviado', timestamp: time });

      setShowQuoteModal(false);
      setQuoteForm({ description: '', amount: '', date: '', time: '', location: '' });
    } catch (err) {
      console.error('Error sending quote:', err);
      alert(`Error al enviar el presupuesto: ${err.message || 'Intentá de nuevo.'}`);
    } finally {
      setSendingQuote(false);
    }
  };

  const updateBookingStatus = async (bookingId, newStatus, systemMessageText, opts = {}) => {
    try {
      // Liberar escrow real cuando el cliente confirma el trabajo
      if (newStatus === 'completed_by_client' && opts.releasePayment) {
        await releaseBookingPayment({ bookingId });
      }

      // 1. Actualizar DB
      const { error: err1 } = await supabase
        .from('bookings')
        .update({ status: newStatus })
        .eq('id', bookingId);
      if (err1) throw err1;

      // 2. Actualizar UI Local
      setBookingStatuses(prev => ({ ...prev, [bookingId]: newStatus }));

      // 3. Enviar mensaje de sistema
      const { data: msgData, error: err2 } = await supabase
        .from('messages')
        .insert({ conversation_id: activeChatId, sender_id: user.id, text: `[SYSTEM] ${systemMessageText}` })
        .select('id, created_at')
        .single();
      if (err2) throw err2;

      const time = new Date(msgData.created_at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
      
      await supabase
        .from('conversations')
        .update({ last_message: `ℹ️ ${systemMessageText}`, last_message_at: msgData.created_at })
        .eq('id', activeChatId);

      setMessages(prev => {
        if (prev.find(m => m.id === msgData.id)) return prev;
        return [...prev, { id: msgData.id, sender: 'me', text: `[SYSTEM] ${systemMessageText}`, time }];
      });
      mergeChat({ id: activeChatId, last_message: `ℹ️ ${systemMessageText}`, timestamp: time });
    } catch (err) {
      console.error('Error updating status:', err);
      alert('Error al actualizar el estado. Intentalo de nuevo.');
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) handleSend(e);
  };

  const initials = (name) => (name || '?').split(' ').map(n => n[0]).join('').toUpperCase();

  // ── Vista: lista de chats ─────────────────────────────────────────────────
  if (!activeChat) {
    return (
      <div style={{ maxWidth: 700, margin: '0 auto' }}>
        <div className="page-header">
          <h2>💬 Mensajes</h2>
          {isProvider && (
            <span style={{
              fontSize: '0.75rem', padding: '4px 10px',
              background: 'var(--surface)', borderRadius: 20,
              color: 'var(--text-tertiary)', border: '1px solid var(--border-color)'
            }}>
              Vista prestador
            </span>
          )}
        </div>

        {loadingChats ? <BrandLoader /> : chats.length === 0 ? (
          <div className="empty-state">
            <span className="empty-icon">💬</span>
            <h3>Sin conversaciones</h3>
            <p>
              {isProvider
                ? 'Cuando un cliente te contacte, las conversaciones aparecerán acá.'
                : 'Cuando contactes a un profesional, las conversaciones aparecerán acá.'}
            </p>
            {!isProvider && (
              <button className="btn btn-primary mt-lg" onClick={() => navigate('/search')}>
                Buscar profesionales
              </button>
            )}
          </div>
        ) : (
          <div>
            {chats.map(chat => (
              <div
                key={chat.id}
                className="chat-list-item"
                onClick={() => {
                  setActiveChatId(chat.id);
                  if (!isProvider && chat.provider_id) {
                    navigate(`/chat/${chat.provider_id}`, { replace: true });
                  }
                }}
              >
                <div className="chat-list-avatar">{initials(chat.provider_name)}</div>
                <div className="chat-list-info">
                  <div className="chat-list-name">{chat.provider_name}</div>
                  <div className="chat-list-preview">
                    {chat.provider_category} • {chat.last_message || 'Nueva conversación'}
                  </div>
                </div>
                <div className="chat-list-meta">
                  <div className="chat-list-time">{chat.timestamp}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ── Vista: chat activo ────────────────────────────────────────────────────
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 64px)', maxWidth: 800, margin: '0 auto' }}>
      {/* Header */}
      <div className="page-header">
        <button className="back-btn" onClick={() => {
          setActiveChatId(null);
          navigate('/chat', { replace: true });
        }}>←</button>
        <div className="chat-list-avatar" style={{ width: 36, height: 36, fontSize: '0.9rem' }}>
          {initials(activeChat.provider_name)}
        </div>
        <div>
          <h2 style={{ fontSize: '1rem' }}>{activeChat.provider_name}</h2>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>{activeChat.provider_category}</p>
        </div>
        {isProvider && (
          <button
            className="btn btn-primary btn-sm"
            style={{ marginLeft: 'auto', background: 'var(--green)', borderColor: 'var(--green)' }}
            onClick={() => setShowQuoteModal(true)}
          >
            📋 Generar Presupuesto
          </button>
        )}
        {!isProvider && activeChat.provider_id && (
          <button
            className="btn btn-secondary btn-sm"
            style={{ marginLeft: 'auto' }}
            onClick={() => navigate(`/provider/${activeChat.provider_id}`)}
          >
            Ver perfil
          </button>
        )}
      </div>

      {/* Mensajes */}
      <div className="chat-messages">
        {loadingMessages ? (
          <div style={{ textAlign: 'center', padding: '40px 0' }}>
            <span className="spinner" style={{ width: 28, height: 28, borderWidth: 2, display: 'inline-block' }} />
          </div>
        ) : (
          <>
            {messages.length === 0 && (
              <div className="text-center" style={{ padding: '40px 0', color: 'var(--text-tertiary)' }}>
                <span style={{ fontSize: '2rem', display: 'block', marginBottom: '8px' }}>👋</span>
                <p>¡Iniciá la conversación!</p>
              </div>
            )}
            {messages.map(msg => {
              const isQuote = msg.text.startsWith('[QUOTE]');
              let quoteData = null;
              if (isQuote) {
                try {
                  quoteData = JSON.parse(msg.text.replace('[QUOTE]', ''));
                } catch { }
              }

              if (isQuote && quoteData) {
                const status = bookingStatuses[quoteData.booking_id] || 'pending_payment';

                return (
                  <div key={msg.id} className={`chat-bubble ${msg.sender === 'me' ? 'sent' : 'received'}`} style={{ backgroundColor: msg.sender === 'me' ? 'rgba(0,119,182, 0.1)' : 'var(--surface-light)', border: '1px solid var(--border-color)', minWidth: '220px' }}>
                    <div style={{ fontWeight: 600, marginBottom: 8, color: 'var(--orange)' }}>📋 Presupuesto de Turno</div>
                    <div style={{ fontSize: '0.9rem', marginBottom: 8 }}>{quoteData.description}</div>

                    {(quoteData.date || quoteData.time || quoteData.location) && (
                      <div style={{ background: 'rgba(255,255,255,0.05)', padding: '8px', borderRadius: '4px', marginBottom: '12px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {quoteData.date && <div>📅 {quoteData.date} {quoteData.time && `a las ${quoteData.time}`}</div>}
                        {quoteData.location && <div>📍 {quoteData.location}</div>}
                      </div>
                    )}

                    <div style={{ fontWeight: 700, fontSize: '1.2rem', color: 'var(--green)', marginBottom: 12 }}>
                      ${quoteData.total.toLocaleString('es-AR')}
                    </div>

                    {/* Acciones del cliente */}
                    {msg.sender === 'other' && !isProvider && (
                      status === 'cancelled' ? (
                        <div style={{ fontSize: '0.82rem', textAlign: 'center', color: 'var(--red)', padding: '6px 0' }}>❌ Presupuesto cancelado</div>
                      ) : status === 'pending_payment' ? (
                        <button
                          className="btn btn-primary btn-sm btn-block"
                          onClick={() => navigate(`/checkout/${quoteData.booking_id}`)}
                        >
                          💳 Pagar Seña y Reservar
                        </button>
                      ) : status === 'paid_escrow' ? (
                        <div style={{ fontSize: '0.85rem', textAlign: 'center', color: 'var(--green)', fontWeight: 600 }}>✅ Seña pagada. Esperando al prestador.</div>
                      ) : status === 'in_progress' ? (
                        <div style={{ fontSize: '0.85rem', textAlign: 'center', color: 'var(--orange)', fontWeight: 600 }}>🚀 Prestador en camino / Trabajando</div>
                      ) : status === 'completed_by_provider' ? (
                        <button
                          className="btn btn-primary btn-sm btn-block"
                          style={{ background: 'var(--green)', borderColor: 'var(--green)' }}
                          onClick={() => updateBookingStatus(quoteData.booking_id, 'released', '👍 El cliente confirmó el trabajo. Pago liberado.', { releasePayment: true })}
                        >
                          👍 Confirmar trabajo y liberar pago
                        </button>
                      ) : (
                        <div style={{ fontSize: '0.85rem', textAlign: 'center', color: 'var(--green)', fontWeight: 600 }}>🎉 Trabajo confirmado y pago liberado.</div>
                      )
                    )}

                    {/* Acciones del proveedor */}
                    {msg.sender === 'me' && isProvider && (
                      status === 'cancelled' ? (
                        <div style={{ fontSize: '0.8rem', textAlign: 'center', color: 'var(--red)', opacity: 0.8 }}>❌ Cancelado</div>
                      ) : status === 'pending_payment' ? (
                        <div style={{ fontSize: '0.8rem', textAlign: 'center', opacity: 0.7 }}>A la espera del pago de la seña...</div>
                      ) : status === 'paid_escrow' ? (
                        <button
                          className="btn btn-primary btn-sm btn-block"
                          onClick={() => updateBookingStatus(quoteData.booking_id, 'in_progress', '🚀 El prestador está en camino.')}
                        >
                          🚀 Avisar que salí / Estoy en camino
                        </button>
                      ) : status === 'in_progress' ? (
                        <button
                          className="btn btn-primary btn-sm btn-block"
                          style={{ background: 'var(--green)', borderColor: 'var(--green)' }}
                          onClick={() => updateBookingStatus(quoteData.booking_id, 'completed_by_provider', '✅ El prestador indicó que finalizó el trabajo.')}
                        >
                          ✅ Marcar trabajo como finalizado
                        </button>
                      ) : status === 'completed_by_provider' ? (
                        <div style={{ fontSize: '0.85rem', textAlign: 'center', color: 'var(--orange)', fontWeight: 600 }}>✅ Trabajo finalizado. Esperando confirmación del cliente.</div>
                      ) : (
                        <div style={{ fontSize: '0.85rem', textAlign: 'center', color: 'var(--green)', fontWeight: 600 }}>🎉 Trabajo confirmado y pago liberado.</div>
                      )
                    )}

                    <div className="chat-bubble-time" style={{ marginTop: 8 }}>{msg.time}</div>
                  </div>
                );
              }

              if (msg.text.startsWith('[SYSTEM]')) {
                const sysText = msg.text.replace('[SYSTEM]', '').trim();
                return (
                  <div key={msg.id} style={{ textAlign: 'center', margin: '15px 0', fontSize: '0.85rem', color: 'var(--text-tertiary)' }}>
                    <span style={{ background: 'var(--surface-light)', padding: '6px 12px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                      {sysText}
                    </span>
                  </div>
                );
              }

              return (
                <div key={msg.id} className={`chat-bubble ${msg.sender === 'me' ? 'sent' : 'received'}`}>
                  <div>{msg.text}</div>
                  <div className="chat-bubble-time">{msg.time}</div>
                </div>
              );
            })}
          </>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Blocked contact toast */}
      {blockedToast && (
        <div style={{
          padding: '10px 16px', margin: '0 16px',
          background: 'rgba(255,71,87,0.12)', border: '1px solid rgba(255,71,87,0.3)',
          borderRadius: 'var(--radius-md)', fontSize: '0.82rem',
          color: 'var(--red)', fontWeight: 500,
          animation: 'slideUp 0.2s ease',
        }}>
          {blockedToast}
        </div>
      )}

      {/* Input */}
      <form className="chat-input-area" onSubmit={handleSend}>
        <input
          id="chat-input"
          type="text"
          className="chat-input"
          placeholder="Escribí un mensaje..."
          value={newMessage}
          onChange={(e) => setNewMessage(e.target.value)}
          onKeyDown={handleKeyDown}
          autoFocus
        />
        <button
          type="submit"
          className="btn btn-primary btn-sm"
          disabled={!newMessage.trim() || sending}
        >
          {sending ? '...' : 'Enviar'}
        </button>
      </form>

      {/* Modal Presupuesto */}
      {showQuoteModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: 450, maxHeight: '90vh', overflowY: 'auto' }}>
            <h3 style={{ marginBottom: '8px' }}>Agendar y Presupuestar</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-tertiary)', marginBottom: '16px' }}>
              Definí fecha y lugar acordados. El cliente abonará el 100% vía Mercado Pago (escrow).
            </p>
            <form onSubmit={handleSendQuote}>
              <div className="form-group">
                <label className="form-label">Descripción Técnica</label>
                <textarea 
                  className="form-input" 
                  rows={3} 
                  required
                  placeholder="Ej: Destapación de cloaca y mano de obra..."
                  value={quoteForm.description}
                  onChange={e => setQuoteForm({...quoteForm, description: e.target.value})}
                  style={{ resize: 'vertical' }}
                />
              </div>
              
              <div style={{ display: 'flex', gap: 'var(--space-md)' }}>
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label">Fecha</label>
                  <input 
                    type="date" 
                    className="form-input" 
                    required
                    value={quoteForm.date}
                    onChange={e => setQuoteForm({...quoteForm, date: e.target.value})}
                  />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label">Hora</label>
                  <input 
                    type="time" 
                    className="form-input" 
                    required
                    value={quoteForm.time}
                    onChange={e => setQuoteForm({...quoteForm, time: e.target.value})}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Ubicación / Dirección Exacta</label>
                <input 
                  type="text" 
                  className="form-input" 
                  required
                  placeholder="Ej: Av. Rivadavia 1234, Dpto 4A"
                  value={quoteForm.location}
                  onChange={e => setQuoteForm({...quoteForm, location: e.target.value})}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Precio Total a Cobrar (ARS)</label>
                <input 
                  type="number" 
                  className="form-input" 
                  required
                  min="1000"
                  step="100"
                  placeholder="Ej: 45000"
                  value={quoteForm.amount}
                  onChange={e => setQuoteForm({...quoteForm, amount: e.target.value})}
                />
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
                <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setShowQuoteModal(false)}>Cancelar</button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={sendingQuote}>
                  {sendingQuote ? 'Enviando...' : 'Enviar Cotización'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
