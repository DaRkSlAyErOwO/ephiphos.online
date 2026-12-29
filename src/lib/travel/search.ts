import { averageCoords, formatDistance, haversineKm } from "./geo";
import type {
  BranchItem,
  BranchResult,
  Genre,
  Origin,
  ParsedQuery,
  PlaceRecord,
  PlaceSource,
  TreeSelection,
} from "./types";

export const ALL_GENRES: Array<{ id: Genre; label: string; sample: string }> = [
  { id: "snow", label: "Snow", sample: "where it snows" },
  { id: "view", label: "View", sample: "beautiful view" },
  { id: "romantic", label: "Romantic", sample: "romantic" },
  { id: "food", label: "Food", sample: "food" },
  { id: "quiet", label: "Quiet", sample: "quiet escape" },
  { id: "coast", label: "Coast", sample: "coast" },
  { id: "pilgrimage", label: "Pilgrimage", sample: "pilgrimage" },
  { id: "walk", label: "Walk", sample: "walk" },
];

const GENRE_SYNONYMS: Record<Genre, string[]> = {
  snow: [
    "snow",
    "snowy",
    "snows",
    "snowfall",
    "snowing",
    "winter",
    "ice",
    "icy",
    "glacier",
    "ski",
    "skiing",
    "powder",
    "frost",
    "frozen",
    "cold",
  ],
  view: [
    "view",
    "views",
    "vista",
    "scenic",
    "beautiful",
    "panorama",
    "panoramic",
    "lookout",
    "overlook",
    "ridge",
    "peak",
    "peaks",
    "mountain",
    "mountains",
    "sunset",
    "sunrise",
    "landscape",
  ],
  romantic: [
    "romantic",
    "romance",
    "couple",
    "couples",
    "honeymoon",
    "intimate",
    "cozy",
    "anniversary",
    "love",
    "date",
  ],
  food: [
    "food",
    "eat",
    "eating",
    "dining",
    "cafe",
    "cafes",
    "bakery",
    "coffee",
    "cuisine",
    "local",
    "market",
    "dinner",
  ],
  quiet: [
    "quiet",
    "calm",
    "peaceful",
    "serene",
    "secluded",
    "remote",
    "still",
    "solitude",
    "uncrowded",
    "slow",
    "silent",
    "escape",
  ],
  coast: [
    "coast",
    "coastal",
    "beach",
    "beaches",
    "sea",
    "ocean",
    "cliff",
    "cliffs",
    "shore",
    "bay",
    "fjord",
    "canal",
    "backwaters",
    "seaside",
  ],
  pilgrimage: [
    "pilgrimage",
    "temple",
    "monastery",
    "shrine",
    "sacred",
    "spiritual",
    "ghat",
    "holy",
    "prayer",
    "church",
  ],
  walk: [
    "walk",
    "walks",
    "walking",
    "hike",
    "hiking",
    "trek",
    "trekking",
    "trail",
    "trails",
    "stroll",
  ],
};

const STOP_WORDS = new Set([
  "where",
  "it",
  "is",
  "are",
  "in",
  "to",
  "the",
  "a",
  "an",
  "and",
  "or",
  "with",
  "for",
  "of",
  "on",
  "at",
  "me",
  "my",
  "i",
  "want",
  "go",
  "best",
  "good",
  "great",
  "places",
  "place",
  "spot",
  "spots",
  "some",
  "somewhere",
  "something",
  "find",
  "show",
  "trip",
  "near",
  "nearby",
  "around",
  "close",
  "closest",
  "nearest",
]);

