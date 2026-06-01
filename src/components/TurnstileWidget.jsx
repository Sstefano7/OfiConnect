import { useRef, useEffect } from 'react';

const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;

export default function TurnstileWidget({ onVerify }) {
  const containerRef = useRef(null);
  const widgetIdRef = useRef(null);

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !containerRef.current) return;

    // Load Turnstile script if not already loaded
    if (!window.turnstile) {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    const renderWidget = () => {
      if (window.turnstile && containerRef.current) {
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          callback: (token) => onVerify?.(token),
          'error-callback': () => onVerify?.(null),
          'expired-callback': () => onVerify?.(null),
        });
      }
    };

    // If script already loaded, render immediately
    if (window.turnstile) {
      renderWidget();
    } else {
      // Wait for script to load
      window.addEventListener('load', renderWidget);
      // Also try after a short delay in case the load event already fired
      setTimeout(renderWidget, 2000);
    }

    return () => {
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
      }
    };
  }, [onVerify]);

  if (!TURNSTILE_SITE_KEY) return null;

  return <div ref={containerRef} style={{ marginBottom: 'var(--space-md)' }} />;
}
