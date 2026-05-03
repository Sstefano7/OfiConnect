import { useState } from 'react';
import { supabase } from '../lib/supabase';

const DISPUTE_REASONS = [
  { value: 'work_not_done', label: 'El trabajo no se realizó' },
  { value: 'work_incomplete', label: 'El trabajo quedó incompleto' },
  { value: 'property_damage', label: 'Causaron daños en la propiedad' },
  { value: 'wrong_service', label: 'El servicio no era el acordado' },
  { value: 'provider_no_show', label: 'El prestador no se presentó' },
  { value: 'abusive_behavior', label: 'Comportamiento inapropiado' },
  { value: 'other', label: 'Otro motivo' },
];

const LEGAL_NOTICE = `OfiConnect actúa exclusivamente como plataforma intermediaria de conexión entre clientes y prestadores de servicios. En caso de disputa, el pago permanecerá congelado durante 72 horas para que ambas partes puedan aportar evidencia. Transcurrido ese plazo sin acuerdo, el pago será liberado automáticamente al prestador. OfiConnect no garantiza reembolsos, no media en conflictos ni asume responsabilidad por la calidad de los servicios contratados. Las partes pueden resolver sus diferencias por los canales legales civiles correspondientes.`;

/**
 * DisputeModal — formulario de disputa estructurado con aviso legal
 * Props:
 *   booking: objeto booking
 *   onClose: fn
 *   onSuccess: fn
 */
