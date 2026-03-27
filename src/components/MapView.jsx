import { useEffect, useRef } from 'react';

export default function MapView({ providers, height = '400px', center = [-34.6037, -58.3816] }) {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);

  useEffect(() => {
    // Dynamically import leaflet since we load from CDN
    if (!window.L || !mapRef.current) return;

    // Only create map once
    if (!mapInstanceRef.current) {
      const L = window.L;
      const map = L.map(mapRef.current).setView(center, 13);
      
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

    // Add user location marker (solo en SearchPage, asumimos que si no hay providers es perfil propio, pero mejor lo dejamos para Search)
    const userIcon = L.divIcon({
      html: '<div style="width:16px;height:16px;background:#3498DB;border-radius:50%;border:3px solid white;box-shadow:0 0 10px rgba(52,152,219,0.5);"></div>',
      iconSize: [16, 16],
      className: ''
    });
    L.marker(center, { icon: userIcon })
      .addTo(map)
      .bindPopup('<strong>Tu ubicación</strong>');

    // Add provider markers (only providers with valid coordinates)
    const validProviders = providers.filter(
      p => p.lat != null && p.lng != null && !isNaN(p.lat) && !isNaN(p.lng)
    );
    validProviders.forEach(provider => {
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

      // Agregar círculo de cobertura si el proveedor lo tiene
      if (provider.coverage_radius) {
        L.circle([provider.lat, provider.lng], {
          color: provider.color,
          fillColor: provider.color,
          fillOpacity: 0.1,
          weight: 1,
          radius: provider.coverage_radius * 1000 // KM a Metros
        }).addTo(map);
      }
    });

    // Fit bounds to valid markers only
    const validForBounds = providers.filter(p => p.lat != null && p.lng != null && !isNaN(p.lat) && !isNaN(p.lng));
    if (validForBounds.length > 0) {
      const bounds = L.latLngBounds(
        validForBounds.map(p => [p.lat, p.lng])
      );
      
      // Expandir bounds para incluir el radio de cobertura
      validForBounds.forEach(p => {
        if (p.coverage_radius) {
          // Aproximación simple: 1 grado latino ~ 111km
          const latDelta = (p.coverage_radius * 1000) / 111000;
          const lngDelta = (p.coverage_radius * 1000) / (111000 * Math.cos(p.lat * Math.PI / 180));
          bounds.extend([p.lat + latDelta, p.lng + lngDelta]);
          bounds.extend([p.lat - latDelta, p.lng - lngDelta]);
        }
      });
      
      bounds.extend(center); // Include user center location
      map.fitBounds(bounds, { padding: [50, 50] });
    } else {
      map.setView(center, 13);
    }

    return () => {
      // Don't destroy map on cleanup, just clear markers
    };
  }, [providers, center]);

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
