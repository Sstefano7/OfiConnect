import { useState } from 'react';

/**
 * ClientRiskBadge — muestra el nivel de riesgo de un cliente
 * Solo debe renderizarse cuando el usuario actual es un prestador (isProvider = true)
 * Props:
 *   riskLevel: 'normal' | 'caution' | 'high_risk'
 *   clientRating: number | null
 *   clientReviewCount: number
 *   disputeCount: number
 *   size: 'sm' | 'md'
 */
export default function ClientRiskBadge({
  riskLevel = 'normal',
  clientRating = null,
  clientReviewCount = 0,
  disputeCount = 0,
  size = 'sm',
}) {
  const [showTooltip, setShowTooltip] = useState(false);
  const isMd = size === 'md';

  const config = {
    normal: {
      label: 'Cliente confiable',
      icon: '🟢',
      color: '#2ecc71',
      bg: 'rgba(46,204,113,0.1)',
      border: 'rgba(46,204,113,0.3)',
    },
    caution: {
      label: 'Proceder con precaución',
      icon: '🟡',
      color: '#FFD700',
      bg: 'rgba(255,215,0,0.1)',
      border: 'rgba(255,215,0,0.3)',
    },
    high_risk: {
      label: 'Cliente de alto riesgo',
      icon: '🔴',
      color: '#FF4757',
      bg: 'rgba(255,71,87,0.1)',
      border: 'rgba(255,71,87,0.3)',
    },
  };

  const c = config[riskLevel] || config.normal;
  const isNew = clientReviewCount === 0;

  if (isNew) {
    return (
      <span
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 4,
          padding: isMd ? '4px 10px' : '2px 7px', borderRadius: 20,
          fontSize: isMd ? '0.82rem' : '0.7rem', fontWeight: 600,
          background: 'rgba(255,255,255,0.05)', color: 'var(--text-tertiary)',
          border: '1px solid var(--border-color)', whiteSpace: 'nowrap',
        }}
        title="Este cliente es nuevo en la plataforma, sin historial previo"
      >
        🆕 Cliente nuevo
      </span>
    );
  }

  return (
    <div style={{ position: 'relative', display: 'inline-block' }}>
      <span
        onMouseEnter={() => setShowTooltip(true)}
        onMouseLeave={() => setShowTooltip(false)}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 4,
          padding: isMd ? '4px 10px' : '2px 7px', borderRadius: 20,
          fontSize: isMd ? '0.82rem' : '0.7rem', fontWeight: 700,
          background: c.bg, color: c.color,
          border: `1px solid ${c.border}`, whiteSpace: 'nowrap',
          cursor: 'help',
        }}
      >
        {c.icon} {c.label}
      </span>

      {/* Tooltip con detalle */}
      {showTooltip && (
        <div
          style={{
            position: 'absolute',
            bottom: 'calc(100% + 8px)',
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-md)',
            padding: '10px 14px',
            minWidth: 200,
            zIndex: 1000,
            boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
            fontSize: '0.8rem',
            lineHeight: 1.6,
            pointerEvents: 'none',
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: 6, color: c.color }}>
            {c.icon} {c.label}
          </div>
          <div style={{ color: 'var(--text-secondary)' }}>
            {clientRating !== null ? (
              <div>⭐ Calificación promedio: <strong style={{ color: 'var(--text-primary)' }}>{Number(clientRating).toFixed(1)}</strong></div>
            ) : null}
            <div>📝 Reseñas recibidas: <strong style={{ color: 'var(--text-primary)' }}>{clientReviewCount}</strong></div>
            <div>⚠️ Disputas abiertas: <strong style={{ color: disputeCount > 0 ? '#FF4757' : 'var(--text-primary)' }}>{disputeCount}</strong></div>
          </div>
          {/* Triángulo */}
          <div style={{
            position: 'absolute', bottom: -6, left: '50%',
            width: 10, height: 10, background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderTop: 'none', borderLeft: 'none',
            transform: 'translateX(-50%) rotate(45deg)',
          }} />
        </div>
      )}
    </div>
  );
}
