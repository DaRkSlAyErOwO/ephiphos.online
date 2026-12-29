import {
  AlertTriangle,
  ArrowLeft,
  Backpack,
  Bike,
  Car,
  Clock,
  CloudRain,
  CloudSnow,
  Fuel,
  Loader2,
  MapPin,
  Navigation,
  Sun,
  Utensils,
} from "lucide-react";
import { formatDistance, formatDuration } from "@/lib/travel/geo";
import type { AmenitiesResponse, RouteResponse, WeatherResponse } from "@/lib/travel/services";
import {
  buildOrderOfDay,
  buildPackingList,
  buildWeatherAdvisory,
} from "@/lib/travel/trip";
import type { Origin, PlaceRecord, TravelMode } from "@/lib/travel/types";

interface TripPlanProps {
  place: PlaceRecord;
  origin: Origin;
  mode: TravelMode;
  onModeChange: (mode: TravelMode) => void;
  onBack: () => void;
  onChangeOrigin: () => void;
  routeState: RouteResponse | null;
  weatherState: WeatherResponse | null;
  amenitiesState: AmenitiesResponse | null;
  loadingRoute: boolean;
  loadingWeather: boolean;
  loadingAmenities: boolean;
}

export function TripPlan({
  place,
  origin,
  mode,
  onModeChange,
  onBack,
  onChangeOrigin,
  routeState,
  weatherState,
  amenitiesState,
  loadingRoute,
  loadingWeather,
  loadingAmenities,
}: TripPlanProps) {
  const advisory = buildWeatherAdvisory(place, weatherState, mode);
  const packing = buildPackingList(place, mode, weatherState, advisory);
  const fuelStops = amenitiesState?.ok ? amenitiesState.fuel : [];
  const foodStops = amenitiesState?.ok ? amenitiesState.food : [];
  const timeline = buildOrderOfDay(
    place,
    origin.label,
    routeState?.ok && routeState.route ? routeState.route.durationSec : null,
    advisory,
    fuelStops,
    foodStops,
  );

  return (
    <div className="flex flex-col gap-4 pb-8">
      {/* Header + back + vehicle mode toggle */}
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={onBack}
          className="tap-target inline-flex w-fit items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-accent hover:bg-accent-soft"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to {place.name}
        </button>

        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Trip plan</p>
          <h2 className="mt-0.5 text-xl font-semibold tracking-tight text-ink">
            {origin.label} to {place.name}
          </h2>
          <button
            type="button"
            onClick={onChangeOrigin}
            className="mt-1 text-xs font-medium text-accent underline underline-offset-2 hover:text-accent-hover"
          >
            Change starting location
          </button>
        </div>

        <div
          className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-subtle p-1"
          role="group"
          aria-label="Choose vehicle"
        >
          <button
            type="button"
            aria-pressed={mode === "car"}
            onClick={() => onModeChange("car")}
            className={`tap-target flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              mode === "car" ? "bg-accent text-on-accent font-semibold" : "text-ink-2 hover:text-ink"
            }`}
          >
            <Car className="h-4 w-4" aria-hidden="true" />
            Car
          </button>
          <button
            type="button"
            aria-pressed={mode === "motorbike"}
            onClick={() => onModeChange("motorbike")}
            className={`tap-target flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              mode === "motorbike" ? "bg-accent text-on-accent font-semibold" : "text-ink-2 hover:text-ink"
            }`}
          >
            <Bike className="h-4 w-4" aria-hidden="true" />
            Motorbike
          </button>
        </div>
      </div>

      {/* Weather/rain/snow alert banner surfaced in first screen */}
      <div
        className={`rounded-xl border p-3.5 ${
          advisory.severity === "caution"
            ? "border-caution-line bg-caution-soft text-caution"
            : advisory.hasRainOrSnow
              ? "border-accent/25 bg-accent-soft text-ink"
              : "border-line bg-surface text-ink"
        }`}
      >
        <div className="flex items-start gap-2.5">
          {advisory.headline.toLowerCase().includes("snow") ? (
            <CloudSnow className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          ) : advisory.hasRainOrSnow ? (
            <CloudRain className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          ) : (
            <Sun className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
          )}
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold">{advisory.headline}</p>
            <p className="mt-1 text-xs leading-relaxed opacity-90">{advisory.detail}</p>
          </div>
        </div>
      </div>

      {/* 1. The journey */}
      <section className="rounded-xl border border-line bg-surface p-4" aria-labelledby="sec-journey">
        <div className="flex items-center gap-2">
          <Navigation className="h-4 w-4 text-accent" aria-hidden="true" />
          <h3 id="sec-journey" className="text-sm font-semibold text-ink">
            1. The journey
          </h3>
        </div>
        {loadingRoute ? (
          <div className="mt-3 flex items-center gap-2 text-sm text-muted">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Fetching road route from OSRM…
          </div>
        ) : routeState?.ok && routeState.route ? (
          <div className="mt-3 space-y-2.5">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-subtle px-3 py-2">
                <div className="text-[11px] uppercase tracking-wide text-muted">Distance</div>
                <div className="text-lg font-semibold tabular-nums text-ink">
                  {formatDistance(routeState.route.distanceKm)}
                </div>
              </div>
              <div className="rounded-lg bg-subtle px-3 py-2">
                <div className="text-[11px] uppercase tracking-wide text-muted">Drive time</div>
                <div className="text-lg font-semibold tabular-nums text-ink">
                  {formatDuration(routeState.route.durationSec)}
                </div>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-ink-2">
              {routeState.route.profileNote}
            </p>
            {mode === "motorbike" && (place.motorbikeNote || place.highPass) && (
              <div className="flex items-start gap-2 rounded-lg border border-caution-line bg-caution-soft p-2.5 text-xs text-caution">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {place.motorbikeNote ??
                    "High-pass approach: watch for wind chill, thin air, gravel, and long gaps without fuel."}
                </span>
              </div>
            )}
            <p className="text-[11px] text-muted">Source: {routeState.source}</p>
          </div>
        ) : (
          <div className="mt-3 rounded-lg border border-line bg-subtle p-3 text-xs text-ink-2">
            <p className="font-medium text-ink">Road route unavailable</p>
            <p className="mt-1">{routeState?.error ?? "Unable to compute a road route."}</p>
          </div>
        )}
      </section>

      {/* 2. Weather */}
      <section className="rounded-xl border border-line bg-surface p-4" aria-labelledby="sec-weather">
        <div className="flex items-center gap-2">
          <Sun className="h-4 w-4 text-accent" aria-hidden="true" />
          <h3 id="sec-weather" className="text-sm font-semibold text-ink">
            2. Weather
          </h3>
        </div>
        {loadingWeather ? (
          <div className="mt-3 flex items-center gap-2 text-sm text-muted">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Fetching forecast from Open-Meteo…
          </div>
        ) : weatherState?.ok && weatherState.destination ? (
          <div className="mt-3 space-y-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-lg bg-subtle p-3">
                <div className="text-[11px] uppercase tracking-wide text-muted">
                  Destination · {weatherState.destination.label}
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-xl font-semibold tabular-nums text-ink">
                    {Math.round(weatherState.destination.currentTempC)} °C
                  </span>
                  <span className="text-xs text-ink-2">{weatherState.destination.currentLabel}</span>
                </div>
                <div className="mt-1 text-xs text-muted">
                  Wind {Math.round(weatherState.destination.currentWindKph)} km/h
                </div>
              </div>
              {weatherState.midpoint && (
                <div className="rounded-lg bg-subtle p-3">
                  <div className="text-[11px] uppercase tracking-wide text-muted">
                    Along the way · Halfway
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-xl font-semibold tabular-nums text-ink">
                      {Math.round(weatherState.midpoint.currentTempC)} °C
                    </span>
                    <span className="text-xs text-ink-2">{weatherState.midpoint.currentLabel}</span>
                  </div>
                  <div className="mt-1 text-xs text-muted">
                    Wind {Math.round(weatherState.midpoint.currentWindKph)} km/h
                  </div>
                </div>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {weatherState.destination.daily.map((day) => (
                <div key={day.date} className="rounded-lg border border-line px-2 py-1.5 text-center">
                  <div className="text-[10px] font-medium text-muted">{day.date.slice(5)}</div>
                  <div className="mt-0.5 text-xs font-semibold tabular-nums text-ink">
                    {Math.round(day.tempMinC)}° / {Math.round(day.tempMaxC)}°
                  </div>
                  <div className="truncate text-[10px] text-ink-2">{day.precipProbMax}% precip</div>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-muted">Forecast source: Open-Meteo (free public API).</p>
          </div>
        ) : (
          <p className="mt-3 text-xs text-ink-2">
            Live weather unavailable. {weatherState?.error ?? ""}
          </p>
        )}
      </section>

      {/* 3. If it will rain or snow */}
      <section className="rounded-xl border border-line bg-surface p-4" aria-labelledby="sec-precip">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-accent" aria-hidden="true" />
          <h3 id="sec-precip" className="text-sm font-semibold text-ink">
            3. If it will rain or snow
          </h3>
        </div>
        <div className="mt-2.5 space-y-2 text-xs leading-relaxed text-ink-2">
          <p className="font-medium text-ink">{advisory.headline}</p>
          <p>{advisory.departureAdvice}</p>
          {advisory.roadWarning && (
            <p className="rounded-lg border border-caution-line bg-caution-soft p-2.5 text-caution">
              {advisory.roadWarning}
            </p>
          )}
        </div>
      </section>

      {/* 4. Fuel */}
      <section className="rounded-xl border border-line bg-surface p-4" aria-labelledby="sec-fuel">
        <div className="flex items-center gap-2">
          <Fuel className="h-4 w-4 text-accent" aria-hidden="true" />
          <h3 id="sec-fuel" className="text-sm font-semibold text-ink">
            4. Fuel along the route
          </h3>
        </div>
        {loadingAmenities ? (
          <div className="mt-3 flex items-center gap-2 text-sm text-muted">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Checking OpenStreetMap corridor via Overpass…
          </div>
        ) : amenitiesState?.ok && fuelStops.length > 0 ? (
          <ul className="mt-3 divide-y divide-line">
            {fuelStops.map((stop) => (
              <li key={stop.id} className="flex items-start justify-between gap-3 py-2 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-ink">{stop.name}</div>
                  <div className="text-muted">{stop.positionLabel}</div>
                </div>
                <span className="shrink-0 tabular-nums text-ink-2">
                  {stop.distanceOffRouteKm < 0.3
                    ? "On route"
                    : `${stop.distanceOffRouteKm.toFixed(1)} km off`}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-xs text-ink-2">
            {amenitiesState?.ok
              ? "No fuel stations were mapped inside this corridor on OpenStreetMap. Fill up before departing."
              : `Fuel stop lookup unavailable (${amenitiesState?.error ?? "Overpass did not respond"}). No stations were fabricated.`}
          </p>
        )}
        <p className="mt-2 text-[11px] text-muted">Source: Overpass API (OpenStreetMap)</p>
      </section>

      {/* 5. Food */}
      <section className="rounded-xl border border-line bg-surface p-4" aria-labelledby="sec-food">
        <div className="flex items-center gap-2">
          <Utensils className="h-4 w-4 text-accent" aria-hidden="true" />
          <h3 id="sec-food" className="text-sm font-semibold text-ink">
            5. Food along the route
          </h3>
        </div>
        {loadingAmenities ? (
          <div className="mt-3 flex items-center gap-2 text-sm text-muted">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Checking OpenStreetMap corridor via Overpass…
          </div>
        ) : amenitiesState?.ok && foodStops.length > 0 ? (
          <ul className="mt-3 divide-y divide-line">
            {foodStops.map((stop) => (
              <li key={stop.id} className="flex items-start justify-between gap-3 py-2 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-ink">{stop.name}</div>
                  <div className="text-muted">
                    <span className="capitalize">{stop.subkind}</span> · {stop.positionLabel}
                  </div>
                </div>
                <span className="shrink-0 tabular-nums text-ink-2">
                  {stop.distanceOffRouteKm < 0.3
                    ? "On route"
                    : `${stop.distanceOffRouteKm.toFixed(1)} km off`}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-xs text-ink-2">
            {amenitiesState?.ok
              ? "No cafes or restaurants were mapped near the middle of this corridor on OpenStreetMap. Pack snacks and water."
              : `Roadside food lookup unavailable (${amenitiesState?.error ?? "Overpass did not respond"}). No places were fabricated.`}
          </p>
        )}
        <p className="mt-2 text-[11px] text-muted">Source: Overpass API (OpenStreetMap)</p>
      </section>

      {/* 6. What to carry */}
      <section className="rounded-xl border border-line bg-surface p-4" aria-labelledby="sec-carry">
        <div className="flex items-center gap-2">
          <Backpack className="h-4 w-4 text-accent" aria-hidden="true" />
          <h3 id="sec-carry" className="text-sm font-semibold text-ink">
            6. What to carry ({mode === "car" ? "car" : "motorbike"})
          </h3>
        </div>
        <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-ink-2">
          {packing.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* 7. When to be there */}
      <section className="rounded-xl border border-line bg-surface p-4" aria-labelledby="sec-when">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-accent" aria-hidden="true" />
          <h3 id="sec-when" className="text-sm font-semibold text-ink">
            7. When to be there
          </h3>
        </div>
        <dl className="mt-3 space-y-2 text-xs">
          <div>
            <dt className="font-medium text-muted">Best season</dt>
            <dd className="mt-0.5 text-ink">{place.bestSeason}</dd>
          </div>
          <div>
            <dt className="font-medium text-muted">Best time of day</dt>
            <dd className="mt-0.5 text-ink">{place.bestTimeOfDay}</dd>
          </div>
          <div>
            <dt className="font-medium text-muted">How long to stay</dt>
            <dd className="mt-0.5 text-ink">{place.visitLength}</dd>
          </div>
        </dl>
      </section>

      {/* 8. The order of the day */}
      <section className="rounded-xl border border-line bg-surface p-4" aria-labelledby="sec-order">
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-accent" aria-hidden="true" />
          <h3 id="sec-order" className="text-sm font-semibold text-ink">
            8. The order of the day
          </h3>
        </div>
        <ol className="mt-3 space-y-3 border-l-2 border-line pl-4">
          {timeline.map((step) => (
            <li key={step.phase} className="relative text-xs">
              <span
                className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-accent bg-surface"
                aria-hidden="true"
              />
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-semibold text-ink">{step.phase}</span>
                <span className="text-[11px] font-medium text-accent">{step.timing}</span>
              </div>
              <p className="mt-0.5 leading-relaxed text-ink-2">{step.action}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
