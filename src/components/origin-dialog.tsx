import { useState } from "react";
import { Loader2, LocateFixed, MapPin, Search, X } from "lucide-react";
import { geocodeCityNominatim } from "@/lib/travel/services";
import type { Origin, PlaceSource } from "@/lib/travel/types";

interface OriginDialogProps {
  source: PlaceSource;
  currentOrigin: Origin | null;
  onSetOrigin: (origin: Origin) => void;
  onClearOrigin: () => void;
  onClose: () => void;
  subtitle?: string;
}

export function OriginDialog({
  source,
  currentOrigin,
  onSetOrigin,
  onClearOrigin,
  onClose,
  subtitle,
}: OriginDialogProps) {
  const [cityInput, setCityInput] = useState("");
  const [busyGps, setBusyGps] = useState(false);
  const [busyGeocode, setBusyGeocode] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const catalogCities = source.getOriginCities();
  const filtered = cityInput.trim()
    ? catalogCities
        .filter((c) =>
          `${c.name} ${c.region ?? ""} ${c.country}`
            .toLowerCase()
            .includes(cityInput.trim().toLowerCase()),
        )
        .slice(0, 6)
    : catalogCities.slice(0, 8);

  function requestGps() {
    setFeedback(null);
    if (!navigator.geolocation) {
      setFeedback("Location services are unavailable in this browser. Pick a city below.");
      return;
    }
    setBusyGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBusyGps(false);
        onSetOrigin({
          label: "My location",
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          source: "gps",
        });
        onClose();
      },
      (err) => {
        setBusyGps(false);
        setFeedback(
          err.code === err.PERMISSION_DENIED
            ? "Location permission was declined. Choose your starting city below — it is kept for this session only."
            : "Could not read your location right now. Choose your starting city below.",
        );
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  }

  async function handleTypedSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const q = cityInput.trim();
    if (!q) return;

    // 1. Always check local catalog first.
    const localMatch = source.findOriginCity(q);
    if (localMatch) {
      onSetOrigin({
        label: localMatch.name,
        lat: localMatch.lat,
        lon: localMatch.lon,
        source: "catalog",
      });
      onClose();
      return;
    }

    // 2. Public geocoder fallback (Nominatim) only after explicit user action.
    setBusyGeocode(true);
    const geocoded = await geocodeCityNominatim(q);
    setBusyGeocode(false);
    if (geocoded) {
      onSetOrigin({
        label: geocoded.name,
        lat: geocoded.lat,
        lon: geocoded.lon,
        source: "geocoded",
      });
      onClose();
      return;
    }
    setFeedback(`Could not find “${q}” in the catalog or OpenStreetMap Nominatim. Try a nearby major city.`);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="origin-dialog-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-2xl border border-line bg-surface p-5 shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="origin-dialog-title" className="text-base font-semibold text-ink">
              Where are you starting from?
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-2">
              {subtitle ??
                "Used for Near Me ranking and road trip routing. Kept in memory for this session only."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close location dialog"
            className="tap-target -mt-1 -mr-1 inline-flex items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={requestGps}
          disabled={busyGps}
          className="tap-target mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent transition-colors hover:bg-accent-hover disabled:opacity-60"
        >
          {busyGps ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <LocateFixed className="h-4 w-4" aria-hidden="true" />
          )}
          Use my current location
        </button>

        <form onSubmit={handleTypedSubmit} className="mt-4">
          <label htmlFor="origin-city-input" className="block text-xs font-medium text-ink-2">
            Or enter a city
          </label>
          <div className="mt-1.5 flex gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                id="origin-city-input"
                type="text"
                value={cityInput}
                onChange={(e) => setCityInput(e.target.value)}
                placeholder="Chandigarh, New Delhi, Zurich…"
                className="min-h-11 w-full rounded-xl border border-line bg-paper pl-9 pr-3 text-sm text-ink placeholder:text-muted"
              />
            </div>
            <button
              type="submit"
              disabled={busyGeocode || !cityInput.trim()}
              className="tap-target shrink-0 rounded-xl border border-line-strong bg-surface px-4 text-sm font-medium text-ink hover:bg-subtle disabled:opacity-50"
            >
              {busyGeocode ? "Finding…" : "Set"}
            </button>
          </div>
          <p className="mt-1 text-[11px] text-muted">
            Checks the local catalog first; falls back to OpenStreetMap Nominatim if needed.
          </p>
        </form>

        {feedback && (
          <p className="mt-3 rounded-lg border border-caution-line bg-caution-soft px-3 py-2 text-xs text-caution">
            {feedback}
          </p>
        )}

        <div className="mt-4">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Quick pick cities</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {filtered.map((city) => (
              <button
                key={city.id}
                type="button"
                onClick={() => {
                  onSetOrigin({
                    label: city.name,
                    lat: city.lat,
                    lon: city.lon,
                    source: "catalog",
                  });
                  onClose();
                }}
                className="tap-target inline-flex min-h-9 items-center gap-1 rounded-full border border-line bg-paper px-3 py-1.5 text-xs font-medium text-ink hover:border-accent hover:bg-accent-soft hover:text-accent"
              >
                <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                {city.name}
              </button>
            ))}
          </div>
        </div>

        {currentOrigin && (
          <div className="mt-4 border-t border-line pt-3">
            <button
              type="button"
              onClick={() => {
                onClearOrigin();
                onClose();
              }}
              className="tap-target text-xs font-medium text-muted underline underline-offset-2 hover:text-ink"
            >
              Clear starting location ({currentOrigin.label})
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
