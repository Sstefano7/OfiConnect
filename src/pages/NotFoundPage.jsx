import { Link } from 'react-router-dom';
import Seo from '../components/Seo';

export default function NotFoundPage() {
  return (
    <>
      <Seo title="Página no encontrada" path="/404" />
      <div className="empty-state" style={{ minHeight: '60vh', justifyContent: 'center' }}>
      <span className="empty-icon" style={{ fontSize: '4rem' }}>🔧</span>
      <h3>Página no encontrada</h3>
      <p style={{ color: 'var(--text-secondary)', marginTop: 8 }}>
        La página que buscás no existe o fue movida.
      </p>
      <Link to="/" className="btn btn-primary mt-lg" style={{ textDecoration: 'none' }}>
        Volver al inicio
      </Link>
    </div>
    </>
  );
}
