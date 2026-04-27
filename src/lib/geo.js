/**
 * Calcula la distancia en kilómetros entre dos coordenadas usando la fórmula de Haversine.
 * 
 * @param {number} lat1 Latitud del punto 1
 * @param {number} lon1 Longitud del punto 1
 * @param {number} lat2 Latitud del punto 2
 * @param {number} lon2 Longitud del punto 2
 * @returns {string} Distancia en km redondeada a un decimal (ej: "2.5")
 */
export function calculateDistance(lat1, lon1, lat2, lon2) {
  if (!lat1 || !lon1 || !lat2 || !lon2) return '-';

  const R = 6371; // Radio de la Tierra en km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon/2) * Math.sin(dLon/2);
    
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  const distance = R * c;
  
  return distance.toFixed(1);
}