function normalize(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

export function parseTravelQuery(raw: string, source: PlaceSource): ParsedQuery {
  const cleaned = normalize(raw);
  const tokens = cleaned ? cleaned.split(" ") : [];
  const genreSet = new Set<Genre>();

  const nearMe =
    /\b(near me|nearby|close to me|around me|closest|nearest)\b/.test(cleaned) ||
    (tokens.includes("near") && tokens.includes("me"));

  // Match country / region / city names directly inside the query phrase
  let countryMatch: string | undefined;
  let regionMatch: string | undefined;
  let cityMatch: string | undefined;

  const countries = source.getCountries();
  for (const country of countries) {
    const nc = normalize(country);
    if (nc && (cleaned === nc || cleaned.includes(` ${nc}`) || cleaned.includes(`${nc} `))) {
      countryMatch = country;
      break;
    }
  }
  // Support aliases like "usa" / "us" / "america" / "uk"
  if (!countryMatch) {
    if (/\b(usa|united states|america)\b/.test(cleaned)) {
      countryMatch = countries.find((c) => c === "United States");
    }
  }

  const allPlaces = source.getAllPlaces();
  for (const p of allPlaces) {
    if (p.region) {
      const nr = normalize(p.region);
      if (nr && nr.length >= 4 && cleaned.includes(nr)) {
        regionMatch = p.region;
        countryMatch = countryMatch ?? p.country;
        break;
      }
    }
  }

  for (const p of allPlaces) {
    const nc = normalize(p.city);
    if (nc && nc.length >= 3 && (cleaned === nc || cleaned.includes(` ${nc}`) || cleaned.includes(`${nc} `))) {
      cityMatch = p.city;
      regionMatch = regionMatch ?? p.region;
      countryMatch = countryMatch ?? p.country;
      break;
    }
  }

  // Map genre synonyms
  const usedForGeo = new Set(
    [countryMatch, regionMatch, cityMatch]
      .filter(Boolean)
      .flatMap((s) => normalize(s as string).split(" ")),
  );

  for (const token of tokens) {
    for (const [genre, synonyms] of Object.entries(GENRE_SYNONYMS) as Array<[Genre, string[]]>) {
      if (synonyms.includes(token)) {
        genreSet.add(genre);
      }
    }
  }

  const genreWordSet = new Set(Object.values(GENRE_SYNONYMS).flat());
  const terms = tokens.filter(
    (t) =>
      t.length >= 2 &&
      !STOP_WORDS.has(t) &&
      !genreWordSet.has(t) &&
      !usedForGeo.has(t),
  );

  return {
    raw,
    genres: Array.from(genreSet),
    nearMe,
    countryMatch,
    regionMatch,
    cityMatch,
    terms,
  };
}

function blendedScore(score: number, distanceKm: number | undefined, strongNearBias: boolean): number {
  const quality = score / 100;
  if (distanceKm === undefined) return quality;
  const decayKm = strongNearBias ? 450 : 1200;
  const proximity = Math.exp(-distanceKm / decayKm);
  return strongNearBias ? quality * 0.35 + proximity * 0.65 : quality * 0.62 + proximity * 0.38;
}

function distanceNote(distanceKm: number | undefined, origin: Origin | null): string {
  if (distanceKm === undefined || !origin) return "";
  return `${formatDistance(distanceKm)} from ${origin.label}`;
}

function placeToBranchItem(
  place: PlaceRecord,
  origin: Origin | null,
  strongNearBias: boolean,
): BranchItem {
  const distanceKm = origin ? haversineKm(origin.lat, origin.lon, place.lat, place.lon) : undefined;
  const distText = distanceNote(distanceKm, origin);
  return {
    id: place.id,
    level: "place",
    label: place.name,
    subtitle: [place.city, place.region, place.country].filter(Boolean).join(", "),
    lat: place.lat,
    lon: place.lon,
    score: place.score,
    distanceKm,
    blendedRank: blendedScore(place.score, distanceKm, strongNearBias),
    selection: {
      level: "place",
      country: place.country,
      region: place.region,
      city: place.city,
      placeId: place.id,
    },
    place,
    whyLine: distText ? `${place.whyLine.replace(/\.$/, "")} · ${distText}.` : place.whyLine,
    genres: place.genres,
  };
}

function groupToBranchItem(
  level: "country" | "region" | "city",
  label: string,
  places: PlaceRecord[],
  selection: TreeSelection,
  origin: Origin | null,
  subtitleFallback: string,
): BranchItem {
  const center = averageCoords(places);
  const top = [...places].sort((a, b) => b.score - a.score)[0];
  const minDist = origin
    ? Math.min(...places.map((p) => haversineKm(origin.lat, origin.lon, p.lat, p.lon)))
    : undefined;
  const genres = Array.from(new Set(places.flatMap((p) => p.genres))).slice(0, 4);
  const genreLine = genres.length ? genres.join(", ") : subtitleFallback;
  const distPart = minDist !== undefined && origin ? ` · ${formatDistance(minDist)} away` : "";
  return {
    id: `${level}:${selection.country ?? ""}:${selection.region ?? ""}:${label}`,
    level,
    label,
    subtitle: `${places.length} ${places.length === 1 ? "place" : "places"}`,
    lat: center.lat,
    lon: center.lon,
    score: top ? top.score : 0,
    distanceKm: minDist,
    blendedRank: blendedScore(top ? top.score : 0, minDist, false),
    count: places.length,
    selection,
    whyLine: `Best: ${top?.name ?? label} (${genreLine})${distPart}.`,
    genres,
  };
}

function pickLeads(items: BranchItem[], hasOrigin: boolean): { best: BranchItem | null; nearest: BranchItem | null } {
  if (items.length === 0) return { best: null, nearest: null };
  const best = [...items].sort((a, b) => b.score - a.score)[0] ?? null;
  const nearest = hasOrigin
    ? [...items]
        .filter((item) => item.distanceKm !== undefined)
        .sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity))[0] ?? null
    : null;
  return { best, nearest };
}

