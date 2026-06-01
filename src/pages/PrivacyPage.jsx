import { Link } from 'react-router-dom';
import Seo from '../components/Seo';

export default function PrivacyPage() {
  return (
    <>
      <Seo title="Política de Privacidad" path="/privacy" />
      <div className="legal-page" style={{ maxWidth: 720, margin: '0 auto', padding: '4rem 1.5rem' }}>
        <Link to="/" className="btn btn-outline btn-sm" style={{ marginBottom: '2rem', textDecoration: 'none' }}>
          ← Volver
        </Link>
        <h1>Política de Privacidad</h1>
        <p className="text-secondary" style={{ marginBottom: '2rem' }}>Última actualización: Junio 2026</p>

        <section>
          <h2>1. Datos que Recopilamos</h2>
          <p>Recopilamos nombre, email, teléfono, dirección, foto de perfil, y datos de pago necesarios para procesar las transacciones.</p>
        </section>

        <section>
          <h2>2. Uso de la Información</h2>
          <p>Usamos tus datos para facilitar la conexión entre clientes y profesionales, procesar pagos, y mejorar nuestros servicios.</p>
        </section>

        <section>
          <h2>3. Compartición de Datos</h2>
          <p>Compartimos datos con Mercado Pago para procesar pagos. No vendemos datos personales a terceros.</p>
        </section>

        <section>
          <h2>4. Seguridad</h2>
          <p>Implementamos medidas de seguridad técnicas y organizativas para proteger tus datos contra acceso no autorizado.</p>
        </section>

        <section>
          <h2>5. Tus Derechos</h2>
          <p>Podés solicitar acceso, corrección o eliminación de tus datos escribiendo a privacidad@oficonnect.app.</p>
        </section>

        <section>
          <h2>6. Cookies</h2>
          <p>Usamos cookies esenciales para el funcionamiento de la plataforma. No usamos cookies de rastreo publicitario.</p>
        </section>
      </div>
    </>
  );
}
