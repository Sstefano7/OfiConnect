const cache = new Map();

function cacheKey(lat1, lon1, lat2, lon2) {
  return `${lat1.toFixed(4)},${lon1.toFixed(4)},${lat2.toFixed(4)},${lon2.toFixed(4)}`;
}

export function calculateDistance(lat1, lon1, lat2, lon2) {
  if (!lat1 || !lon1 || !lat2 || !lon2) return '-';

  const key = cacheKey(lat1, lon1, lat2, lon2);
  const cached = cache.get(key);
  if (cached !== undefined) return cached;

  if (lat1 === lat2 && lon1 === lon2) {
    cache.set(key, '0.0');
    return '0.0';
  }

  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon/2) * Math.sin(dLon/2);
    
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  const distance = (R * c).toFixed(1);
  
  cache.set(key, distance);
  if (cache.size > 1000) {
    const firstKey = cache.keys().next().value;
    cache.delete(firstKey);
  }
  return distance;
}