export function buildPath(selection: TreeSelection, source: PlaceSource): Array<{ label: string; selection: TreeSelection }> {
  const path: Array<{ label: string; selection: TreeSelection }> = [
    { label: "Earth", selection: { level: "earth" } },
  ];
  if (selection.country) {
    path.push({
      label: selection.country,
      selection: { level: "country", country: selection.country },
    });
  }
  if (selection.country && selection.region && source.hasRegions(selection.country)) {
    path.push({
      label: selection.region,
      selection: { level: "region", country: selection.country, region: selection.region },
    });
  }
  if (selection.country && selection.city) {
    path.push({
      label: selection.city,
      selection: {
        level: "city",
        country: selection.country,
        region: source.hasRegions(selection.country) ? selection.region : undefined,
        city: selection.city,
      },
    });
  }
  if (selection.placeId) {
    const place = source.getPlaceById(selection.placeId);
    if (place) {
      path.push({
        label: place.name,
        selection: {
          level: "place",
          country: place.country,
          region: source.hasRegions(place.country) ? place.region : undefined,
          city: place.city,
          placeId: place.id,
        },
      });
    }
  }
  return path;
}

export function buildDrillBranch(
  selection: TreeSelection,
  source: PlaceSource,
  origin: Origin | null,
): BranchResult {
  const all = source.getAllPlaces();
  const path = buildPath(selection, source);

  if (selection.level === "earth" || !selection.country) {
    const items = source
      .getCountries()
      .map((country) =>
        groupToBranchItem(
          "country",
          country,
          all.filter((p) => p.country === country),
          { level: "country", country },
          origin,
          "country",
        ),
      )
      .sort((a, b) => (origin ? (b.blendedRank ?? 0) - (a.blendedRank ?? 0) : b.score - a.score))
      .slice(0, 8);
    const { best, nearest } = pickLeads(items, Boolean(origin));
    return {
      mode: "drill",
      title: "Earth",
      subtitle: "Pick a country to climb down, or search a wish above.",
      path,
      items,
      best,
      nearest,
      isCountryGenreTop5: false,
    };
  }

  if (selection.level === "country") {
    const hasRegions = source.hasRegions(selection.country);
    if (hasRegions) {
      const items = source
        .getRegions(selection.country)
        .map((region) =>
          groupToBranchItem(
            "region",
            region,
            all.filter((p) => p.country === selection.country && p.region === region),
            { level: "region", country: selection.country, region },
            origin,
            selection.country as string,
          ),
        )
        .sort((a, b) => (origin ? (b.blendedRank ?? 0) - (a.blendedRank ?? 0) : b.score - a.score))
        .slice(0, 8);
      const { best, nearest } = pickLeads(items, Boolean(origin));
      return {
        mode: "drill",
        title: selection.country,
        subtitle: `States and regions in ${selection.country}.`,
        path,
        items,
        best,
        nearest,
        isCountryGenreTop5: false,
      };
    }

    // Country with no state/region level (e.g. Iceland): skip straight to cities.
    const items = source
      .getCities(selection.country)
      .map((city) =>
        groupToBranchItem(
          "city",
          city,
          all.filter((p) => p.country === selection.country && p.city === city),
          { level: "city", country: selection.country, city },
          origin,
          selection.country as string,
        ),
      )
      .sort((a, b) => (origin ? (b.blendedRank ?? 0) - (a.blendedRank ?? 0) : b.score - a.score))
      .slice(0, 8);
    const { best, nearest } = pickLeads(items, Boolean(origin));
    return {
      mode: "drill",
      title: selection.country,
      subtitle: `Towns and bases in ${selection.country} (no state level needed).`,
      path,
      items,
      best,
      nearest,
      isCountryGenreTop5: false,
    };
  }

  if (selection.level === "region" && selection.region) {
    const items = source
      .getCities(selection.country, selection.region)
      .map((city) =>
        groupToBranchItem(
          "city",
          city,
          all.filter(
            (p) =>
              p.country === selection.country &&
              p.region === selection.region &&
              p.city === city,
          ),
          {
            level: "city",
            country: selection.country,
            region: selection.region,
            city,
          },
          origin,
          selection.region as string,
        ),
      )
      .sort((a, b) => (origin ? (b.blendedRank ?? 0) - (a.blendedRank ?? 0) : b.score - a.score))
      .slice(0, 8);
    const { best, nearest } = pickLeads(items, Boolean(origin));
    return {
      mode: "drill",
      title: selection.region,
      subtitle: `Towns and bases in ${selection.region}, ${selection.country}.`,
      path,
      items,
      best,
      nearest,
      isCountryGenreTop5: false,
    };
  }

  if (selection.level === "city" && selection.city) {
    const places = source.getPlacesByCity(selection.country, selection.city, selection.region);
    const items = places
      .map((p) => placeToBranchItem(p, origin, false))
      .sort((a, b) => (origin ? (b.blendedRank ?? 0) - (a.blendedRank ?? 0) : b.score - a.score))
      .slice(0, 8);
    const { best, nearest } = pickLeads(items, Boolean(origin));
    return {
      mode: "drill",
      title: selection.city,
      subtitle: `Places to visit around ${selection.city}.`,
      path,
      items,
      best,
      nearest,
      isCountryGenreTop5: false,
    };
  }

  const place = selection.placeId ? source.getPlaceById(selection.placeId) : undefined;
  if (place) {
    const siblingPlaces = source.getPlacesByCity(place.country, place.city, place.region);
    const items = siblingPlaces
      .map((p) => placeToBranchItem(p, origin, false))
      .slice(0, 8);
    const { best, nearest } = pickLeads(items, Boolean(origin));
    return {
      mode: "drill",
      title: place.name,
      subtitle: [place.city, place.region, place.country].filter(Boolean).join(", "),
      path,
      items,
      best,
      nearest,
      isCountryGenreTop5: false,
    };
  }

  return buildDrillBranch({ level: "earth" }, source, origin);
}