export default function DisputeModal({ booking, onClose, onSuccess }) {
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [evidenceUrls, setEvidenceUrls] = useState([]);
  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleEvidenceUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    if (evidenceUrls.length + files.length > 3) {
      setError('Podés subir hasta 3 fotos de evidencia.');
      return;
    }
    setUploading(true);
    setError('');
    try {
      const uploaded = [];
      for (const file of files) {
        const ext = file.name.split('.').pop();
        const path = `disputes/${booking.id}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
        const { error: upErr } = await supabase.storage.from('oficonnect-media').upload(path, file);
        if (upErr) throw upErr;
        const { data: pub } = supabase.storage.from('oficonnect-media').getPublicUrl(path);
        uploaded.push(pub.publicUrl);
      }
      setEvidenceUrls(prev => [...prev, ...uploaded]);
    } catch (err) {
      console.error('Error subiendo evidencia:', err);
      setError('No se pudieron subir las fotos. Intentá de nuevo.');
    } finally {
      setUploading(false);
    }
  };

  const removeEvidence = (idx) => {
    setEvidenceUrls(prev => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!reason) { setError('Seleccioná un motivo para la disputa.'); return; }
    if (!description.trim()) { setError('Describí el problema con más detalle.'); return; }
    if (!accepted) { setError('Debés aceptar los términos para continuar.'); return; }

    setLoading(true);
    setError('');

    try {
      // Guardar la disputa en notes del booking + cambiar status
      const disputeNote = JSON.stringify({
        reason,
        description: description.trim(),
        evidence: evidenceUrls,
        opened_at: new Date().toISOString(),
        auto_release_at: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString(),
      });

      const { error: dbError } = await supabase.from('bookings').update({
        status: 'disputed',
        notes: disputeNote,
        updated_at: new Date().toISOString(),
      }).eq('id', booking.id);

      if (dbError) throw dbError;

      onSuccess?.();
    } catch (err) {
      console.error('Error abriendo disputa:', err);
      setError('Ocurrió un error al abrir la disputa. Intentá de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1100 }}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: 'var(--bg-card)',
          borderRadius: 'var(--radius-xl)',
          padding: 'var(--space-xl)',
          maxWidth: 520,
          width: '94%',
          maxHeight: '92vh',
          overflowY: 'auto',
          animation: 'slideUp 0.3s ease',
          border: '1px solid rgba(255,71,87,0.3)',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 'var(--space-lg)' }}>
          <div>
            <h3 style={{ fontSize: '1.1rem', marginBottom: 4, color: '#FF4757' }}>
              ⚠️ Reportar un problema
            </h3>
            <p style={{ color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>
              Reserva #{booking.id?.slice(0, 8)} — El pago quedará congelado 72 horas
            </p>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', fontSize: '1.2rem', cursor: 'pointer', flexShrink: 0 }}
          >✕</button>
        </div>

        {/* Aviso previo */}
        <div style={{
          padding: 'var(--space-md)',
          background: 'rgba(255,71,87,0.06)',
          border: '1px solid rgba(255,71,87,0.2)',
          borderRadius: 'var(--radius-md)',
          marginBottom: 'var(--space-lg)',
          fontSize: '0.83rem',
          color: 'var(--text-secondary)',
          lineHeight: 1.6,
        }}>
          <strong style={{ color: '#FF4757' }}>⏸ ¿Qué pasa cuando reportás un problema?</strong><br />
          El pago queda <strong>congelado 72 horas</strong>. Si no hay acuerdo en ese plazo, el dinero se libera automáticamente al prestador. La plataforma no interviene en el conflicto.
        </div>

        <form onSubmit={handleSubmit}>
          {/* Motivo */}
          <div className="form-group" style={{ marginBottom: 'var(--space-md)' }}>
            <label className="form-label">Motivo <span style={{ color: 'var(--red)' }}>*</span></label>
            <select
              className="form-input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            >
              <option value="">Seleccioná el motivo...</option>
              {DISPUTE_REASONS.map(r => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>

          {/* Descripción */}
          <div className="form-group" style={{ marginBottom: 'var(--space-md)' }}>
            <label className="form-label">Descripción detallada <span style={{ color: 'var(--red)' }}>*</span></label>
            <textarea
              className="form-input"
              rows={4}
              placeholder="Describí con detalle qué ocurrió, fechas, horarios, y cualquier dato relevante..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              style={{ resize: 'vertical' }}
              required
            />
          </div>

          {/* Evidencia */}
          <div style={{ marginBottom: 'var(--space-lg)' }}>
            <label className="form-label" style={{ display: 'block', marginBottom: 'var(--space-sm)' }}>
              📸 Fotos de evidencia <span style={{ color: 'var(--text-tertiary)', fontWeight: 400 }}>(opcional, máx. 3)</span>
            </label>
            <div style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
              {evidenceUrls.map((url, idx) => (
                <div key={idx} style={{
                  width: 80, height: 80, borderRadius: 'var(--radius-sm)',
                  overflow: 'hidden', position: 'relative',
                  border: '1px solid var(--border-color)',
                }}>
                  <img src={url} alt="Evidencia" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  <button
                    type="button"
                    onClick={() => removeEvidence(idx)}
                    style={{
                      position: 'absolute', top: 2, right: 2,
                      width: 18, height: 18, borderRadius: '50%',
                      background: '#FF4757', color: 'white',
                      fontSize: '0.6rem', border: 'none', cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}
                  >✕</button>
                </div>
              ))}
              {evidenceUrls.length < 3 && (
                <label style={{
                  width: 80, height: 80,
                  borderRadius: 'var(--radius-sm)',
                  border: '2px dashed var(--border-color)',
                  display: 'flex', flexDirection: 'column',
                  alignItems: 'center', justifyContent: 'center',
                  gap: 2, color: 'var(--text-tertiary)',
                  cursor: uploading ? 'wait' : 'pointer',
                  fontSize: '0.65rem', transition: 'all 0.2s',
                }}>
                  {uploading ? (
                    <span className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }} />
                  ) : (
                    <>
                      <span style={{ fontSize: '1.3rem' }}>📷</span>
                      <span>Agregar</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    style={{ display: 'none' }}
                    onChange={handleEvidenceUpload}
                    disabled={uploading}
                  />
                </label>
              )}
            </div>
          </div>

          {/* Aviso legal + checkbox */}
          <div style={{
            padding: 'var(--space-md)',
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-md)',
            marginBottom: 'var(--space-md)',
            fontSize: '0.75rem',
            color: 'var(--text-tertiary)',
            lineHeight: 1.6,
          }}>
            <strong style={{ color: 'var(--text-secondary)' }}>⚖️ Aviso legal</strong><br />
            {LEGAL_NOTICE}
          </div>

          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-sm)', marginBottom: 'var(--space-lg)', cursor: 'pointer', fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            <input
              type="checkbox"
              checked={accepted}
              onChange={(e) => setAccepted(e.target.checked)}
              style={{ marginTop: 3, flexShrink: 0 }}
            />
            Entiendo que el pago se liberará automáticamente al prestador en 72 horas si no hay resolución, y que OfiConnect no garantiza reembolsos.
          </label>

          {/* Error */}
          {error && (
            <div className="error-alert" style={{ marginBottom: 'var(--space-md)' }}>
              <span>⚠️</span><span>{error}</span>
            </div>
          )}

          {/* Actions */}
          <div style={{ display: 'flex', gap: 'var(--space-sm)' }}>
            <button
              type="submit"
              className="btn"
              style={{
                flex: 1,
                background: 'linear-gradient(135deg, #FF4757, #c0392b)',
                color: 'white',
                border: 'none',
              }}
              disabled={loading || uploading}
            >
              {loading
                ? <span className="spinner" style={{ width: 18, height: 18, borderWidth: 2 }} />
                : '⚠️ Confirmar disputa'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={loading}>
              Cancelar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
