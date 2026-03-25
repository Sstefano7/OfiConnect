import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { mockChats, providers } from '../data/mockData';

export default function ChatPage() {
  const { providerId } = useParams();
  const navigate = useNavigate();
  const [activeChat, setActiveChat] = useState(null);
  const [chats, setChats] = useState(mockChats);
  const [newMessage, setNewMessage] = useState('');
  const messagesEndRef = useRef(null);

  useEffect(() => {
    if (providerId) {
      const existing = chats.find(c => c.provider_id === parseInt(providerId));
      if (existing) {
        setActiveChat(existing);
      } else {
        const provider = providers.find(p => p.id === parseInt(providerId));
        if (provider) {
          const newChat = {
            id: Date.now(),
            provider_id: provider.id,
            provider_name: provider.full_name,
            provider_category: provider.category_name,
            last_message: '',
            timestamp: 'Ahora',
            unread: 0,
            messages: []
          };
          setChats(prev => [newChat, ...prev]);
          setActiveChat(newChat);
        }
      }
    }
  }, [providerId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeChat?.messages]);

  const handleSend = (e) => {
    e.preventDefault();
    if (!newMessage.trim() || !activeChat) return;

    const msg = {
      id: Date.now(),
      sender: 'client',
      text: newMessage,
      time: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
    };

    const updatedChat = {
      ...activeChat,
      messages: [...activeChat.messages, msg],
      last_message: newMessage,
      timestamp: 'Ahora'
    };

    setActiveChat(updatedChat);
    setChats(prev => prev.map(c => c.id === updatedChat.id ? updatedChat : c));
    setNewMessage('');

    // Simulate provider response
    setTimeout(() => {
      const responses = [
        '¡Hola! Gracias por contactarme. ¿En qué puedo ayudarte?',
        'Claro, puedo ir a ver eso. ¿Me pasás la dirección?',
        'Perfecto, lo tengo anotado. Te confirmo en un momento.',
        '¡Dale! Llego en unos 30 minutos aproximadamente.',
        'El presupuesto depende del trabajo. ¿Me podés enviar una foto?'
      ];
      const response = {
        id: Date.now() + 1,
        sender: 'provider',
        text: responses[Math.floor(Math.random() * responses.length)],
        time: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
      };

      const updatedWithResponse = {
        ...updatedChat,
        messages: [...updatedChat.messages, msg, response],
        last_message: response.text,
      };

      setActiveChat(updatedWithResponse);
      setChats(prev => prev.map(c => c.id === updatedWithResponse.id ? updatedWithResponse : c));
    }, 1500);
  };

  const initials = (name) => name?.split(' ').map(n => n[0]).join('').toUpperCase() || '?';

  // Chat list view (no active chat)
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
                onClick={() => { setActiveChat(chat); navigate(`/chat/${chat.provider_id}`, { replace: true }); }}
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

  // Active chat view
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 64px)', maxWidth: 800, margin: '0 auto' }}>
      {/* Chat header */}
      <div className="page-header">
        <button className="back-btn" onClick={() => { setActiveChat(null); navigate('/chat', { replace: true }); }}>←</button>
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
          autoFocus
        />
        <button type="submit" className="btn btn-primary btn-sm" disabled={!newMessage.trim()}>
          Enviar
        </button>
      </form>
    </div>
  );
}
