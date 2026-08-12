import { useRef, useEffect } from 'react';

const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;

export default function TurnstileWidget({ onVerify }) {
  const containerRef = useRef(null);
  const widgetIdRef = useRef(null);

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !containerRef.current) return;

    let isActive = true;
    let pollTimer = null;
    let timeoutTimer = null;

    const renderWidget = () => {
      if (!isActive || !window.turnstile || !containerRef.current) return false;
      if (widgetIdRef.current) return true;

      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        callback: (token) => onVerify?.(token),
        'error-callback': () => onVerify?.(null),
        'expired-callback': () => onVerify?.(null),
      });
      return true;
    };

    // Load Turnstile script if not already loaded
    if (!window.turnstile && !document.querySelector('script[src*="/turnstile/"]')) {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
      script.async = true;
      script.defer = true;
      script.onload = () => renderWidget();
      document.head.appendChild(script);
    }

    // Try to render immediately if the script is already present
    if (!renderWidget()) {
      // Poll every 500ms until the widget renders (handles the SPA case where
      // the window "load" event already fired and the CDN script is still slow)
      pollTimer = setInterval(() => {
        if (renderWidget()) {
          clearInterval(pollTimer);
          clearTimeout(timeoutTimer);
        }
      }, 500);

      // Give up after 15s so we don't poll forever on a blocked script
      timeoutTimer = setTimeout(() => {
        clearInterval(pollTimer);
      }, 15000);
    }

    return () => {
      isActive = false;
      clearInterval(pollTimer);
      clearTimeout(timeoutTimer);
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [onVerify]);

  if (!TURNSTILE_SITE_KEY) return null;

  return <div ref={containerRef} style={{ marginBottom: 'var(--space-md)' }} />;
}
