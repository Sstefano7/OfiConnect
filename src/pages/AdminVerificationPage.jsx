import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export default function AdminVerificationPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [isAdmin, setIsAdmin] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(true);
  const [pendingIdentity, setPendingIdentity] = useState([]);
  const [pendingCerts, setPendingCerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(null);
  const [toast, setToast] = useState('');

  // Verificar si es admin via Edge Function
  useEffect(() => {
    if (!user) { setCheckingAdmin(false); return; }
    const checkAdmin = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) { setCheckingAdmin(false); return; }
        const res = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/is-admin`,
          { headers: { Authorization: `Bearer ${session.access_token}` } }
        );
        const data = await res.json();
        if (!data.isAdmin) { navigate('/'); return; }
        setIsAdmin(true);
      } catch {
        navigate('/');
      } finally {
        setCheckingAdmin(false);
      }
    };
    checkAdmin();
  }, [user, navigate]);

  useEffect(() => {
    if (!isAdmin) return;
    fetchPending();
  }, [isAdmin]);

  const fetchPending = async () => {
    setLoading(true);
    const [identity, certs] = await Promise.all([
      supabase
        .from('providers')
        .select('id, id_front_url, selfie_url, verification_status, verification_note, profiles(full_name, avatar_url), categories(name)')
        .eq('verification_status', 'pending_verification'),
      supabase
        .from('providers')
        .select('id, cert_url, matriculation_status, profiles(full_name), categories(name)')
        .eq('matriculation_status', 'pending_matriculation'),
    ]);
    setPendingIdentity(identity.data || []);
    setPendingCerts(certs.data || []);
    setLoading(false);
  };

  const toastTimer = useRef(null);

  const showToast = (msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3000);
  };

  const callAdminAction = async (providerId, action) => {
    setProcessing(providerId + '_' + action);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('No hay sesión');
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-verify`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ providerId, action }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error en la operación');
      return true;
    } catch (err) {
      console.error('Error admin action:', err);
      showToast('❌ Error: ' + err.message);
      return false;
    } finally {
      setProcessing(null);
    }
  };

  const handleVerify = async (providerId, approve) => {
    const ok = await callAdminAction(providerId, approve ? 'verify_approve' : 'verify_reject');
    if (ok) {
      setPendingIdentity(prev => prev.filter(p => p.id !== providerId));
      showToast(approve ? '✅ Identidad aprobada' : '❌ Identidad rechazada');
    }
  };

  const handleCertify = async (providerId, approve) => {
    const ok = await callAdminAction(providerId, approve ? 'certify_approve' : 'certify_reject');
    if (ok) {
      setPendingCerts(prev => prev.filter(p => p.id !== providerId));
      showToast(approve ? '🎓 Certificación aprobada' : '❌ Certificado rechazado');
    }
  };

  if (checkingAdmin) return null;

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: 'var(--space-lg)' }}>
      <div className="page-header" style={{ marginBottom: 'var(--space-xl)' }}>
        <div>
          <h2>🛡️ Panel de Verificación</h2>
          <p style={{ color: 'var(--text-tertiary)', fontSize: '0.88rem' }}>
            Revisá y aprobá los documentos de identidad y certificaciones de los prestadores.
          </p>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={fetchPending}>
          🔄 Actualizar
        </button>
      </div>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
          <span className="spinner" style={{ width: 40, height: 40, borderWidth: 3 }} />
        </div>
      ) : (
        <>
          {/* ── Verificación de identidad ── */}
          <section style={{ marginBottom: 'var(--space-2xl)' }}>
            <h3 style={{ marginBottom: 'var(--space-lg)', display: 'flex', alignItems: 'center', gap: 8 }}>
              🪪 Verificaciones de identidad pendientes
              <span style={{
                padding: '2px 8px', borderRadius: 20, fontSize: '0.78rem', fontWeight: 700,
                background: pendingIdentity.length ? 'rgba(255,215,0,0.15)' : 'rgba(255,255,255,0.05)',
                color: pendingIdentity.length ? '#FFD700' : 'var(--text-tertiary)',
                border: `1px solid ${pendingIdentity.length ? 'rgba(255,215,0,0.3)' : 'var(--border-color)'}`,
              }}>
                {pendingIdentity.length}
              </span>
            </h3>

            {pendingIdentity.length === 0 ? (
              <div className="empty-state" style={{ padding: 'var(--space-xl)' }}>
                <span className="empty-icon">✅</span>
                <h3>Sin pendientes</h3>
                <p>No hay verificaciones de identidad pendientes.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
                {pendingIdentity.map(p => (
                  <div key={p.id} className="card" style={{ padding: 'var(--space-lg)' }}>
                    {/* Header del prestador */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)', marginBottom: 'var(--space-lg)' }}>
                      <div style={{
                        width: 44, height: 44, borderRadius: '50%',
                        background: 'var(--surface)', border: '1px solid var(--border-color)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontWeight: 700, color: 'var(--orange)',
                        overflow: 'hidden', flexShrink: 0,
                      }}>
                        {p.profiles?.avatar_url ? (
                          <img src={p.profiles.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          p.profiles?.full_name?.[0] || '?'
                        )}
                      </div>
                      <div>
                        <div style={{ fontWeight: 700 }}>{p.profiles?.full_name || 'Sin nombre'}</div>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)' }}>
                          {p.categories?.name || 'Sin categoría'} • ID: {p.id.slice(0, 8)}...
                        </div>
                      </div>
                    </div>

                    {/* Documentos */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-md)', marginBottom: 'var(--space-lg)' }}>
                      <div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', fontWeight: 600, marginBottom: 8 }}>
                          📄 DNI (frente)
                        </div>
                        {p.id_front_url ? (
                          <a href={p.id_front_url} target="_blank" rel="noopener noreferrer">
                            <img
                              src={p.id_front_url}
                              alt="DNI"
                              style={{
                                width: '100%', maxHeight: 200, objectFit: 'cover',
                                borderRadius: 'var(--radius-md)',
                                border: '1px solid var(--border-color)',
                                cursor: 'pointer',
                              }}
                            />
                          </a>
                        ) : (
                          <div style={{ padding: 20, background: 'var(--surface)', borderRadius: 'var(--radius-md)', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>
                            No subido
                          </div>
                        )}
                      </div>
                      <div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', fontWeight: 600, marginBottom: 8 }}>
                          🤳 Selfie con DNI
                        </div>
                        {p.selfie_url ? (
                          <a href={p.selfie_url} target="_blank" rel="noopener noreferrer">
                            <img
                              src={p.selfie_url}
                              alt="Selfie"
                              style={{
                                width: '100%', maxHeight: 200, objectFit: 'cover',
                                borderRadius: 'var(--radius-md)',
                                border: '1px solid var(--border-color)',
                                cursor: 'pointer',
                              }}
                            />
                          </a>
                        ) : (
                          <div style={{ padding: 20, background: 'var(--surface)', borderRadius: 'var(--radius-md)', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>
                            No subido
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Acciones */}
                    <div style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
                      <button
                        className="btn btn-primary"
                        style={{ background: 'linear-gradient(135deg, #2ecc71, #27ae60)', flex: 1 }}
                        onClick={() => handleVerify(p.id, true)}
                        disabled={processing === p.id + '_id'}
                      >
                        {processing === p.id + '_id'
                          ? <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
                          : '✅ Aprobar identidad'}
                      </button>
                      <button
                        className="btn btn-secondary"
                        style={{ color: 'var(--red)', borderColor: 'var(--red)', flex: 1 }}
                        onClick={() => handleVerify(p.id, false)}
                        disabled={processing === p.id + '_id'}
                      >
                        ❌ Rechazar
                      </button>
                      <a
                        href={`/provider/${p.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary btn-sm"
                        style={{ textDecoration: 'none' }}
                      >
                        Ver perfil ↗
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* ── Certificaciones profesionales ── */}
          <section>
            <h3 style={{ marginBottom: 'var(--space-lg)', display: 'flex', alignItems: 'center', gap: 8 }}>
              🎓 Certificaciones profesionales pendientes
              <span style={{
                padding: '2px 8px', borderRadius: 20, fontSize: '0.78rem', fontWeight: 700,
                background: pendingCerts.length ? 'rgba(129,140,248,0.15)' : 'rgba(255,255,255,0.05)',
                color: pendingCerts.length ? '#818cf8' : 'var(--text-tertiary)',
                border: `1px solid ${pendingCerts.length ? 'rgba(129,140,248,0.3)' : 'var(--border-color)'}`,
              }}>
                {pendingCerts.length}
              </span>
            </h3>

            {pendingCerts.length === 0 ? (
              <div className="empty-state" style={{ padding: 'var(--space-xl)' }}>
                <span className="empty-icon">🎓</span>
                <h3>Sin pendientes</h3>
                <p>No hay certificaciones profesionales pendientes.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
                {pendingCerts.map(p => (
                  <div key={p.id} className="card" style={{ padding: 'var(--space-lg)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)', marginBottom: 'var(--space-lg)' }}>
                      <div style={{ fontWeight: 700 }}>{p.profiles?.full_name || 'Sin nombre'}</div>
                      <span style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)' }}>{p.categories?.name}</span>
                    </div>

                    <div style={{ marginBottom: 'var(--space-lg)' }}>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', fontWeight: 600, marginBottom: 8 }}>
                        📎 Certificado / matrícula
                      </div>
                      {p.cert_url ? (
                        <a
                          href={p.cert_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-secondary btn-sm"
                          style={{ textDecoration: 'none' }}
                        >
                          📄 Ver documento ↗
                        </a>
                      ) : (
                        <span style={{ color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>No disponible</span>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
                      <button
                        className="btn btn-primary"
                        style={{ background: 'linear-gradient(135deg, #818cf8, #6366f1)', flex: 1 }}
                        onClick={() => handleCertify(p.id, true)}
                        disabled={processing === p.id + '_cert'}
                      >
                        {processing === p.id + '_cert'
                          ? <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
                          : '🎓 Certificar'}
                      </button>
                      <button
                        className="btn btn-secondary"
                        style={{ color: 'var(--red)', borderColor: 'var(--red)', flex: 1 }}
                        onClick={() => handleCertify(p.id, false)}
                        disabled={processing === p.id + '_cert'}
                      >
                        ❌ Rechazar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Toast */}
      {toast && (
        <div className="toast success" style={{ position: 'fixed', bottom: 24, right: 24, zIndex: 2000 }}>
          {toast}
        </div>
      )}
    </div>
  );
}
