import { formatDuration, projectPointOntoRoute, routePositionLabel, sampleRouteAtFraction } from "./geo";
import type { Origin, OriginCity, PlaceRecord, TravelMode } from "./types";

// Session in-memory cache so panning and re-planning never hammers free servers.
const responseCache = new Map<string, { value: unknown; fetchedAt: number }>();
const CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes

function getCached<T>(key: string): T | undefined {
  const entry = responseCache.get(key);
  if (!entry) return undefined;
  if (Date.now() - entry.fetchedAt > CACHE_TTL_MS) {
    responseCache.delete(key);
    return undefined;
  }
  return entry.value as T;
}

function setCached(key: string, value: unknown): void {
  responseCache.set(key, { value, fetchedAt: Date.now() });
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 12000): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

// ---------- ROUTE (OSRM public demo) ----------

export interface RouteResult {
  coords: Array<[number, number]>; // [lon, lat]
  distanceKm: number;
  durationSec: number;
  profileNote: string;
  source: "OSRM (OpenStreetMap)";
}

export interface RouteResponse {
  ok: boolean;
  route?: RouteResult;
  error?: string;
  source: string;
}

export async function fetchRoute(
  origin: Origin,
  destination: PlaceRecord,
  mode: TravelMode,
): Promise<RouteResponse> {
  const key = `route:${origin.lat.toFixed(4)},${origin.lon.toFixed(4)}->${destination.lat.toFixed(4)},${destination.lon.toFixed(4)}`;
  const cached = getCached<RouteResponse>(key);
  if (cached) {
    if (cached.ok && cached.route) {
      return {
        ...cached,
        route: {
          ...cached.route,
          profileNote:
            mode === "motorbike"
              ? "OSRM’s public server has no motorbike profile, so this uses the car road geometry. Check two-wheel advisories below."
              : "Car driving profile via OSRM.",
        },
      };
    }
    return cached;
  }

  const url = `https://router.project-osrm.org/route/v1/driving/${origin.lon.toFixed(5)},${origin.lat.toFixed(5)};${destination.lon.toFixed(5)},${destination.lat.toFixed(5)}?overview=full&geometries=geojson&steps=false`;
  try {
    const res = await fetchWithTimeout(url, {}, 14000);
    if (!res.ok) {
      return {
        ok: false,
        source: "OSRM (OpenStreetMap)",
        error: `OSRM returned HTTP ${res.status}. No straight line was substituted.`,
      };
    }
    const data = (await res.json()) as {
      code?: string;
      routes?: Array<{
        distance: number;
        duration: number;
        geometry?: { coordinates?: Array<[number, number]> };
      }>;
    };
    const first = data.routes?.[0];
    const coords = first?.geometry?.coordinates ?? [];
    if (data.code !== "Ok" || !first || coords.length < 2) {
      const fail: RouteResponse = {
        ok: false,
        source: "OSRM (OpenStreetMap)",
        error:
          "No drivable road route was found between those points (for example across an ocean or closed mountain link). No straight line was drawn.",
      };
      setCached(key, fail);
      return fail;
    }
    const result: RouteResponse = {
      ok: true,
      source: "OSRM (OpenStreetMap)",
      route: {
        coords,
        distanceKm: first.distance / 1000,
        durationSec: first.duration,
        profileNote:
          mode === "motorbike"
            ? "OSRM’s public server has no motorbike profile, so this uses the car road geometry. Check two-wheel advisories below."
            : "Car driving profile via OSRM.",
        source: "OSRM (OpenStreetMap)",
      },
    };
    setCached(key, result);
    return result;
  } catch (err) {
    return {
      ok: false,
      source: "OSRM (OpenStreetMap)",
      error:
        err instanceof Error && err.name === "AbortError"
          ? "The public OSRM routing server timed out. No straight line was drawn."
          : "Could not reach the public OSRM routing server. No straight line was drawn.",
    };
  }
}

// ---------- WEATHER (Open-Meteo) ----------

export interface HourlyPoint {
  time: string; // ISO local
  tempC: number;
  precipProb: number;
  rainMm: number;
  snowCm: number;
  windKph: number;
  weatherCode: number;
}

