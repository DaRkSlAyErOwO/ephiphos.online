const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  if (km < 1000) return `${Math.round(km)} km`;
  return `${Math.round(km).toLocaleString()} km`;
}

export function formatDuration(seconds: number): string {
  const totalMinutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} min`;
  if (minutes === 0) return `${hours} hr`;
  return `${hours} hr ${minutes} min`;
}

export function averageCoords(points: Array<{ lat: number; lon: number }>): { lat: number; lon: number } {
  if (points.length === 0) return { lat: 20, lon: 0 };
  let lat = 0;
  let lon = 0;
  for (const p of points) {
    lat += p.lat;
    lon += p.lon;
  }
  return { lat: lat / points.length, lon: lon / points.length };
}

export function computeBounds(
  points: Array<{ lat: number; lon: number }>,
): [[number, number], [number, number]] {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  for (const p of points) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lon < minLon) minLon = p.lon;
    if (p.lon > maxLon) maxLon = p.lon;
  }
  if (!Number.isFinite(minLat)) {
    return [
      [-15, -18],
      [68, 52],
    ];
  }
  return [
    [minLon, minLat],
    [maxLon, maxLat],
  ];
}

/**
 * Given a polyline of [lon, lat] coordinates, compute cumulative km at each vertex
 * and return the interpolated point at fraction `t` in [0, 1].
 */
export function sampleRouteAtFraction(
  coords: Array<[number, number]>,
  fraction: number,
): { lon: number; lat: number; kmFromStart: number; totalKm: number } {
  if (coords.length === 0) return { lon: 0, lat: 0, kmFromStart: 0, totalKm: 0 };
  if (coords.length === 1) {
    return { lon: coords[0][0], lat: coords[0][1], kmFromStart: 0, totalKm: 0 };
  }
  const cum: number[] = [0];
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1];
    const curr = coords[i];
    total += haversineKm(prev[1], prev[0], curr[1], curr[0]);
    cum.push(total);
  }
  const target = Math.max(0, Math.min(1, fraction)) * total;
  for (let i = 1; i < cum.length; i++) {
    if (cum[i] >= target) {
      const segLen = cum[i] - cum[i - 1] || 1;
      const ratio = (target - cum[i - 1]) / segLen;
      return {
        lon: coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * ratio,
        lat: coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * ratio,
        kmFromStart: target,
        totalKm: total,
      };
    }
  }
  const last = coords[coords.length - 1];
  return { lon: last[0], lat: last[1], kmFromStart: total, totalKm: total };
}

/**
 * Approximate position along a route polyline (fraction 0..1 and distance to route line in km).
 */
export function projectPointOntoRoute(
  lat: number,
  lon: number,
  coords: Array<[number, number]>,
): { fraction: number; kmFromStart: number; distanceToRouteKm: number; totalKm: number } {
  if (coords.length === 0) {
    return { fraction: 0, kmFromStart: 0, distanceToRouteKm: Infinity, totalKm: 0 };
  }
  // Subsample long polylines for speed while preserving accuracy.
  const stride = Math.max(1, Math.floor(coords.length / 240));
  const cum: number[] = [0];
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    total += haversineKm(coords[i - 1][1], coords[i - 1][0], coords[i][1], coords[i][0]);
    cum.push(total);
  }
  let bestDist = Infinity;
  let bestIdx = 0;
  for (let i = 0; i < coords.length; i += stride) {
    const d = haversineKm(lat, lon, coords[i][1], coords[i][0]);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  const lastIdx = coords.length - 1;
  const lastDist = haversineKm(lat, lon, coords[lastIdx][1], coords[lastIdx][0]);
  if (lastDist < bestDist) {
    bestDist = lastDist;
    bestIdx = lastIdx;
  }
  const kmFromStart = cum[bestIdx];
  return {
    fraction: total > 0 ? kmFromStart / total : 0,
    kmFromStart,
    distanceToRouteKm: bestDist,
    totalKm: total,
  };
}

export function routePositionLabel(fraction: number, kmFromStart: number): string {
  const roundedKm = Math.round(kmFromStart);
  if (fraction >= 0.42 && fraction <= 0.58) return `About halfway (${roundedKm} km)`;
  if (fraction < 0.25) return `Early on the drive (${roundedKm} km)`;
  if (fraction < 0.42) return `First half (${roundedKm} km)`;
  if (fraction <= 0.72) return `Past halfway (${roundedKm} km)`;
  return `Near the final stretch (${roundedKm} km)`;
}
