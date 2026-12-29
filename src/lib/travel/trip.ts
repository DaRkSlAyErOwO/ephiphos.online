import { formatDuration } from "./geo";
import type { CorridorStop, WeatherResponse } from "./services";
import type { PlaceRecord, TravelMode } from "./types";

export interface WeatherAdvisory {
  hasRainOrSnow: boolean;
  severity: "clear" | "watch" | "caution";
  headline: string;
  detail: string;
  departureAdvice: string;
  suggestedHourLabel: string;
  roadWarning?: string;
}

function formatHour(isoTime: string): string {
  const parts = isoTime.split("T");
  if (parts.length < 2) return isoTime;
  const [hh] = parts[1].split(":");
  const h = Number(hh);
  if (!Number.isFinite(h)) return parts[1];
  if (h === 0) return "12:00 AM";
  if (h === 12) return "12:00 PM";
  return h < 12 ? `${h}:00 AM` : `${h - 12}:00 PM`;
}

export function buildWeatherAdvisory(
  place: PlaceRecord,
  weather: WeatherResponse | null,
  mode: TravelMode,
): WeatherAdvisory {
  if (!weather?.ok || !weather.destination) {
    return {
      hasRainOrSnow: false,
      severity: "watch",
      headline: "Live forecast unavailable right now",
      detail: weather?.error ?? "Could not fetch Open-Meteo data.",
      departureAdvice: `Plan around the place’s usual window: ${place.bestTimeOfDay}.`,
      suggestedHourLabel: "07:00 AM",
      roadWarning: place.roadNote,
    };
  }

  const dest = weather.destination;
  const hours = dest.next24h.slice(0, 24);
  const snowHours = hours.filter((h) => h.snowCm > 0.05 || (h.weatherCode >= 71 && h.weatherCode <= 77) || h.weatherCode === 85 || h.weatherCode === 86);
  const rainHours = hours.filter((h) => h.rainMm > 0.2 || (h.weatherCode >= 51 && h.weatherCode <= 67) || (h.weatherCode >= 80 && h.weatherCode <= 82) || h.weatherCode >= 95);
  const midWet = weather.midpoint
    ? weather.midpoint.next24h.slice(0, 18).some((h) => h.snowCm > 0.05 || h.rainMm > 0.3)
    : false;

  const hasSnow = snowHours.length > 0;
  const hasRain = rainHours.length > 0;
  const hasRainOrSnow = hasSnow || hasRain || midWet;

  // Pick driest daylight hour (06:00–16:00) for departure recommendation.
  const daylight = hours.filter((h) => {
    const hr = Number(h.time.split("T")[1]?.split(":")[0] ?? 12);
    return hr >= 6 && hr <= 15;
  });
  const bestHour = [...(daylight.length ? daylight : hours)].sort((a, b) => {
    const penaltyA = a.snowCm * 40 + a.rainMm * 15 + a.precipProb * 0.5 + a.windKph * 0.2;
    const penaltyB = b.snowCm * 40 + b.rainMm * 15 + b.precipProb * 0.5 + b.windKph * 0.2;
    return penaltyA - penaltyB;
  })[0];

  const suggestedHourLabel = bestHour ? formatHour(bestHour.time) : "07:00 AM";

  const poorInCurrent =
    (hasSnow && place.poorInWeather?.includes("snow")) ||
    (hasRain && place.poorInWeather?.includes("rain"));

  if (!hasRainOrSnow) {
    return {
      hasRainOrSnow: false,
      severity: "clear",
      headline: "No rain or snow forecast in the next 24 hours",
      detail: `Open-Meteo shows ${dest.currentLabel.toLowerCase()} at ${Math.round(dest.currentTempC)} °C around ${dest.label}.`,
      departureAdvice: `Leaving around ${suggestedHourLabel} gives the calmest daylight window.`,
      suggestedHourLabel,
      roadWarning: place.roadNote,
    };
  }

  const parts: string[] = [];
  if (hasSnow) {
    const first = snowHours[0];
    parts.push(`Snow is in the forecast starting around ${formatHour(first.time)} (up to ${Math.max(...snowHours.map((h) => h.snowCm)).toFixed(1)} cm/hr).`);
  }
  if (hasRain) {
    const first = rainHours[0];
    parts.push(`Rain is in the forecast starting around ${formatHour(first.time)} (up to ${Math.max(...rainHours.map((h) => h.rainMm)).toFixed(1)} mm/hr).`);
  }
  if (midWet && !hasSnow && !hasRain) {
    parts.push("Conditions along the midpoint show rain or snow even if the destination stays dry.");
  }

  const headline = hasSnow
    ? "Snow forecast along this trip"
    : hasRain
      ? "Rain forecast along this trip"
      : "Wet weather forecast partway along the route";

  const roadWarning = poorInCurrent
    ? `This road is a poor idea in ${hasSnow ? "snow" : "rain"}${mode === "motorbike" ? ", especially on a motorbike" : ""}. ${place.roadNote ?? "Check local road status before setting out."}`
    : place.roadNote;

  const tomorrow = dest.daily[1];
  const tomorrowMuchBetter =
    tomorrow && bestHour && bestHour.precipProb >= 55 && tomorrow.precipProbMax < bestHour.precipProb - 25;

  const departureAdvice =
    bestHour && bestHour.precipProb < 35 && bestHour.snowCm === 0 && bestHour.rainMm < 0.2
      ? `Shift departure toward ${suggestedHourLabel} — that window has the lowest precipitation chance (${bestHour.precipProb}%).`
      : tomorrowMuchBetter
        ? `Today’s driest daylight slot (${suggestedHourLabel}) still carries ${bestHour.precipProb}% chance of precipitation. Tomorrow (${tomorrow.date.slice(5)}) drops to ${tomorrow.precipProbMax}% — an early morning start then is the safer window.`
        : `Even the driest daylight window (${suggestedHourLabel}) carries ${bestHour?.precipProb ?? 0}% chance of precipitation. Allow extra braking margin or move the drive to a clearer day.`;

  return {
    hasRainOrSnow: true,
    severity: poorInCurrent ? "caution" : "watch",
    headline,
    detail: parts.join(" "),
    departureAdvice,
    suggestedHourLabel,
    roadWarning,
  };
}

