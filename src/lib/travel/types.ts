export type Genre =
  | "snow"
  | "view"
  | "romantic"
  | "food"
  | "quiet"
  | "coast"
  | "pilgrimage"
  | "walk";

export type TreeLevel = "earth" | "country" | "region" | "city" | "place";

export type TravelMode = "car" | "motorbike";

export interface Origin {
  label: string;
  lat: number;
  lon: number;
  source: "gps" | "catalog" | "geocoded";
}

export interface PlaceRecord {
  id: string;
  name: string;
  country: string;
  countryCode: string;
  /** Real administrative region (state, prefecture, canton, county). Undefined when the country has no state level to show. */
  region?: string;
  city: string;
  lat: number;
  lon: number;
  genres: Genre[];
  /** Editorial quality score (0-100), always labeled "Ephiphos score". */
  score: number;
  scoreSource: "Ephiphos score";
  summary: string;
  whyLine: string;
  bestSeason: string;
  bestTimeOfDay: string;
  visitLength: string;
  /** Specific road condition warning if poor in rain or snow. */
  roadNote?: string;
  /** Extra caution specifically for motorbike riders. */
  motorbikeNote?: string;
  highPass?: boolean;
  poorInWeather?: Array<"rain" | "snow">;
  elevationM?: number;
  /** Key months (1-12) when the place is at its best / snow window. */
  snowMonths?: number[];
}

export interface OriginCity {
  id: string;
  name: string;
  region?: string;
  country: string;
  lat: number;
  lon: number;
}

export interface TreeSelection {
  level: TreeLevel;
  country?: string;
  region?: string;
  city?: string;
  placeId?: string;
}

export interface BranchItem {
  id: string;
  level: TreeLevel;
  label: string;
  subtitle: string;
  lat: number;
  lon: number;
  score: number;
  distanceKm?: number;
  blendedRank?: number;
  count?: number;
  selection: TreeSelection;
  place?: PlaceRecord;
  whyLine: string;
  isTop5?: boolean;
  genres?: Genre[];
}

export interface ParsedQuery {
  raw: string;
  genres: Genre[];
  nearMe: boolean;
  countryMatch?: string;
  regionMatch?: string;
  cityMatch?: string;
  terms: string[];
}

export interface BranchResult {
  mode: "drill" | "search";
  title: string;
  subtitle: string;
  path: Array<{ label: string; selection: TreeSelection }>;
  items: BranchItem[];
  best: BranchItem | null;
  nearest: BranchItem | null;
  isCountryGenreTop5: boolean;
  parsedQuery?: ParsedQuery;
}

export interface PlaceSource {
  readonly id: string;
  readonly scoreLabel: string;
  getAllPlaces(): PlaceRecord[];
  getCountries(): string[];
  hasRegions(country: string): boolean;
  getRegions(country: string): string[];
  getCities(country: string, region?: string): string[];
  getPlacesByCity(country: string, city: string, region?: string): PlaceRecord[];
  getPlaceById(id: string): PlaceRecord | undefined;
  getOriginCities(): OriginCity[];
  findOriginCity(query: string): OriginCity | undefined;
}
