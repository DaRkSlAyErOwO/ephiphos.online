import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { OriginDialog } from "@/components/origin-dialog";
import { TreeGraph } from "@/components/tree-graph";
import { TripPlan } from "@/components/trip-plan";
import { WorldMap } from "@/components/world-map";
import { formatDistance, haversineKm, sampleRouteAtFraction } from "@/lib/travel/geo";
import { defaultPlaceSource } from "@/lib/travel/place-source";
import { ALL_GENRES, buildDrillBranch, buildPath, runSearch } from "@/lib/travel/search";
import {
  fetchCorridorAmenities,
  fetchRoute,
  fetchWeather,
  type AmenitiesResponse,
  type RouteResponse,
  type WeatherResponse,
} from "@/lib/travel/services";
import type {
  Origin,
  PlaceRecord,
  TravelMode,
  TreeSelection,
} from "@/lib/travel/types";

const EXAMPLE_WISHES = [
  "where it snows in India",
  "snow and a beautiful view",
  "romantic",
  "snow near me",
];

type SheetHeight = "peek" | "mid" | "full";

export function EphiphosApp() {
  const source = defaultPlaceSource;

  const [selection, setSelection] = useState<TreeSelection>({ level: "earth" });
  const [queryInput, setQueryInput] = useState("");
  const [activeQuery, setActiveQuery] = useState<string | null>(null);
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [originDialogOpen, setOriginDialogOpen] = useState(false);
  const [originDialogSubtitle, setOriginDialogSubtitle] = useState<string | undefined>(undefined);
  const [pendingTripAfterOrigin, setPendingTripAfterOrigin] = useState(false);
  const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);

  // Trip state
  const [planningMode, setPlanningMode] = useState<TravelMode>("car");
  const [inTripPlan, setInTripPlan] = useState(false);
  const [routeState, setRouteState] = useState<RouteResponse | null>(null);
  const [weatherState, setWeatherState] = useState<WeatherResponse | null>(null);
  const [amenitiesState, setAmenitiesState] = useState<AmenitiesResponse | null>(null);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [loadingAmenities, setLoadingAmenities] = useState(false);

  // Mobile bottom sheet height
  const [sheet, setSheet] = useState<SheetHeight>("mid");

  const branch = useMemo(() => {
    if (activeQuery && activeQuery.trim()) {
      return runSearch(activeQuery, source, origin);
    }
    return buildDrillBranch(selection, source, origin);
  }, [activeQuery, selection, source, origin]);

  const selectedPlace: PlaceRecord | null = useMemo(() => {
    if (selection.level !== "place" || !selection.placeId) return null;
    return source.getPlaceById(selection.placeId) ?? null;
  }, [selection, source]);

  const breadcrumbPath = useMemo(() => {
    if (selectedPlace) return buildPath(selection, source);
    return branch.path;
  }, [selectedPlace, selection, source, branch.path]);

  const selectNode = useCallback((next: TreeSelection) => {
    setSelection(next);
    setInTripPlan(false);
    setRouteState(null);
    setWeatherState(null);
    setAmenitiesState(null);
    // Keep search results visible when clicking a place directly from search;
    // clear search when climbing back up a branch node.
    if (next.level !== "place") {
      setActiveQuery(null);
      setQueryInput("");
    }
    setSheet("mid");
  }, []);

  function submitWish(text: string) {
    const cleaned = text.trim();
    if (!cleaned) {
      setActiveQuery(null);
      setSelection({ level: "earth" });
      return;
    }
    setQueryInput(cleaned);
    setActiveQuery(cleaned);
    setInTripPlan(false);
    setRouteState(null);
    setWeatherState(null);
    setAmenitiesState(null);
    setSelection({ level: "earth" });
    setSheet("mid");
    if (/\b(near me|nearby|closest|nearest)\b/i.test(cleaned) && !origin) {
      setOriginDialogSubtitle(
        "Set your location or starting city so Near Me can rank matching places by distance.",
      );
      setOriginDialogOpen(true);
    }
  }

  function clearSearch() {
    setQueryInput("");
    setActiveQuery(null);
    setSelection({ level: "earth" });
    setInTripPlan(false);
    setRouteState(null);
    setWeatherState(null);
    setAmenitiesState(null);
  }

  function openPlanTrip() {
    if (!selectedPlace) return;
    if (!origin) {
      setPendingTripAfterOrigin(true);
      setOriginDialogSubtitle(
        `Choose where you are starting from to plan a trip to ${selectedPlace.name}.`,
      );
      setOriginDialogOpen(true);
      return;
    }
    setInTripPlan(true);
    setSheet("full");
  }

  // Trigger trip planning immediately after user sets origin if they clicked "Plan the trip" first.
  useEffect(() => {
    if (pendingTripAfterOrigin && origin && selectedPlace) {
      setPendingTripAfterOrigin(false);
      setInTripPlan(true);
      setSheet("full");
    }
  }, [pendingTripAfterOrigin, origin, selectedPlace]);

  // Fetch route, weather, and corridor fuel/food when trip plan is active.
  useEffect(() => {
    if (!inTripPlan || !selectedPlace || !origin) return;
    let cancelled = false;

    setLoadingRoute(true);
    setLoadingWeather(true);
    setLoadingAmenities(true);
    setRouteState(null);
    setWeatherState(null);
    setAmenitiesState(null);

    (async () => {
      const rRes = await fetchRoute(origin, selectedPlace, planningMode);
      if (cancelled) return;
      setRouteState(rRes);
      setLoadingRoute(false);

      const midpoint =
        rRes.ok && rRes.route && rRes.route.coords.length >= 2
          ? (() => {
              const s = sampleRouteAtFraction(rRes.route.coords, 0.5);
              return { lat: s.lat, lon: s.lon, label: "Halfway along route" };
            })()
          : undefined;

      // Run weather and corridor amenities in parallel
      const wPromise = fetchWeather(selectedPlace, midpoint).then((wRes) => {
        if (cancelled) return;
        setWeatherState(wRes);
        setLoadingWeather(false);
      });

      const aPromise =
        rRes.ok && rRes.route
          ? fetchCorridorAmenities(rRes.route.coords, rRes.route.distanceKm).then((aRes) => {
              if (cancelled) return;
              setAmenitiesState(aRes);
              setLoadingAmenities(false);
            })
          : Promise.resolve().then(() => {
              if (cancelled) return;
              setAmenitiesState({
                ok: false,
                fuel: [],
                food: [],
                source: "Overpass (OpenStreetMap)",
                error: "Skipped because no road route was found.",
              });
              setLoadingAmenities(false);
            });

      await Promise.all([wPromise, aPromise]);
    })();

    return () => {
      cancelled = true;
    };
  }, [inTripPlan, selectedPlace, origin, planningMode]);

  // Escape clears trip plan or dialog cleanly
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (originDialogOpen) setOriginDialogOpen(false);
        else if (inTripPlan) setInTripPlan(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [originDialogOpen, inTripPlan]);

  const activeRouteCoords =
    inTripPlan && routeState?.ok && routeState.route ? routeState.route.coords : null;
  const activeFuelStops = inTripPlan && amenitiesState?.ok ? amenitiesState.fuel : [];
  const activeFoodStops = inTripPlan && amenitiesState?.ok ? amenitiesState.food : [];

  const showLeads = !inTripPlan && !(selectedPlace && !activeQuery) && (branch.best || branch.nearest);

  return (
    <main className="app-shell">
      {/* Compact top navigation bar */}
      <header className="z-30 flex shrink-0 flex-wrap items-center gap-2 border-b border-line bg-surface px-3 py-2 sm:flex-nowrap sm:gap-3 sm:px-4">
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={clearSearch}
            className="tap-target flex items-center gap-2 rounded-lg px-1.5 text-left hover:bg-subtle"
          >
            <Compass className="h-5 w-5 text-accent" aria-hidden="true" />
            <div className="leading-none">
              <div className="text-base font-semibold tracking-tight text-ink">Ephiphos</div>
              <div className="text-[10px] font-medium text-muted">world tree guide</div>
            </div>
          </button>
        </div>

        {/* Single search box */}
        <form
          className="order-3 flex w-full items-center gap-1.5 sm:order-2 sm:max-w-lg sm:flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            submitWish(queryInput);
          }}
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="where it snows, romantic, near me…"
              aria-label="Search wishes or places"
              className="min-h-11 w-full rounded-xl border border-line bg-paper pl-9 pr-9 text-sm text-ink placeholder:text-muted"
            />
            {(queryInput || activeQuery) && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label="Clear search"
                className="absolute top-1/2 right-1.5 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="tap-target shrink-0 rounded-xl bg-accent px-3.5 text-sm font-semibold text-on-accent hover:bg-accent-hover"
          >
            Go
          </button>
        </form>

        {/* Near-me origin control (button, never auto-prompts on load) */}
        <button
          type="button"
          onClick={() => {
            setOriginDialogSubtitle(undefined);
            setPendingTripAfterOrigin(false);
            setOriginDialogOpen(true);
          }}
          className={`tap-target order-2 ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors sm:order-3 sm:ml-0 ${
            origin
              ? "border-accent/40 bg-accent-soft text-accent"
              : "border-line bg-surface text-ink hover:bg-subtle"
          }`}
        >
          <LocateFixed className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="max-w-32 truncate">{origin ? origin.label : "Set location"}</span>
        </button>
      </header>

      {/* Main split workspace: Map + Side Pane (desktop) / Bottom Sheet (mobile) */}
      <div className="relative flex min-h-0 flex-1 flex-col md:flex-row">
        {/* Left/Right Map */}
        <section className="relative h-full w-full flex-1 md:order-2">
          <WorldMap
            branch={branch}
            activeSelection={selection}
            selectedPlace={selectedPlace}
            origin={origin}
            routeCoords={activeRouteCoords}
            fuelStops={activeFuelStops}
            foodStops={activeFoodStops}
            hoveredItemId={hoveredItemId}
            onSelectNode={selectNode}
          />
        </section>

        {/* Side panel (desktop) / bottom sheet (mobile) */}
        <aside
          className={`z-20 flex w-full shrink-0 flex-col border-t border-line bg-paper transition-[height] duration-200 md:order-1 md:h-full md:w-[420px] md:border-t-0 md:border-r lg:w-[460px] ${
            sheet === "peek"
              ? "h-[88px]"
              : sheet === "full"
                ? "h-[78dvh]"
                : "h-[52dvh]"
          }`}
        >
          {/* Mobile sheet drag/toggle bar */}
          <div className="flex shrink-0 items-center justify-between border-b border-line bg-surface px-3 py-1 md:hidden">
            <span className="truncate text-xs font-medium text-ink-2">
              {inTripPlan && selectedPlace
                ? `Plan: ${selectedPlace.name}`
                : selectedPlace
                  ? selectedPlace.name
                  : branch.title}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSheet(sheet === "peek" ? "mid" : sheet === "mid" ? "full" : "mid")}
                aria-label={sheet === "full" ? "Shrink panel" : "Expand panel"}
                className="tap-target inline-flex items-center justify-center rounded-lg text-ink-2 hover:bg-subtle"
              >
                {sheet === "full" ? (
                  <ChevronDown className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <ChevronUp className="h-5 w-5" aria-hidden="true" />
                )}
              </button>
              {sheet !== "peek" && (
                <button
                  type="button"
                  onClick={() => setSheet("peek")}
                  aria-label="Minimize panel to show map"
                  className="tap-target inline-flex items-center justify-center rounded-lg text-muted hover:bg-subtle"
                >
                  <ChevronDown className="h-5 w-5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="panel-scroll min-h-0 flex-1 overflow-y-auto px-3.5 py-3.5 sm:px-4">
            {/* Persistent breadcrumb path */}
            <nav aria-label="Location path" className="no-scrollbar mb-3 flex items-center gap-1 overflow-x-auto text-xs">
              {breadcrumbPath.map((crumb, idx) => {
                const isLast = idx === breadcrumbPath.length - 1;
                return (
                  <span key={`${crumb.label}-${idx}`} className="flex shrink-0 items-center gap-1">
                    {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-muted" aria-hidden="true" />}
                    <button
                      type="button"
                      onClick={() => selectNode(crumb.selection)}
                      className={`min-h-11 rounded-md px-2 py-1 transition-colors ${
                        isLast ? "font-semibold text-ink" : "text-accent hover:bg-accent-soft"
                      }`}
                    >
                      {crumb.label}
                    </button>
                  </span>
                );
              })}
            </nav>

            {/* Trip plan view */}
            {inTripPlan && selectedPlace && origin ? (
              <TripPlan
                place={selectedPlace}
                origin={origin}
                mode={planningMode}
                onModeChange={setPlanningMode}
                onBack={() => setInTripPlan(false)}
                onChangeOrigin={() => {
                  setOriginDialogSubtitle(`Update starting location for your trip to ${selectedPlace.name}.`);
                  setOriginDialogOpen(true);
                }}
                routeState={routeState}
                weatherState={weatherState}
                amenitiesState={amenitiesState}
                loadingRoute={loadingRoute}
                loadingWeather={loadingWeather}
                loadingAmenities={loadingAmenities}
              />
            ) : (
              <div className="flex flex-col gap-3.5 pb-6">
                {/* Quick genre chips */}
                <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
                  {ALL_GENRES.map((genre) => {
                    const active = branch.parsedQuery?.genres.includes(genre.id) ?? false;
                    return (
                      <button
                        key={genre.id}
                        type="button"
                        onClick={() => submitWish(genre.sample)}
                        className={`min-h-11 shrink-0 rounded-full border px-3.5 text-xs font-medium transition-colors ${
                          active
                            ? "border-accent bg-accent text-on-accent font-semibold"
                            : "border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink"
                        }`}
                      >
                        {genre.label}
                      </button>
                    );
                  })}
                </div>

                {/* Example wishes on Earth root */}
                {selection.level === "earth" && !activeQuery && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-muted">Try:</span>
                    {EXAMPLE_WISHES.map((wish) => (
                      <button
                        key={wish}
                        type="button"
                        onClick={() => submitWish(wish)}
                        className="rounded-md border border-line bg-surface px-2 py-1 text-xs text-accent hover:border-accent hover:bg-accent-soft"
                      >
                        “{wish}”
                      </button>
                    ))}
                  </div>
                )}

                {/* Branch title & subtitle */}
                <div>
                  <h1 className="text-lg font-semibold tracking-tight text-ink">{branch.title}</h1>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-2">{branch.subtitle}</p>
                </div>

                {/* Selected Place detail card */}
                {selectedPlace && (
                  <article className="rounded-xl border border-accent/35 bg-surface p-4 shadow-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-medium uppercase tracking-wide text-accent">
                            Place
                          </span>
                          {selectedPlace.elevationM !== undefined && (
                            <span className="text-[11px] text-muted">
                              · {selectedPlace.elevationM.toLocaleString()} m
                            </span>
                          )}
                        </div>
                        <h2 className="mt-0.5 text-xl font-semibold tracking-tight text-ink">
                          {selectedPlace.name}
                        </h2>
                        <p className="text-xs text-muted">
                          {[selectedPlace.city, selectedPlace.region, selectedPlace.country]
                            .filter(Boolean)
                            .join(", ")}
                        </p>
                      </div>
                      <div className="shrink-0 rounded-lg border border-line bg-paper px-2.5 py-1.5 text-right tabular-nums">
                        <div className="text-lg leading-none font-semibold text-ink">
                          {selectedPlace.score}
                          <span className="text-xs font-normal text-muted">/100</span>
                        </div>
                        <div className="mt-0.5 text-[10px] font-medium text-muted">
                          Ephiphos score
                        </div>
                      </div>
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-ink">{selectedPlace.summary}</p>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {selectedPlace.genres.map((g) => (
                        <span
                          key={g}
                          className="rounded-md bg-subtle px-2 py-0.5 text-[11px] font-medium capitalize text-ink-2"
                        >
                          {g}
                        </span>
                      ))}
                    </div>

                    <dl className="mt-3.5 space-y-2 border-t border-line pt-3 text-xs">
                      <div className="flex items-start gap-2">
                        <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                        <div>
                          <span className="font-medium text-ink">Best season:</span>{" "}
                          <span className="text-ink-2">{selectedPlace.bestSeason}</span>
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                        <div>
                          <span className="font-medium text-ink">Time & length:</span>{" "}
                          <span className="text-ink-2">
                            {selectedPlace.bestTimeOfDay} · {selectedPlace.visitLength}
                          </span>
                        </div>
                      </div>
                      {origin && (
                        <div className="flex items-start gap-2">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                          <div className="text-ink-2">
                            {formatDistance(
                              haversineKm(
                                origin.lat,
                                origin.lon,
                                selectedPlace.lat,
                                selectedPlace.lon,
                              ),
                            )}{" "}
                            straight-line from {origin.label}
                          </div>
                        </div>
                      )}
                      {selectedPlace.roadNote && (
                        <p className="rounded-lg border border-caution-line bg-caution-soft px-2.5 py-2 text-xs text-caution">
                          {selectedPlace.roadNote}
                        </p>
                      )}
                    </dl>

                    <button
                      type="button"
                      onClick={openPlanTrip}
                      className="tap-target mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent transition-colors hover:bg-accent-hover"
                    >
                      <Navigation className="h-4 w-4" aria-hidden="true" />
                      Plan the trip
                    </button>
                  </article>
                )}

                {/* Explicit Best & Nearest lead cards */}
                {showLeads && (
                  <div className={`grid gap-2 ${branch.nearest ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}>
                    {branch.best && (
                      <button
                        type="button"
                        onClick={() => selectNode(branch.best!.selection)}
                        className="tap-target flex flex-col items-start rounded-xl border border-line bg-surface p-3 text-left hover:border-accent hover:bg-accent-soft/40"
                      >
                        <span className="rounded bg-ink px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-on-accent">
                          Best
                        </span>
                        <span className="mt-1.5 text-sm font-semibold text-ink">
                          {branch.best.label}
                        </span>
                        <span className="mt-0.5 text-xs text-ink-2 line-clamp-2">
                          {branch.best.whyLine}
                        </span>
                        <span className="mt-1.5 text-[11px] font-medium tabular-nums text-muted">
                          Ephiphos score {branch.best.score}
                          {branch.best.distanceKm !== undefined
                            ? ` · ${formatDistance(branch.best.distanceKm)}`
                            : ""}
                        </span>
                      </button>
                    )}

                    {branch.nearest && (
                      <button
                        type="button"
                        onClick={() => selectNode(branch.nearest!.selection)}
                        className="tap-target flex flex-col items-start rounded-xl border border-accent/40 bg-accent-soft/50 p-3 text-left hover:border-accent hover:bg-accent-soft"
                      >
                        <span className="rounded border border-accent bg-paper px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
                          Nearest
                        </span>
                        <span className="mt-1.5 text-sm font-semibold text-ink">
                          {branch.nearest.label}
                        </span>
                        <span className="mt-0.5 text-xs text-ink-2 line-clamp-2">
                          {branch.nearest.whyLine}
                        </span>
                        <span className="mt-1.5 text-[11px] font-medium tabular-nums text-accent">
                          {branch.nearest.distanceKm !== undefined
                            ? `${formatDistance(branch.nearest.distanceKm)} from ${origin?.label}`
                            : ""}
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {/* Real node-and-link tree view */}
                <TreeGraph
                  branch={branch}
                  activeSelection={selection}
                  onSelectNode={selectNode}
                  onHoverItem={setHoveredItemId}
                />

                {/* Source transparency footer */}
                <p className="text-[11px] leading-relaxed text-muted">
                  Scores are editorial <strong className="font-medium text-ink-2">Ephiphos scores</strong>{" "}
                  (0–100), curated locally. Maps &amp; stops via OpenStreetMap, routes via OSRM,
                  weather via Open-Meteo.
                </p>
              </div>
            )}
          </div>
        </aside>
      </div>

      {originDialogOpen && (
        <OriginDialog
          source={source}
          currentOrigin={origin}
          subtitle={originDialogSubtitle}
          onSetOrigin={(next) => setOrigin(next)}
          onClearOrigin={() => setOrigin(null)}
          onClose={() => {
            setOriginDialogOpen(false);
            setPendingTripAfterOrigin(false);
          }}
        />
      )}
    </main>
  );
}
