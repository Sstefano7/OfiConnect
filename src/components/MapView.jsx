import { useEffect, useRef } from 'react';

export default function MapView({ providers, height = '400px' }) {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);

  useEffect(() => {
    // Dynamically import leaflet since we load from CDN
    if (!window.L || !mapRef.current) return;

    // Only create map once
    if (!mapInstanceRef.current) {
      const L = window.L;
      const map = L.map(mapRef.current).setView([-34.6037, -58.3816], 13);
      
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);

      mapInstanceRef.current = map;
    }

    const L = window.L;
    const map = mapInstanceRef.current;

    // Clear existing markers
    map.eachLayer(layer => {
      if (layer instanceof L.Marker) {
        map.removeLayer(layer);
      }
    });

    // Add user location marker
    const userIcon = L.divIcon({
      html: '<div style="width:16px;height:16px;background:#3498DB;border-radius:50%;border:3px solid white;box-shadow:0 0 10px rgba(52,152,219,0.5);"></div>',
      iconSize: [16, 16],
      className: ''
    });
    L.marker([-34.6037, -58.3816], { icon: userIcon })
      .addTo(map)
      .bindPopup('<strong>Tu ubicación</strong>');

    // Add provider markers
    providers.forEach(provider => {
      const markerColor = provider.is_available ? '#2ECC71' : '#FF4757';
      const providerIcon = L.divIcon({
        html: `<div style="
          width:32px;height:32px;
          background:${provider.color};
          border-radius:50%;
          border:2px solid ${markerColor};
          display:flex;align-items:center;justify-content:center;
          font-size:14px;font-weight:bold;color:white;
          box-shadow:0 2px 8px rgba(0,0,0,0.3);
          font-family:'Outfit',sans-serif;
        ">${provider.full_name.split(' ').map(n => n[0]).join('')}</div>`,
        iconSize: [32, 32],
        className: ''
      });

      L.marker([provider.lat, provider.lng], { icon: providerIcon })
        .addTo(map)
        .bindPopup(`
          <div style="font-family:'Outfit',sans-serif;min-width:180px;">
            <strong style="font-size:14px;">${provider.full_name}</strong>
            <div style="color:#666;font-size:12px;margin:4px 0;">${provider.category_name}</div>
            <div style="font-size:12px;">
              <span style="color:gold;">★</span> ${provider.rating} (${provider.review_count} reseñas)
            </div>
            <div style="font-size:12px;color:#888;margin-top:2px;">📍 ${provider.distance} km</div>
            <div style="margin-top:6px;font-size:11px;padding:2px 8px;border-radius:10px;display:inline-block;${provider.is_available ? 'background:#E8F5E9;color:#27AE60;' : 'background:#FFEBEE;color:#E53935;'}">
              ${provider.is_available ? '● Disponible' : '● Ocupado'}
            </div>
          </div>
        `);
    });

    // Fit bounds to markers if we have them
    if (providers.length > 0) {
      const bounds = L.latLngBounds(
        providers.map(p => [p.lat, p.lng])
      );
      bounds.extend([-34.6037, -58.3816]); // Include user location
      map.fitBounds(bounds, { padding: [50, 50] });
    }

    return () => {
      // Don't destroy map on cleanup, just clear markers
    };
  }, [providers]);

  // Cleanup map on unmount
  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  return (
    <div className="map-container" style={{ height }}>
      <div ref={mapRef} style={{ width: '100%', height: '100%' }}></div>
    </div>
  );
}
