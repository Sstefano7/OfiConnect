import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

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
  const messagesEndRef = useRef(null);

  const activeChat = chats.find(c => c.id === activeChatId) || null;

  // ── Load all conversations for the current user ───────────────────────────
  useEffect(() => {
    if (!user) return;
    const loadConversations = async () => {
      setLoadingChats(true);
      try {
        const { data, error } = await supabase
          .from('conversations')
          .select(`
            id,
            provider_id,
            last_message,
            last_message_at,
            providers (
              profiles ( full_name ),
              categories ( name )
            )
          `)
          .eq('client_id', user.id)
          .order('last_message_at', { ascending: false });

        if (error) throw error;

        setChats((data || []).map(c => ({
          id: c.id,
          provider_id: c.provider_id,
          provider_name: c.providers?.profiles?.full_name || 'Prestador',
          provider_category: c.providers?.categories?.name || 'Servicio',
          last_message: c.last_message || '',
          timestamp: c.last_message_at
            ? new Date(c.last_message_at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
            : '',
        })));
      } catch (err) {
        console.error('Error loading conversations:', err);
      } finally {
        setLoadingChats(false);
      }
    };
    loadConversations();
  }, [user]);

  // ── Load messages when active conversation changes ────────────────────────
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
          sender: m.sender_id === user.id ? 'client' : 'provider',
          text: m.text,
          time: new Date(m.created_at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
        })));
      } catch (err) {
        console.error('Error loading messages:', err);
      } finally {
        setLoadingMessages(false);
      }
    };
    loadMessages();
  }, [activeChatId, user]);

  // ── Open or create conversation when navigating with providerId ───────────
  useEffect(() => {
    if (!providerId || !user) return;

    const openConversation = async () => {
      try {
        // Try to find existing conversation in DB
        const { data: existing } = await supabase
          .from('conversations')
          .select('id')
          .eq('client_id', user.id)
          .eq('provider_id', providerId)
          .maybeSingle();

        if (existing) {
          // Already exists — just activate it (add to list if not there)
          setChats(prev => {
            if (prev.find(c => c.id === existing.id)) return prev;
            return prev; // loadConversations will include it; just activate
          });
          setActiveChatId(existing.id);
          return;
        }

        // Fetch provider info to display in the chat list
        const { data: provData } = await supabase
          .from('providers')
          .select('id, profiles(full_name), categories(name)')
          .eq('id', providerId)
          .maybeSingle();

        if (!provData) {
          console.error('ChatPage: provider not found for id', providerId);
          return;
        }

        // Create new conversation
        const { data: newConv, error } = await supabase
          .from('conversations')
          .insert({ client_id: user.id, provider_id: providerId, last_message: '' })
          .select('id')
          .single();

        if (error) throw error;

        const chat = {
          id: newConv.id,
          provider_id: providerId,
          provider_name: provData?.profiles?.full_name || 'Prestador',
          provider_category: provData?.categories?.name || 'Servicio',
          last_message: '',
          timestamp: '',
        };

        setChats(prev => [chat, ...prev]);
        setActiveChatId(newConv.id);
      } catch (err) {
        console.error('Error opening conversation:', err);
      }
    };

    openConversation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [providerId, user]);

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  // ── Send message ──────────────────────────────────────────────────────────
  const handleSend = useCallback(async (e) => {
    e.preventDefault();
    if (!newMessage.trim() || !activeChatId || !user || sending) return;
    const text = newMessage.trim();
    setNewMessage('');
    setSending(true);
    try {
      const { data, error } = await supabase
        .from('messages')
        .insert({ conversation_id: activeChatId, sender_id: user.id, text })
        .select('id, created_at')
        .single();

      if (error) throw error;

      // Update conversation last_message
      await supabase
        .from('conversations')
        .update({ last_message: text, last_message_at: data.created_at })
        .eq('id', activeChatId);

      const time = new Date(data.created_at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
      setMessages(prev => [...prev, { id: data.id, sender: 'client', text, time }]);
      setChats(prev => prev.map(c =>
        c.id === activeChatId ? { ...c, last_message: text, timestamp: time } : c
      ));
    } catch (err) {
      console.error('Error sending message:', err);
    } finally {
      setSending(false);
    }
  }, [newMessage, activeChatId, user, sending]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) handleSend(e);
  };

  const initials = (name) => name?.split(' ').map(n => n[0]).join('').toUpperCase() || '?';

  // ── Chat list ─────────────────────────────────────────────────────────────
  if (!activeChat) {
    return (
      <div style={{ maxWidth: 700, margin: '0 auto' }}>
        <div className="page-header">
          <h2>💬 Mensajes</h2>
        </div>

        {loadingChats ? (
          <div style={{ textAlign: 'center', padding: '60px 0' }}>
            <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3, display: 'inline-block' }} />
          </div>
        ) : chats.length === 0 ? (
          <div className="empty-state">
            <span className="empty-icon">💬</span>
            <h3>Sin conversaciones</h3>
            <p>Cuando contactes a un profesional, las conversaciones aparecerán acá.</p>
            <button className="btn btn-primary mt-lg" onClick={() => navigate('/search')}>
              Buscar profesionales
            </button>
          </div>
        ) : (
          <div>
            {chats.map(chat => (
              <div
                key={chat.id}
                className="chat-list-item"
                onClick={() => {
                  setActiveChatId(chat.id);
                  navigate(`/chat/${chat.provider_id}`, { replace: true });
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

  // ── Active chat view ──────────────────────────────────────────────────────
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 64px)', maxWidth: 800, margin: '0 auto' }}>
      {/* Header */}
      <div className="page-header">
        <button className="back-btn" onClick={() => { setActiveChatId(null); navigate('/chat', { replace: true }); }}>←</button>
        <div className="chat-list-avatar" style={{ width: 36, height: 36, fontSize: '0.9rem' }}>
          {initials(activeChat.provider_name)}
        </div>
        <div>
          <h2 style={{ fontSize: '1rem' }}>{activeChat.provider_name}</h2>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>{activeChat.provider_category}</p>
        </div>
        <button
          className="btn btn-secondary btn-sm"
          style={{ marginLeft: 'auto' }}
          onClick={() => navigate(`/provider/${activeChat.provider_id}`)}
        >
          Ver perfil
        </button>
      </div>

      {/* Messages */}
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
                <p>¡Iniciá la conversación! Contale qué servicio necesitás.</p>
              </div>
            )}
            {messages.map(msg => (
              <div key={msg.id} className={`chat-bubble ${msg.sender === 'client' ? 'sent' : 'received'}`}>
                <div>{msg.text}</div>
                <div className="chat-bubble-time">{msg.time}</div>
              </div>
            ))}
          </>
        )}
        <div ref={messagesEndRef} />
      </div>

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
    </div>
  );
}