export function buildPackingList(
  place: PlaceRecord,
  mode: TravelMode,
  weather: WeatherResponse | null,
  advisory: WeatherAdvisory,
): string[] {
  const destTemp = weather?.ok && weather.destination ? weather.destination.currentTempC : place.elevationM && place.elevationM > 2200 ? 4 : 18;
  const maxWind = weather?.ok && weather.destination ? weather.destination.currentWindKph : 12;
  const cold = destTemp <= 8 || (place.elevationM ?? 0) >= 2400;
  const freezing = destTemp <= 1 || advisory.headline.toLowerCase().includes("snow");

  const items: string[] = [];

  if (mode === "motorbike") {
    items.push(freezing ? "Insulated waterproof riding gauntlets + inner liners" : "Full-finger ventilated riding gloves");
    items.push(advisory.hasRainOrSnow ? "Two-piece waterproof rain over-suit with sealed seams" : "Packable windproof shell over your riding jacket");
    items.push("Full-face helmet with clear anti-fog visor insert (Pinlock or spray)");
    items.push("Compact tyre inflator, tubeless puncture plug kit, and chain lube + rag");
    items.push("Hard-knuckle ankle boots with lugged soles for wet/icy footing");
    if (place.highPass) items.push("Reserve fuel bottle (secured externally) for long mountain stretches");
    if (cold) items.push("Merino thermal base layer + fleece neck gaiter for wind chill");
    if (maxWind > 25) items.push("Tie-down bungee straps checked tightly against crosswinds");
  } else {
    items.push(freezing ? "Tire snow chains (sized to your wheel) + kneeling mat" : "Check spare tyre pressure, jack, and warning triangle");
    items.push("Microfiber cloth + glass anti-fog spray for windshield misting");
    items.push("Ice scraper / brush and windshield washer fluid rated below freezing");
    items.push("Tow strap, jumper cables, and compact headlamp in the boot");
    if (advisory.hasRainOrSnow) items.push("Waterproof boots and a spare dry jacket kept inside the cabin");
    if (cold) items.push("Insulated thermos with hot water and an extra wool blanket");
    if (place.highPass) items.push("Fuel top-up before entering the final climb; downloaded offline area notes");
  }

  // Shared specifics
  if (place.genres.includes("walk")) {
    items.push(freezing ? "Microspikes or high-grip trail boots + thick wool socks" : "Broken-in walking shoes with tread");
  }
  if (place.elevationM && place.elevationM >= 2000) {
    items.push("Polarized sunglasses, SPF 50 lip balm, and 2 L drinking water (high-altitude sun & dry air)");
  } else {
    items.push("1.5 L drinking water and a small energy snack bag");
  }
  items.push("Power bank kept in an inner warm pocket (cold drains batteries fast)");
  if (place.roadNote?.toLowerCase().includes("permit")) {
    items.push("Printed government ID copies and required regional road permit");
  }

  return items;
}

