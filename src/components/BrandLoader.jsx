export default function BrandLoader({ text = 'OfiConnect' }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      padding: '80px 20px', gap: 16,
    }}>
      <div style={{
        width: 56, height: 56, borderRadius: 16,
        background: 'linear-gradient(135deg, var(--orange), #e55a20)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: '1.8rem',
        boxShadow: '0 8px 32px rgba(255,107,53,0.3)',
        animation: 'pulse 1.5s ease-in-out infinite',
      }}>
        🔧
      </div>
      <div className="spinner" style={{ width: 32, height: 32, borderWidth: 3 }} />
      <p style={{ color: 'var(--text-tertiary)', fontSize: '0.88rem' }}>{text}</p>
    </div>
  );
}
