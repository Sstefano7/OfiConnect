/**
 * VerificationBadge — muestra el estado de verificación e identidad de un prestador
 * Props:
 *   verificationStatus: 'unverified' | 'pending_verification' | 'verified' | 'rejected'
 *   matriculationStatus: 'none' | 'pending_matriculation' | 'matriculated' | 'rejected_cert'
 *   size: 'sm' | 'md' (default: 'sm')
 *   showLabel: boolean (default: true)
 */
import { memo } from 'react';

function VerificationBadge({
  verificationStatus = 'unverified',
  matriculationStatus = 'none',
  size = 'sm',
  showLabel = true,
}) {
  const isMd = size === 'md';

  // Matriculado tiene prioridad sobre verificado
  if (matriculationStatus === 'matriculated') {
    return (
      <span
        title="Prestador con certificación profesional verificada"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: isMd ? 6 : 4,
          padding: isMd ? '4px 10px' : '2px 7px',
          borderRadius: 20,
          fontSize: isMd ? '0.82rem' : '0.7rem',
          fontWeight: 700,
          background: 'linear-gradient(135deg, rgba(59,130,246,0.15), rgba(139,92,246,0.15))',
          color: '#818cf8',
          border: '1px solid rgba(99,102,241,0.35)',
          whiteSpace: 'nowrap',
          letterSpacing: '0.01em',
        }}
      >
        🎓 {showLabel && 'Certificado'}
      </span>
    );
  }

  if (matriculationStatus === 'pending_matriculation') {
    return (
      <span
        title="Certificado profesional en revisión"
        style={{
          display: 'inline-flex', alignItems: 'center', gap: isMd ? 6 : 4,
          padding: isMd ? '4px 10px' : '2px 7px', borderRadius: 20,
          fontSize: isMd ? '0.82rem' : '0.7rem', fontWeight: 600,
          background: 'rgba(99,102,241,0.08)', color: '#818cf8',
          border: '1px solid rgba(99,102,241,0.2)', whiteSpace: 'nowrap',
        }}
      >
        ⏳ {showLabel && 'Cert. en revisión'}
      </span>
    );
  }

  if (verificationStatus === 'verified') {
    return (
      <span
        title="Identidad verificada por OfiConnect"
        style={{
          display: 'inline-flex', alignItems: 'center', gap: isMd ? 6 : 4,
          padding: isMd ? '4px 10px' : '2px 7px', borderRadius: 20,
          fontSize: isMd ? '0.82rem' : '0.7rem', fontWeight: 700,
          background: 'rgba(46,204,113,0.12)', color: '#2ecc71',
          border: '1px solid rgba(46,204,113,0.3)', whiteSpace: 'nowrap',
        }}
      >
        ✅ {showLabel && 'Verificado'}
      </span>
    );
  }

  if (verificationStatus === 'pending_verification') {
    return (
      <span
        title="Documentos de identidad en revisión"
        style={{
          display: 'inline-flex', alignItems: 'center', gap: isMd ? 6 : 4,
          padding: isMd ? '4px 10px' : '2px 7px', borderRadius: 20,
          fontSize: isMd ? '0.82rem' : '0.7rem', fontWeight: 600,
          background: 'rgba(255,215,0,0.1)', color: '#FFD700',
          border: '1px solid rgba(255,215,0,0.25)', whiteSpace: 'nowrap',
        }}
      >
        ⏳ {showLabel && 'En revisión'}
      </span>
    );
  }

  if (verificationStatus === 'rejected') {
    return (
      <span
        title="Documentos rechazados — necesita reenviar"
        style={{
          display: 'inline-flex', alignItems: 'center', gap: isMd ? 6 : 4,
          padding: isMd ? '4px 10px' : '2px 7px', borderRadius: 20,
          fontSize: isMd ? '0.82rem' : '0.7rem', fontWeight: 600,
          background: 'rgba(255,71,87,0.1)', color: '#FF4757',
          border: '1px solid rgba(255,71,87,0.25)', whiteSpace: 'nowrap',
        }}
      >
        ❌ {showLabel && 'Rechazado'}
      </span>
    );
  }

  // unverified — no mostrar badge (o mostrar sin verificar si showLabel)
  if (!showLabel) return null;

  return (
    <span
      title="Identidad no verificada"
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 4,
        padding: '2px 7px', borderRadius: 20,
        fontSize: '0.7rem', fontWeight: 600,
        background: 'rgba(255,255,255,0.05)', color: 'var(--text-tertiary)',
        border: '1px solid var(--border-color)', whiteSpace: 'nowrap',
      }}
    >
      ○ Sin verificar
    </span>
  );
}

export default memo(VerificationBadge);