export interface LocationForecast {
  label: string;
  lat: number;
  lon: number;
  currentTempC: number;
  currentWindKph: number;
  currentWeatherCode: number;
  currentLabel: string;
  next24h: HourlyPoint[];
  daily: Array<{
    date: string;
    tempMaxC: number;
    tempMinC: number;
    precipProbMax: number;
    rainSumMm: number;
    snowSumCm: number;
    weatherCode: number;
    label: string;
  }>;
}

export interface WeatherResponse {
  ok: boolean;
  destination?: LocationForecast;
  midpoint?: LocationForecast;
  error?: string;
  source: "Open-Meteo";
}

export function describeWeatherCode(code: number): string {
  if (code === 0) return "Clear sky";
  if (code === 1) return "Mainly clear";
  if (code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Fog or rime fog";
  if (code >= 51 && code <= 55) return "Drizzle";
  if (code === 56 || code === 57) return "Freezing drizzle";
  if (code >= 61 && code <= 65) return "Rain";
  if (code === 66 || code === 67) return "Freezing rain";
  if (code >= 71 && code <= 75) return "Snowfall";
  if (code === 77) return "Snow grains";
  if (code >= 80 && code <= 82) return "Rain showers";
  if (code === 85 || code === 86) return "Snow showers";
  if (code === 95) return "Thunderstorm";
  if (code === 96 || code === 99) return "Thunderstorm with hail";
  return "Variable conditions";
}

interface RawOpenMeteoLocation {
  current?: {
    temperature_2m?: number;
    wind_speed_10m?: number;
    weather_code?: number;
  };
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
    precipitation_probability?: number[];
    rain?: number[];
    snowfall?: number[];
    wind_speed_10m?: number[];
    weather_code?: number[];
  };
  daily?: {
    time?: string[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    precipitation_probability_max?: number[];
    rain_sum?: number[];
    snowfall_sum?: number[];
    weather_code?: number[];
  };
}

function parseOpenMeteo(raw: RawOpenMeteoLocation, label: string, lat: number, lon: number): LocationForecast {
  const hTime = raw.hourly?.time ?? [];
  const next24h: HourlyPoint[] = hTime.slice(0, 36).map((t, idx) => ({
    time: t,
    tempC: raw.hourly?.temperature_2m?.[idx] ?? 0,
    precipProb: raw.hourly?.precipitation_probability?.[idx] ?? 0,
    rainMm: raw.hourly?.rain?.[idx] ?? 0,
    snowCm: raw.hourly?.snowfall?.[idx] ?? 0,
    windKph: raw.hourly?.wind_speed_10m?.[idx] ?? 0,
    weatherCode: raw.hourly?.weather_code?.[idx] ?? 0,
  }));
  const dTime = raw.daily?.time ?? [];
  const daily = dTime.slice(0, 3).map((d, idx) => {
    const code = raw.daily?.weather_code?.[idx] ?? 0;
    return {
      date: d,
      tempMaxC: raw.daily?.temperature_2m_max?.[idx] ?? 0,
      tempMinC: raw.daily?.temperature_2m_min?.[idx] ?? 0,
      precipProbMax: raw.daily?.precipitation_probability_max?.[idx] ?? 0,
      rainSumMm: raw.daily?.rain_sum?.[idx] ?? 0,
      snowSumCm: raw.daily?.snowfall_sum?.[idx] ?? 0,
      weatherCode: code,
      label: describeWeatherCode(code),
    };
  });
  const code = raw.current?.weather_code ?? 0;
  return {
    label,
    lat,
    lon,
    currentTempC: raw.current?.temperature_2m ?? 0,
    currentWindKph: raw.current?.wind_speed_10m ?? 0,
    currentWeatherCode: code,
    currentLabel: describeWeatherCode(code),
    next24h,
    daily,
  };
}

export async function fetchWeather(
  destination: PlaceRecord,
  midpoint?: { lat: number; lon: number; label: string },
): Promise<WeatherResponse> {
  const midKey = midpoint ? `${midpoint.lat.toFixed(2)},${midpoint.lon.toFixed(2)}` : "none";
  const key = `weather:${destination.lat.toFixed(2)},${destination.lon.toFixed(2)}|${midKey}`;
  const cached = getCached<WeatherResponse>(key);
  if (cached) return cached;

  const lats = midpoint
    ? `${destination.lat.toFixed(4)},${midpoint.lat.toFixed(4)}`
    : destination.lat.toFixed(4);
  const lons = midpoint
    ? `${destination.lon.toFixed(4)},${midpoint.lon.toFixed(4)}`
    : destination.lon.toFixed(4);
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}` +
    `&current=temperature_2m,wind_speed_10m,weather_code` +
    `&hourly=temperature_2m,precipitation_probability,rain,snowfall,wind_speed_10m,weather_code` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,rain_sum,snowfall_sum` +
    `&forecast_days=3&timezone=auto`;

  try {
    const res = await fetchWithTimeout(url, {}, 12000);
    if (!res.ok) {
      return {
        ok: false,
        source: "Open-Meteo",
        error: `Open-Meteo returned HTTP ${res.status}.`,
      };
    }
    const json = (await res.json()) as RawOpenMeteoLocation | RawOpenMeteoLocation[];
    const list = Array.isArray(json) ? json : [json];
    const destForecast = list[0]
      ? parseOpenMeteo(list[0], destination.name, destination.lat, destination.lon)
      : undefined;
    const midForecast =
      midpoint && list[1]
        ? parseOpenMeteo(list[1], midpoint.label, midpoint.lat, midpoint.lon)
        : undefined;
    const result: WeatherResponse = {
      ok: Boolean(destForecast),
      destination: destForecast,
      midpoint: midForecast,
      source: "Open-Meteo",
    };
    setCached(key, result);
    return result;
  } catch (err) {
    return {
      ok: false,
      source: "Open-Meteo",
      error:
        err instanceof Error && err.name === "AbortError"
          ? "Open-Meteo timed out."
          : "Could not reach Open-Meteo for the live forecast.",
    };
  }
}

