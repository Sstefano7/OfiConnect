import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export default function MapView({
  providers = [],
  height = '400px',
  center = [-34.6037, -58.3816],
  showUserMarker = true,
  liveMarker = null,
}) {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const liveMarkerRef = useRef(null);
  const markersRef = useRef({});
  const userMarkerRef = useRef(null);
  const circlesRef = useRef({});

  useEffect(() => {
    if (!mapRef.current) return;

    if (!mapInstanceRef.current) {
      const map = L.map(mapRef.current).setView(center, 13);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);
      mapInstanceRef.current = map;
    }

    const map = mapInstanceRef.current;
    map.setView(center, map.getZoom());

    const validProviders = providers.filter(
      p => p.lat != null && p.lng != null && !isNaN(Number(p.lat)) && !isNaN(Number(p.lng))
    );

    const currentIds = new Set(validProviders.map(p => p.id));

    Object.keys(markersRef.current).forEach(id => {
      if (!currentIds.has(id)) {
        map.removeLayer(markersRef.current[id]);
        delete markersRef.current[id];
        if (circlesRef.current[id]) {
          map.removeLayer(circlesRef.current[id]);
          delete circlesRef.current[id];
        }
      }
    });

    validProviders.forEach(provider => {
      if (markersRef.current[provider.id]) {
        const existingMarker = markersRef.current[provider.id];
        const newLat = Number(provider.lat);
        const newLng = Number(provider.lng);
        const oldLatLng = existingMarker.getLatLng();
        if (oldLatLng.lat !== newLat || oldLatLng.lng !== newLng) {
          existingMarker.setLatLng([newLat, newLng]);
        }
        return;
      }

      const markerColor = provider.is_available ? '#2ECC71' : '#FF4757';
      const providerIcon = L.divIcon({
        html: `<div style="
          width:32px;height:32px;
          background:${provider.color || '#FF6B35'};
          border-radius:50%;
          border:2px solid ${markerColor};
          display:flex;align-items:center;justify-content:center;
          font-size:14px;font-weight:bold;color:white;
          box-shadow:0 2px 8px rgba(0,0,0,0.3);
          font-family:'Outfit',sans-serif;
        ">${(provider.full_name || '?').split(' ').map(n => n[0]).join('')}</div>`,
        iconSize: [32, 32],
        className: '',
      });

      const marker = L.marker([Number(provider.lat), Number(provider.lng)], { icon: providerIcon })
        .addTo(map)
        .bindPopup(`
          <div style="font-family:'Outfit',sans-serif;min-width:180px;">
            <strong style="font-size:14px;">${provider.full_name}</strong>
            <div style="color:#666;font-size:12px;margin:4px 0;">${provider.category_name || ''}</div>
            <div style="font-size:12px;">
              <span style="color:gold;">★</span> ${provider.rating ?? '—'} (${provider.review_count ?? 0} reseñas)
            </div>
            ${provider.distance != null ? `<div style="font-size:12px;color:#888;margin-top:2px;">📍 ${provider.distance} km</div>` : ''}
            <div style="margin-top:6px;font-size:11px;padding:2px 8px;border-radius:10px;display:inline-block;${provider.is_available ? 'background:#E8F5E9;color:#27AE60;' : 'background:#FFEBEE;color:#E53935;'}">
              ${provider.is_available ? '● Disponible' : '● Ocupado'}
            </div>
          </div>
        `);

      markersRef.current[provider.id] = marker;

      if (provider.coverage_radius) {
        const circle = L.circle([Number(provider.lat), Number(provider.lng)], {
          color: provider.color || '#FF6B35',
          fillColor: provider.color || '#FF6B35',
          fillOpacity: 0.1,
          weight: 1,
          radius: provider.coverage_radius * 1000,
        }).addTo(map);
        circlesRef.current[provider.id] = circle;
      }
    });

    // User marker
    if (showUserMarker) {
      if (!userMarkerRef.current) {
        const userIcon = L.divIcon({
          html: '<div style="width:16px;height:16px;background:#3498DB;border-radius:50%;border:3px solid white;box-shadow:0 0 10px rgba(52,152,219,0.5);"></div>',
          iconSize: [16, 16],
          className: '',
        });
        userMarkerRef.current = L.marker(center, { icon: userIcon })
          .addTo(map)
          .bindPopup('<strong>Tu ubicación</strong>');
      } else {
        userMarkerRef.current.setLatLng(center);
      }
    } else if (userMarkerRef.current) {
      map.removeLayer(userMarkerRef.current);
      userMarkerRef.current = null;
    }

    // Fit bounds only when the set of providers changes (not on every re-render)
    const markerCount = validProviders.length;
    const hasBoundsChanged = markerCount !== (map._lastBoundsCount);
    if (hasBoundsChanged && markerCount > 0) {
      const bounds = L.latLngBounds(validProviders.map(p => [Number(p.lat), Number(p.lng)]));

      validProviders.forEach(p => {
        if (p.coverage_radius) {
          const latDelta = (p.coverage_radius * 1000) / 111000;
          const lngDelta = (p.coverage_radius * 1000) / (111000 * Math.cos(Number(p.lat) * Math.PI / 180));
          bounds.extend([Number(p.lat) + latDelta, Number(p.lng) + lngDelta]);
          bounds.extend([Number(p.lat) - latDelta, Number(p.lng) - lngDelta]);
        }
      });

      bounds.extend(center);
      map.fitBounds(bounds, { padding: [50, 50] });
      map._lastBoundsCount = markerCount;
    }
  }, [providers, center, showUserMarker]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (liveMarkerRef.current) {
      map.removeLayer(liveMarkerRef.current);
      liveMarkerRef.current = null;
    }

    if (liveMarker && liveMarker.lat && liveMarker.lng) {
      const pulseIcon = L.divIcon({
        html: `<div style="position:relative;width:36px;height:36px;">
          <div style="position:absolute;inset:0;background:#2ECC71;border-radius:50%;opacity:0.35;animation:mpulse 1.5s infinite;"></div>
          <div style="position:absolute;inset:4px;background:#2ECC71;border-radius:50%;border:2px solid white;display:flex;align-items:center;justify-content:center;font-size:14px;">🏃</div>
        </div>
        <style>@keyframes mpulse{0%{transform:scale(1);opacity:0.35}70%{transform:scale(2.2);opacity:0}100%{transform:scale(1);opacity:0}}</style>`,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
        className: '',
      });
      liveMarkerRef.current = L.marker([liveMarker.lat, liveMarker.lng], { icon: pulseIcon })
        .addTo(map)
        .bindPopup(`<strong>${liveMarker.label || 'Prestador en camino'} 🚶</strong>`);
      map.setView([liveMarker.lat, liveMarker.lng], 15);
    }
  }, [liveMarker]);

  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      markersRef.current = {};
      circlesRef.current = {};
      userMarkerRef.current = null;
      liveMarkerRef.current = null;
    };
  }, []);

  return (
    <div className="map-container" style={{ height }}>
      <div ref={mapRef} style={{ width: '100%', height: '100%' }} />
    </div>
  );
}
