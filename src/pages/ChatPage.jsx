import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';

const PROVIDER_RESPONSES = [
  '¡Hola! Gracias por contactarme. ¿En qué puedo ayudarte?',
  'Claro, puedo ir a ver eso. ¿Me pasás la dirección?',
  'Perfecto, lo tengo anotado. Te confirmo en un momento.',
  '¡Dale! Llego en unos 30 minutos aproximadamente.',
  'El presupuesto depende del trabajo. ¿Me podés enviar una foto?',
  'Sí, tengo disponibilidad. ¿A qué hora te viene bien?',
];

export default function ChatPage() {
  const { providerId } = useParams();
  const navigate = useNavigate();
  const [activeChatId, setActiveChatId] = useState(null);
  const [chats, setChats] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const messagesEndRef = useRef(null);

  // Derive active chat from chats list to always have fresh data
  const activeChat = chats.find(c => c.id === activeChatId) || null;

  // Open or create a chat when navigating with providerId
  useEffect(() => {
    if (!providerId) return;
    const pid = providerId; // keep as string to match Supabase UUID IDs

    // Check if chat already exists
    setChats(prev => {
      const existing = prev.find(c => c.provider_id === pid);
      if (existing) {
        setActiveChatId(existing.id);
        return prev;
      }
      return prev; // Will be created after Supabase fetch below
    });

    // Fetch provider from Supabase and open/create chat
    const openChat = async () => {
      // Check again inside async to avoid duplicates
      setChats(prev => {
        const existing = prev.find(c => c.provider_id === pid);
        if (existing) {
          setActiveChatId(existing.id);
          return prev;
        }
        return prev;
      });

      try {
        const { data, error } = await supabase
          .from('providers')
          .select('id, profiles(full_name), categories(name)')
          .eq('id', pid)
          .single();

        if (error || !data) {
          console.error('ChatPage: provider not found', error);
          return;
        }

        const newChat = {
          id: Date.now(),
          provider_id: pid,
          provider_name: data.profiles?.full_name || 'Prestador',
          provider_category: data.categories?.name || 'Servicio',
          last_message: '',
          timestamp: 'Ahora',
          unread: 0,
          messages: [],
        };

        setChats(prev => {
          // Final check: don't add if it appeared while we were fetching
          if (prev.find(c => c.provider_id === pid)) return prev;
          setActiveChatId(newChat.id);
          return [newChat, ...prev];
        });
      } catch (err) {
        console.error('ChatPage: error fetching provider', err);
      }
    };

    openChat();
  }, [providerId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeChat?.messages?.length]);

  const handleSend = useCallback((e) => {
    e.preventDefault();
    if (!newMessage.trim() || !activeChatId) return;

    const msgText = newMessage.trim();
    const msg = {
      id: Date.now(),
      sender: 'client',
      text: msgText,
      time: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
    };

    // Add client message
    setChats(prev => prev.map(c => {
      if (c.id !== activeChatId) return c;
      return { ...c, messages: [...c.messages, msg], last_message: msgText, timestamp: 'Ahora' };
    }));
    setNewMessage('');

    // Simulate provider response using functional updater to get fresh state
    setTimeout(() => {
      const response = {
        id: Date.now() + 1,
        sender: 'provider',
        text: PROVIDER_RESPONSES[Math.floor(Math.random() * PROVIDER_RESPONSES.length)],
        time: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
      };
      setChats(prev => prev.map(c => {
        if (c.id !== activeChatId) return c;
        return { ...c, messages: [...c.messages, response], last_message: response.text };
      }));
    }, 1500);
  }, [newMessage, activeChatId]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      handleSend(e);
    }
  };

  const initials = (name) => name?.split(' ').map(n => n[0]).join('').toUpperCase() || '?';

  // ─── Chat list view ────────────────────────────────────────────────
  if (!activeChat) {
    return (
      <div style={{ maxWidth: 700, margin: '0 auto' }}>
        <div className="page-header">
          <h2>💬 Mensajes</h2>
        </div>

        {chats.length === 0 ? (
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
                onClick={() => { setActiveChatId(chat.id); navigate(`/chat/${chat.provider_id}`, { replace: true }); }}
              >
                <div className="chat-list-avatar">
                  {initials(chat.provider_name)}
                </div>
                <div className="chat-list-info">
                  <div className="chat-list-name">{chat.provider_name}</div>
                  <div className="chat-list-preview">
                    {chat.provider_category} • {chat.last_message || 'Nueva conversación'}
                  </div>
                </div>
                <div className="chat-list-meta">
                  <div className="chat-list-time">{chat.timestamp}</div>
                  {chat.unread > 0 && <div className="chat-list-unread">{chat.unread}</div>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ─── Active chat view ──────────────────────────────────────────────
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 64px)', maxWidth: 800, margin: '0 auto' }}>
      {/* Chat header */}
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
        {activeChat.messages.length === 0 && (
          <div className="text-center" style={{ padding: '40px 0', color: 'var(--text-tertiary)' }}>
            <span style={{ fontSize: '2rem', display: 'block', marginBottom: '8px' }}>👋</span>
            <p>¡Iniciá la conversación! Contale qué servicio necesitás.</p>
          </div>
        )}
        {activeChat.messages.map(msg => (
          <div key={msg.id} className={`chat-bubble ${msg.sender === 'client' ? 'sent' : 'received'}`}>
            <div>{msg.text}</div>
            <div className="chat-bubble-time">{msg.time}</div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form className="chat-input-area" onSubmit={handleSend}>
        <button type="button" className="btn-icon" title="Enviar foto">
          📷
        </button>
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
        <button type="submit" className="btn btn-primary btn-sm" disabled={!newMessage.trim()}>
          Enviar
        </button>
      </form>
    </div>
  );
}