export function runSearch(
  rawQuery: string,
  source: PlaceSource,
  origin: Origin | null,
): BranchResult {
  const parsed = parseTravelQuery(rawQuery, source);
  const all = source.getAllPlaces();

  let candidates = all.filter((place) => {
    if (parsed.countryMatch && place.country !== parsed.countryMatch) return false;
    if (parsed.regionMatch && place.region !== parsed.regionMatch) return false;
    if (parsed.cityMatch && place.city !== parsed.cityMatch) return false;
    return true;
  });

  if (parsed.genres.length > 0) {
    const scored = candidates
      .map((place) => {
        const matches = parsed.genres.filter((g) => place.genres.includes(g)).length;
        return { place, matches };
      })
      .filter((entry) => entry.matches > 0);
    // Prefer places matching all requested genres when any exist; otherwise any match.
    const fullMatches = scored.filter((e) => e.matches === parsed.genres.length);
    candidates = (fullMatches.length > 0 ? fullMatches : scored).map((e) => e.place);
  }

  if (parsed.terms.length > 0) {
    const textMatches = candidates.filter((place) => {
      const haystack = normalize(
        [place.name, place.city, place.region ?? "", place.country, place.summary, place.whyLine].join(" "),
      );
      return parsed.terms.every((t) => haystack.includes(t));
    });
    if (textMatches.length > 0 || parsed.genres.length === 0) {
      candidates = textMatches;
    }
  }

  const isCountryGenreTop5 =
    Boolean(parsed.countryMatch) &&
    !parsed.regionMatch &&
    !parsed.cityMatch &&
    parsed.genres.length > 0;

  const limit = isCountryGenreTop5 ? 20 : 8;
  const strongNearBias = parsed.nearMe;

  const rawItems = candidates.map((p) => placeToBranchItem(p, origin, strongNearBias));
  const sortedByScore = [...rawItems].sort((a, b) => b.score - a.score);
  const top5Ids = new Set(isCountryGenreTop5 ? sortedByScore.slice(0, 5).map((i) => i.id) : []);

  const ordered = rawItems
    .sort((a, b) => {
      if (origin) {
        return (b.blendedRank ?? 0) - (a.blendedRank ?? 0);
      }
      return b.score - a.score;
    })
    .slice(0, limit)
    .map((item) => ({
      ...item,
      isTop5: top5Ids.has(item.id),
    }));

  const { best, nearest } = pickLeads(ordered, Boolean(origin));

  const path: Array<{ label: string; selection: TreeSelection }> = [
    { label: "Earth", selection: { level: "earth" } },
  ];
  if (parsed.countryMatch) {
    path.push({
      label: parsed.countryMatch,
      selection: { level: "country", country: parsed.countryMatch },
    });
  }
  if (parsed.countryMatch && parsed.regionMatch && source.hasRegions(parsed.countryMatch)) {
    path.push({
      label: parsed.regionMatch,
      selection: { level: "region", country: parsed.countryMatch, region: parsed.regionMatch },
    });
  }
  if (parsed.countryMatch && parsed.cityMatch) {
    path.push({
      label: parsed.cityMatch,
      selection: {
        level: "city",
        country: parsed.countryMatch,
        region: source.hasRegions(parsed.countryMatch) ? parsed.regionMatch : undefined,
        city: parsed.cityMatch,
      },
    });
  }

  const parts: string[] = [];
  if (parsed.genres.length > 0) {
    parts.push(parsed.genres.map((g) => g[0].toUpperCase() + g.slice(1)).join(" + "));
  }
  if (parsed.cityMatch) parts.push(`in ${parsed.cityMatch}`);
  else if (parsed.regionMatch) parts.push(`in ${parsed.regionMatch}`);
  else if (parsed.countryMatch) parts.push(`in ${parsed.countryMatch}`);
  if (parsed.nearMe && origin) parts.push(`near ${origin.label}`);
  else if (parsed.nearMe) parts.push("near you");

  const title = parts.length > 0 ? parts.join(" · ") : `Results for “${rawQuery.trim()}”`;
  const subtitle = isCountryGenreTop5
    ? `${ordered.length} matching places in ${parsed.countryMatch}. Top 5 marked by Ephiphos score.`
    : ordered.length === 0
      ? "No places matched in the local catalog. Try a genre like snow, view, romantic, coast, or a country name."
      : parsed.nearMe && !origin
        ? "Set your location or city so nearest places can be ranked by distance."
        : `Showing ${ordered.length} matching ${ordered.length === 1 ? "place" : "places"}.`;

  return {
    mode: "search",
    title,
    subtitle,
    path,
    items: ordered,
    best,
    nearest,
    isCountryGenreTop5,
    parsedQuery: parsed,
  };
}
