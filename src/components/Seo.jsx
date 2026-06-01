import { Helmet } from 'react-helmet-async';

const SITE_NAME = 'OfiConnect';
const DEFAULT_DESC = 'Conectá con el profesional ideal cerca tuyo. Plomeros, electricistas, gasistas y más.';

export default function Seo({ title, description = DEFAULT_DESC, path = '' }) {
  const fullTitle = title ? `${title} | ${SITE_NAME}` : `${SITE_NAME} — ${DEFAULT_DESC}`;
  const url = `https://oficonnect.vercel.app${path}`;

  return (
    <Helmet>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={url} />
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
    </Helmet>
  );
}