// ---------- FUEL & FOOD (Overpass / OpenStreetMap) ----------

export interface CorridorStop {
  id: string;
  name: string;
  kind: "fuel" | "food";
  subkind: string;
  lat: number;
  lon: number;
  kmFromStart: number;
  fraction: number;
  positionLabel: string;
  distanceOffRouteKm: number;
}

export interface AmenitiesResponse {
  ok: boolean;
  fuel: CorridorStop[];
  food: CorridorStop[];
  source: "Overpass (OpenStreetMap)";
  error?: string;
}

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

export async function fetchCorridorAmenities(
  routeCoords: Array<[number, number]>,
  totalKm: number,
): Promise<AmenitiesResponse> {
  if (routeCoords.length < 2) {
    return { ok: false, fuel: [], food: [], source: "Overpass (OpenStreetMap)", error: "No route corridor available." };
  }
  const sMid = sampleRouteAtFraction(routeCoords, 0.5);
  const key = `overpass:${sMid.lat.toFixed(3)},${sMid.lon.toFixed(3)}:${Math.round(totalKm)}`;
  const cached = getCached<AmenitiesResponse>(key);
  if (cached) return cached;

  // Sample 3 corridor points emphasizing the middle of the drive (not a pile at destination).
  const fractions = totalKm > 25 ? [0.28, 0.5, 0.72] : [0.5];
  const radiusM = totalKm > 200 ? 7000 : totalKm > 60 ? 5000 : 3000;
  const aroundClauses = fractions
    .map((f) => {
      const pt = sampleRouteAtFraction(routeCoords, f);
      const lat = pt.lat.toFixed(4);
      const lon = pt.lon.toFixed(4);
      return `nwr(around:${radiusM},${lat},${lon})["amenity"="fuel"];nwr(around:${radiusM},${lat},${lon})["amenity"~"^(restaurant|cafe|fast_food)$"];`;
    })
    .join("");

  const query = `[out:json][timeout:10];(${aroundClauses});out center 80;`;

  let lastError = "Overpass did not respond.";
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetchWithTimeout(
        endpoint,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
          body: `data=${encodeURIComponent(query)}`,
        },
        13000,
      );
      if (!res.ok) {
        lastError = `Overpass returned HTTP ${res.status}.`;
        continue;
      }
      const data = (await res.json()) as {
        elements?: Array<{
          type: string;
          id: number;
          lat?: number;
          lon?: number;
          center?: { lat: number; lon: number };
          tags?: Record<string, string>;
        }>;
      };
      const seen = new Set<string>();
      const fuel: CorridorStop[] = [];
      const food: CorridorStop[] = [];

      for (const el of data.elements ?? []) {
        const lat = el.lat ?? el.center?.lat;
        const lon = el.lon ?? el.center?.lon;
        const amenity = el.tags?.amenity;
        if (lat === undefined || lon === undefined || !amenity) continue;
        const rawName = el.tags?.name || el.tags?.brand;
        const label = rawName ? rawName.trim() : amenity === "fuel" ? "Unnamed fuel station" : `Unnamed ${amenity.replace("_", " ")}`;
        const dedupeKey = `${amenity}:${label.toLowerCase()}:${lat.toFixed(2)},${lon.toFixed(2)}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        const proj = projectPointOntoRoute(lat, lon, routeCoords);
        // Reject points far off the road or piled right at the start/end when route is long.
        const maxOffRouteKm = totalKm > 150 ? 6 : 3.5;
        if (proj.distanceToRouteKm > maxOffRouteKm) continue;
        if (totalKm > 40 && (proj.fraction < 0.08 || proj.fraction > 0.92)) continue;

        const stop: CorridorStop = {
          id: `${el.type}-${el.id}`,
          name: label,
          kind: amenity === "fuel" ? "fuel" : "food",
          subkind: amenity.replace("_", " "),
          lat,
          lon,
          kmFromStart: proj.kmFromStart,
          fraction: proj.fraction,
          positionLabel: routePositionLabel(proj.fraction, proj.kmFromStart),
          distanceOffRouteKm: proj.distanceToRouteKm,
        };
        if (stop.kind === "fuel") fuel.push(stop);
        else food.push(stop);
      }

      // Rank named stops + proximity to halfway (0.5) + closeness to road.
      const scoreStop = (s: CorridorStop) => {
        const unnamedPenalty = s.name.startsWith("Unnamed") ? 0.35 : 0;
        const midDist = Math.abs(s.fraction - 0.5);
        return midDist * 0.7 + s.distanceOffRouteKm * 0.08 + unnamedPenalty;
      };

      const pickedFuel = fuel
        .sort((a, b) => scoreStop(a) - scoreStop(b))
        .slice(0, 5)
        .sort((a, b) => a.kmFromStart - b.kmFromStart);

      const pickedFood = food
        .sort((a, b) => scoreStop(a) - scoreStop(b))
        .slice(0, 6)
        .sort((a, b) => a.kmFromStart - b.kmFromStart);

      const result: AmenitiesResponse = {
        ok: true,
        fuel: pickedFuel,
        food: pickedFood,
        source: "Overpass (OpenStreetMap)",
      };
      setCached(key, result);
      return result;
    } catch (err) {
      lastError =
        err instanceof Error && err.name === "AbortError"
          ? "Overpass timed out while querying stops along the route."
          : "Could not reach Overpass for fuel and food along the route.";
    }
  }

  return {
    ok: false,
    fuel: [],
    food: [],
    source: "Overpass (OpenStreetMap)",
    error: lastError,
  };
}

// ---------- GEOCODING FALLBACK (Nominatim / OpenStreetMap) ----------

export async function geocodeCityNominatim(query: string): Promise<OriginCity | null> {
  const cleaned = query.trim();
  if (!cleaned) return null;
  const key = `geocode:${cleaned.toLowerCase()}`;
  const cached = getCached<OriginCity | null>(key);
  if (cached !== undefined) return cached;

  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(cleaned)}`;
  try {
    const res = await fetchWithTimeout(
      url,
      { headers: { Accept: "application/json" } },
      10000,
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{
      place_id: number;
      lat: string;
      lon: string;
      name?: string;
      display_name: string;
    }>;
    const first = rows[0];
    if (!first) {
      setCached(key, null);
      return null;
    }
    const shortName = first.name || first.display_name.split(",")[0] || cleaned;
    const city: OriginCity = {
      id: `nom-${first.place_id}`,
      name: shortName.trim(),
      country: first.display_name.split(",").slice(-1)[0]?.trim() || "",
      lat: Number(first.lat),
      lon: Number(first.lon),
    };
    setCached(key, city);
    return city;
  } catch {
    return null;
  }
}

export { formatDuration };
