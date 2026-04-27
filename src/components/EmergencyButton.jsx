import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';

export default function EmergencyButton() {
  const [showModal, setShowModal] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [searching, setSearching] = useState(false);
  const [found, setFound] = useState(false);
  const [categories, setCategories] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const { data, error } = await supabase.from('categories').select('*').order('id');
        if (data && !error) setCategories(data);
      } catch (err) {
        console.error('Error fetching categories:', err);
      }
    };
    fetchCategories();
  }, []);

  const handleEmergency = () => {
    setShowModal(true);
    setSelectedCategory(null);
    setSearching(false);
    setFound(false);
  };

  const handleSelectCategory = (cat) => {
    setSelectedCategory(cat);
    setSearching(true);
    
    // Simulate searching for providers
    setTimeout(() => {
      setSearching(false);
      setFound(true);
    }, 2500);
  };

  const handleViewResults = () => {
    setShowModal(false);
    navigate(`/search?category=${selectedCategory.id}&emergency=true`);
  };

  return (
    <>
      <button id="emergency-btn" className="btn btn-emergency" onClick={handleEmergency}>
        🚨 Necesito un profesional AHORA
      </button>

      {showModal && (
        <div className="modal-overlay" onClick={() => !searching && setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            {!selectedCategory && !searching && !found && (
              <>
                <div className="modal-header">
                  <span className="modal-icon">🚨</span>
                  <h2>Solicitud de Emergencia</h2>
                  <p>¿Qué tipo de profesional necesitás urgente?</p>
                </div>
                <div className="categories-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                  {categories.slice(0, 6).map(cat => (
                    <div
                      key={cat.id}
                      className="category-card"
                      onClick={() => handleSelectCategory(cat)}
                      style={{ cursor: 'pointer' }}
                    >
                      <span className="category-card-icon" style={{ fontSize: '2rem' }}>{cat.icon}</span>
                      <h3 className="category-card-name" style={{ fontSize: '0.85rem' }}>{cat.name}</h3>
                    </div>
                  ))}
                </div>
                <div className="modal-actions">
                  <button className="btn btn-secondary btn-block" onClick={() => setShowModal(false)}>
                    Cancelar
                  </button>
                </div>
              </>
            )}

            {searching && (
              <div className="text-center" style={{ padding: '40px 0' }}>
                <div style={{ fontSize: '4rem', marginBottom: '20px', animation: 'pulse-emergency 1.5s infinite' }}>
                  {selectedCategory.icon}
                </div>
                <h3 style={{ marginBottom: '8px' }}>Buscando {selectedCategory.name.toLowerCase()}s cercanos...</h3>
                <p style={{ color: 'var(--text-tertiary)' }}>Notificando a profesionales disponibles en tu zona</p>
                <div className="loading-spinner" style={{ marginTop: '20px' }}>
                  <div className="spinner"></div>
                </div>
              </div>
            )}

            {found && (
              <div className="success-message">
                <span className="success-icon">✅</span>
                <h3>¡Encontramos profesionales cerca!</h3>
                <p>Hay prestadores de {selectedCategory.name.toLowerCase()} disponibles en tu zona.</p>
                <div className="modal-actions" style={{ marginTop: '24px' }}>
                  <button className="btn btn-primary btn-block btn-lg" onClick={handleViewResults}>
                    Ver profesionales disponibles
                  </button>
                </div>
                <button
                  className="btn btn-secondary btn-block"
                  style={{ marginTop: '12px' }}
                  onClick={() => setShowModal(false)}
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
