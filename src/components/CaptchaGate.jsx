import TurnstileWidget from './TurnstileWidget';

// Puerta de verificación estilo FACEIT: muestra el captcha de Cloudflare
// y recién cuando se resuelve revela el contenido (formulario).
// `passed` y `onVerified` los maneja el padre para poder re-mostrar la puerta
// si el token falla la verificación server-side al enviar el form.
export default function CaptchaGate({ passed, onVerified, emoji = '🛡️', title = 'Verificación de seguridad', subtitle = 'Resolvé el captcha para continuar', children }) {
  if (!passed) {
    return (
      <div style={{ textAlign: 'center', padding: 'var(--space-xl) 0' }}>
        <div style={{ fontSize: '2.6rem', marginBottom: 12 }}>{emoji}</div>
        <h2 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: 6, color: 'var(--text-primary)' }}>{title}</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: 'var(--space-xl)' }}>{subtitle}</p>
        <TurnstileWidget onVerify={onVerified} />
        <p style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem', marginTop: 'var(--space-lg)' }}>
          Protegido por Cloudflare
        </p>
      </div>
    );
  }

  return <>{children}</>;
}