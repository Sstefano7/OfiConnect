import { Link } from 'react-router-dom';
import Seo from '../components/Seo';

export default function TermsPage() {
  return (
    <>
      <Seo title="Términos y Condiciones" path="/terms" />
      <div className="legal-page" style={{ maxWidth: 720, margin: '0 auto', padding: '4rem 1.5rem' }}>
        <Link to="/" className="btn btn-outline btn-sm" style={{ marginBottom: '2rem', textDecoration: 'none' }}>
          ← Volver
        </Link>
        <h1>Términos y Condiciones</h1>
        <p className="text-secondary" style={{ marginBottom: '2rem' }}>Última actualización: Junio 2026</p>

        <section>
          <h2>1. Aceptación de los Términos</h2>
          <p>Al registrarte y usar OfiConnect aceptás estos términos. Si no estás de acuerdo, no uses la plataforma.</p>
        </section>

        <section>
          <h2>2. Descripción del Servicio</h2>
          <p>OfiConnect es una plataforma que conecta clientes con profesionales (plomeros, electricistas, gasistas, etc.). No somos prestadores directos de los servicios.</p>
        </section>

        <section>
          <h2>3. Responsabilidades del Usuario</h2>
          <p>Los usuarios se comprometen a proporcionar información veraz, no realizar actividades fraudulentas, y cumplir con las leyes aplicables.</p>
        </section>

        <section>
          <h2>4. Pago y Escrow</h2>
          <p>Los pagos se procesan a través de Mercado Pago. El sistema de escrow retiene los fondos hasta que ambas partes confirmen la finalización del servicio.</p>
        </section>

        <section>
          <h2>5. Privacidad</h2>
          <p>El tratamiento de datos personales se rige por nuestra <Link to="/privacy">Política de Privacidad</Link>.</p>
        </section>

        <section>
          <h2>6. Modificaciones</h2>
          <p>OfiConnect se reserva el derecho de modificar estos términos en cualquier momento. Los cambios serán notificados por email.</p>
        </section>
      </div>
    </>
  );
}