export interface TimelineStep {
  phase: string;
  timing: string;
  action: string;
}

export function buildOrderOfDay(
  place: PlaceRecord,
  originLabel: string,
  durationSec: number | null,
  advisory: WeatherAdvisory,
  fuelStops: CorridorStop[],
  foodStops: CorridorStop[],
): TimelineStep[] {
  const steps: TimelineStep[] = [
    {
      phase: "Leave",
      timing: advisory.suggestedHourLabel,
      action: `Set out from ${originLabel} with a full tank and lights checked.`,
    },
  ];

  const halfDur = durationSec ? formatDuration(durationSec / 2) : "Mid-drive";
  const midFuel = fuelStops.find((s) => s.fraction >= 0.35 && s.fraction <= 0.65) ?? fuelStops[0];
  const midFood = foodStops.find((s) => s.fraction >= 0.35 && s.fraction <= 0.65) ?? foodStops[0];

  if (midFuel && midFood) {
    steps.push({
      phase: "Fuel & food",
      timing: durationSec ? `~${halfDur} in` : "About halfway",
      action: `Top up at ${midFuel.name} (${midFuel.positionLabel.toLowerCase()}) and eat at ${midFood.name}.`,
    });
  } else if (midFuel) {
    steps.push({
      phase: "Fuel stop",
      timing: durationSec ? `~${halfDur} in` : "About halfway",
      action: `Refuel at ${midFuel.name} (${midFuel.positionLabel.toLowerCase()}).`,
    });
  } else if (midFood) {
    steps.push({
      phase: "Food stop",
      timing: durationSec ? `~${halfDur} in` : "About halfway",
      action: `Pause for a meal at ${midFood.name} (${midFood.positionLabel.toLowerCase()}).`,
    });
  } else {
    steps.push({
      phase: "Midpoint check",
      timing: durationSec ? `~${halfDur} in` : "Halfway",
      action: "Stretch, hydrate, check weather updates, and top off fuel before remote stretches.",
    });
  }

  steps.push({
    phase: "Arrive",
    timing: durationSec ? `~${formatDuration(durationSec)} after leaving` : "Target arrival",
    action: `Park below the busiest lane at ${place.name}. Best light: ${place.bestTimeOfDay}.`,
  });

  steps.push({
    phase: "The place",
    timing: place.visitLength,
    action: `${place.summary} Plan to finish before evening chill or road visibility drops.`,
  });

  return steps;
}
