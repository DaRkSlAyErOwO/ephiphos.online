import { LOCAL_PLACES, ORIGIN_CITIES } from "./local-catalog";
import type { OriginCity, PlaceRecord, PlaceSource } from "./types";

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function uniqueSorted(values: string[]): string[] {
  return Array.from(new Set(values)).sort((a, b) => a.localeCompare(b));
}

/**
 * Default local implementation of PlaceSource.
 * A future paid API implementation can satisfy PlaceSource without changing the tree or trip planner.
 */
export function createLocalPlaceSource(
  places: PlaceRecord[] = LOCAL_PLACES,
  originCities: OriginCity[] = ORIGIN_CITIES,
): PlaceSource {
  return {
    id: "local-catalog",
    scoreLabel: "Ephiphos score",
    getAllPlaces() {
      return places;
    },
    getCountries() {
      return uniqueSorted(places.map((p) => p.country));
    },
    hasRegions(country: string) {
      return places.some((p) => p.country === country && Boolean(p.region));
    },
    getRegions(country: string) {
      return uniqueSorted(
        places
          .filter((p) => p.country === country && Boolean(p.region))
          .map((p) => p.region as string),
      );
    },
    getCities(country: string, region?: string) {
      return uniqueSorted(
        places
          .filter((p) => p.country === country && (!region || p.region === region))
          .map((p) => p.city),
      );
    },
    getPlacesByCity(country: string, city: string, region?: string) {
      return places
        .filter(
          (p) =>
            p.country === country &&
            p.city === city &&
            (!region || p.region === region),
        )
        .sort((a, b) => b.score - a.score);
    },
    getPlaceById(id: string) {
      return places.find((p) => p.id === id);
    },
    getOriginCities() {
      return originCities;
    },
    findOriginCity(query: string) {
      const q = normalize(query);
      if (!q) return undefined;
      const exact = originCities.find(
        (c) => normalize(c.name) === q || `${normalize(c.name)}, ${normalize(c.country)}` === q,
      );
      if (exact) return exact;
      const starts = originCities.find((c) => normalize(c.name).startsWith(q));
      if (starts) return starts;
      const placeMatch = places.find((p) => normalize(p.city) === q || normalize(p.name) === q);
      if (placeMatch) {
        return {
          id: `place-city-${placeMatch.id}`,
          name: placeMatch.city,
          region: placeMatch.region,
          country: placeMatch.country,
          lat: placeMatch.lat,
          lon: placeMatch.lon,
        };
      }
      return originCities.find((c) => normalize(c.name).includes(q));
    },
  };
}

export const defaultPlaceSource: PlaceSource = createLocalPlaceSource();
