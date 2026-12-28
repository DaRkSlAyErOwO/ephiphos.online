import { useEffect, useState, type CSSProperties } from "react";
import { Volume2, VolumeX } from "lucide-react";

type Pt = { x: number; y: number };
type Kind = "ornament" | "garland" | "gift";
type Selection = { kind: Kind | "star"; id: string } | null;

type Ornament = {
  id: string;
  name: string;
  line: string;
  x: number;
  y: number;
  tone: "cranberry" | "gold" | "cream" | "ink";
  pattern: "solid" | "stripe" | "band" | "bell" | "drop" | "ring";
  size: "sm" | "md" | "lg";
  note: number;
  sway: number;
  delay: number;
};

const ORNAMENTS: Ornament[] = [
  {
    id: "o1",
    name: "Cranberry globe",
    line: "Blown glass the color of winter berries.",
    x: 50,
    y: 16,
    tone: "cranberry",
    pattern: "solid",
    size: "lg",
    note: 523.25,
    sway: 2.2,
    delay: 0,
  },
  {
    id: "o2",
    name: "Gilded mirror",
    line: "A mirror for whatever candle is nearest.",
    x: 44,
    y: 28,
    tone: "gold",
    pattern: "solid",
    size: "md",
    note: 587.33,
    sway: 2.8,
    delay: 0.3,
  },
  {
    id: "o3",
    name: "First frost",
    line: "Pale as the milk-light before sunrise.",
    x: 57,
    y: 30,
    tone: "cream",
    pattern: "solid",
    size: "md",
    note: 659.25,
    sway: 2.4,
    delay: 0.6,
  },
  {
    id: "o4",
    name: "Midnight",
    line: "A pocket of night sky, capped in gold.",
    x: 48,
    y: 44,
    tone: "ink",
    pattern: "solid",
    size: "md",
    note: 783.99,
    sway: 3.1,
    delay: 0.15,
  },
  {
    id: "o5",
    name: "Candy stripe",
    line: "Cream and cranberry, wound like a ribbon.",
    x: 36,
    y: 50,
    tone: "cranberry",
    pattern: "stripe",
    size: "sm",
    note: 880,
    sway: 2.6,
    delay: 0.8,
  },
  {
    id: "o6",
    name: "Candle spiral",
    line: "Spun gold, for the warm side of the room.",
    x: 64,
    y: 52,
    tone: "gold",
    pattern: "stripe",
    size: "md",
    note: 1046.5,
    sway: 3.3,
    delay: 0.45,
  },
  {
    id: "o7",
    name: "Parlor pearl",
    line: "A small pearl with a gilt rim.",
    x: 42,
    y: 62,
    tone: "cream",
    pattern: "ring",
    size: "sm",
    note: 1174.66,
    sway: 2.1,
    delay: 1,
  },
  {
    id: "o8",
    name: "Chapel bell",
    line: "It only sounds if the room is quiet.",
    x: 58,
    y: 66,
    tone: "gold",
    pattern: "bell",
    size: "md",
    note: 1318.51,
    sway: 2.7,
    delay: 0.2,
  },
  {
    id: "o9",
    name: "Cranberry drop",
    line: "Longer in the glass, like a drop that froze.",
    x: 34,
    y: 76,
    tone: "cranberry",
    pattern: "drop",
    size: "md",
    note: 1567.98,
    sway: 3,
    delay: 0.55,
  },
  {
    id: "o10",
    name: "Ivory band",
    line: "Ink glass with one band of cream.",
    x: 66,
    y: 74,
    tone: "ink",
    pattern: "band",
    size: "sm",
    note: 1760,
    sway: 2.5,
    delay: 0.9,
  },
];

const GARLANDS = [
  {
    id: "g1",
    name: "Cranberry strand",
    line: "The highest strand, just under the star.",
    tone: "cranberry" as const,
    a: { x: 44, y: 22 },
    b: { x: 50, y: 27 },
    c: { x: 57, y: 23 },
    count: 12,
    bead: "0.62rem",
  },
  {
    id: "g2",
    name: "Candle beads",
    line: "Gold beads, catching the moon.",
    tone: "gold" as const,
    a: { x: 38, y: 38 },
    b: { x: 50, y: 44 },
    c: { x: 64, y: 39 },
    count: 13,
    bead: "0.66rem",
  },
  {
    id: "g3",
    name: "Parlor pearls",
    line: "Pearls across the middle boughs.",
    tone: "cream" as const,
    a: { x: 32, y: 52 },
    b: { x: 50, y: 58 },
    c: { x: 70, y: 53 },
    count: 15,
    bead: "0.64rem",
  },
  {
    id: "g4",
    name: "Frosted glass",
    line: "Almost the color of the snow itself.",
    tone: "frost" as const,
    a: { x: 26, y: 66 },
    b: { x: 50, y: 72 },
    c: { x: 76, y: 66 },
    count: 15,
    bead: "0.68rem",
  },
  {
    id: "g5",
    name: "Ember chain",
    line: "The lowest chain, close enough to touch.",
    tone: "ember" as const,
    a: { x: 30, y: 80 },
    b: { x: 50, y: 86 },
    c: { x: 72, y: 80 },
    count: 12,
    bead: "0.72rem",
  },
];

const GIFTS = [
  {
    id: "p1",
    name: "Red wool",
    line: "Cranberry paper and a gold ribbon. For the house.",
    wrap: "cranberry" as const,
    ribbon: "gold" as const,
    pattern: "solid" as const,
    size: "sm" as const,
    tilt: "-6deg",
    lift: "0.15rem",
  },
  {
    id: "p2",
    name: "Evergreen",
    line: "Pine paper and a cream ribbon. For the long night.",
    wrap: "pine" as const,
    ribbon: "cream" as const,
    pattern: "solid" as const,
    size: "tall" as const,
    tilt: "4deg",
    lift: "0.55rem",
  },
  {
    id: "p3",
    name: "Ivory box",
    line: "Ivory paper and a cranberry ribbon. For the table.",
    wrap: "cream" as const,
    ribbon: "cranberry" as const,
    pattern: "solid" as const,
    size: "wide" as const,
    tilt: "-1deg",
    lift: "0rem",
  },
  {
    id: "p4",
    name: "Barley stripe",
    line: "Gold stripes, tied in cranberry. For the morning.",
    wrap: "gold" as const,
    ribbon: "cranberry" as const,
    pattern: "stripe" as const,
    size: "mid" as const,
    tilt: "5deg",
    lift: "0.7rem",
  },
  {
    id: "p5",
    name: "Ink dots",
    line: "Ink paper with gold dots. For next year.",
    wrap: "ink" as const,
    ribbon: "gold" as const,
    pattern: "dot" as const,
    size: "sm" as const,
    tilt: "-4deg",
    lift: "0.3rem",
  },
];

const FIR =
  "50,4 62,20 54,20 72,36 61,36 82,54 68,54 92,74 78,74 99,92 1,92 22,74 8,74 32,54 18,54 39,36 28,36 46,20 38,20";

const LIGHTS = [
  { x: 50, y: 18, cran: false, delay: 0.1 },
  { x: 46, y: 26, cran: true, delay: 0.6 },
  { x: 55, y: 34, cran: false, delay: 1.1 },
  { x: 42, y: 42, cran: false, delay: 0.3 },
  { x: 58, y: 46, cran: true, delay: 1.4 },
  { x: 48, y: 54, cran: false, delay: 0.8 },
  { x: 36, y: 58, cran: true, delay: 0.2 },
  { x: 64, y: 60, cran: false, delay: 1.2 },
  { x: 50, y: 68, cran: false, delay: 0.5 },
  { x: 38, y: 72, cran: true, delay: 1.6 },
  { x: 62, y: 74, cran: false, delay: 0.4 },
  { x: 46, y: 80, cran: true, delay: 1 },
  { x: 58, y: 82, cran: false, delay: 1.3 },
];

const SKY = [
  { x: 12, y: 8, d: 0 },
  { x: 22, y: 16, d: 0.8 },
  { x: 8, y: 28, d: 1.4 },
  { x: 18, y: 42, d: 0.3 },
  { x: 6, y: 58, d: 1.8 },
  { x: 78, y: 14, d: 0.5 },
  { x: 90, y: 22, d: 1.2 },
  { x: 74, y: 34, d: 1.7 },
  { x: 88, y: 48, d: 0.2 },
  { x: 70, y: 8, d: 1 },
];

const FLAKES = Array.from({ length: 46 }, (_, i) => ({
  id: i,
  left: (i * 17 + (i % 4) * 5) % 96,
  top: (i * 23 + (i % 6) * 3) % 90,
  size: ["0.16rem", "0.22rem", "0.3rem", "0.42rem", "0.55rem"][i % 5],
  duration: 10 + (i % 8),
  delay: -((i * 0.67) % 14),
  opacity: 0.35 + (i % 5) * 0.12,
  front: i % 3 === 0,
}));

const STAR = {
  id: "star",
  name: "The evening star",
  line: "One gold star. It was hung first, before the snow thickened.",
};

const INTRO = {
  none: {
    kicker: "The tree is dressed",
    title: "Snow, star, and boughs",
    line: "Ten ornaments, five garlands, and five gifts are hung. Tap any of them.",
  },
  ornament: {
    kicker: "Ten ornaments",
    title: "Glass on the boughs",
    line: "Each bauble has a note. Choose one here, or tap it on the tree.",
  },
  garland: {
    kicker: "Five garlands",
    title: "Strands in the needles",
    line: "Five drapes, from just under the star down to the snow.",
  },
  gift: {
    kicker: "Five gifts",
    title: "Parcels in the snow",
    line: "Five packages waiting at the trunk. Open one.",
  },
};

function curve(a: Pt, b: Pt, c: Pt, count: number): Pt[] {
  return Array.from({ length: count }, (_, i) => {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const u = 1 - t;
    return {
      x: u * u * a.x + 2 * u * t * b.x + t * t * c.x,
      y: u * u * a.y + 2 * u * t * b.y + t * t * c.y,
    };
  });
}

const GARLAND_BEADS = GARLANDS.map((g) => curve(g.a, g.b, g.c, g.count));

function beadColor(tone: (typeof GARLANDS)[number]["tone"], index: number) {
  if (tone === "ember") return index % 2 === 0 ? "var(--color-cranberry)" : "var(--color-gold)";
  if (tone === "cranberry") return "var(--color-cranberry)";
  if (tone === "gold") return "var(--color-gold)";
  return "var(--color-cream)";
}

let audioCtx: AudioContext | null = null;

function tone(freq: number, length = 0.45, gain = 0.05) {
  try {
    const Ctor = window.AudioContext;
    if (!Ctor) return;
    if (!audioCtx) audioCtx = new Ctor();
    if (audioCtx.state === "suspended") void audioCtx.resume();
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const amp = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + 0.02);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(amp);
    amp.connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + length + 0.02);
  } catch {
    /* chimes are optional */
  }
}

function glass(freq: number) {
  tone(freq, 0.55, 0.05);
  tone(freq * 2.01, 0.38, 0.018);
}

function detailFor(selection: Selection, browse: Kind | null) {
  if (selection?.kind === "star") return { kicker: "The star", title: STAR.name, line: STAR.line };
  if (selection?.kind === "ornament") {
    const item = ORNAMENTS.find((o) => o.id === selection.id);
    if (item) {
      const n = ORNAMENTS.findIndex((o) => o.id === item.id) + 1;
      return { kicker: `Ornament ${n} of 10`, title: item.name, line: item.line };
    }
  }
  if (selection?.kind === "garland") {
    const item = GARLANDS.find((g) => g.id === selection.id);
    if (item) {
      const n = GARLANDS.findIndex((g) => g.id === item.id) + 1;
      return { kicker: `Garland ${n} of 5`, title: item.name, line: item.line };
    }
  }
  if (selection?.kind === "gift") {
    const item = GIFTS.find((g) => g.id === selection.id);
    if (item) {
      const n = GIFTS.findIndex((g) => g.id === item.id) + 1;
      return { kicker: `Gift ${n} of 5`, title: item.name, line: item.line };
    }
  }
  if (browse) return INTRO[browse];
  return INTRO.none;
}

function picksFor(browse: Kind | null) {
  if (browse === "ornament") return ORNAMENTS.map((o) => ({ id: o.id, name: o.name, note: o.note }));
  if (browse === "garland") return GARLANDS.map((g) => ({ id: g.id, name: g.name, note: 523.25 }));
  if (browse === "gift") return GIFTS.map((g) => ({ id: g.id, name: g.name, note: 392 }));
  return [];
}

export function EphiphosScene() {
  const [selection, setSelection] = useState<Selection>(null);
  const [browse, setBrowse] = useState<Kind | null>(null);
  const [soundOn, setSoundOn] = useState(true);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSelection(null);
        setBrowse(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const detail = detailFor(selection, browse);
  const picks = picksFor(browse);

  function chimeFor(next: Selection, note?: number) {
    if (!soundOn || !next) return;
    if (next.kind === "ornament" && note) glass(note);
    else if (next.kind === "garland") tone(523.25, 0.32, 0.04);
    else if (next.kind === "gift") {
      tone(392, 0.28, 0.045);
      tone(523.25, 0.4, 0.028);
    } else if (next.kind === "star") {
      tone(880, 0.2, 0.04);
      tone(1318.5, 0.42, 0.032);
    }
  }

  function select(next: Selection, note?: number) {
    setSelection(next);
    setBrowse(null);
    chimeFor(next, note);
  }

  return (
    <main className="stage">
      <header className="relative z-10 flex shrink-0 items-center justify-between gap-3 px-4 py-3 sm:px-8 sm:py-4">
        <div>
          <h1 className="font-display text-3xl leading-tight text-cream sm:text-4xl">Ephiphos</h1>
          <p className="text-sm text-gold">Christmas Eve</p>
        </div>
        <button
          type="button"
          className="icon-btn press"
          aria-pressed={soundOn}
          aria-label={soundOn ? "Turn chimes off" : "Turn chimes on"}
          onClick={() => setSoundOn((on) => !on)}
        >
          {soundOn ? <Volume2 className="size-5" aria-hidden /> : <VolumeX className="size-5" aria-hidden />}
        </button>
      </header>

      <div className={browse ? `scene show-${browse}` : "scene"}>
        <div className="moon" aria-hidden />
        {SKY.map((star) => (
          <span
            key={`${star.x}-${star.y}`}
            className="sky-star"
            style={{ left: `${star.x}%`, top: `${star.y}%`, animationDelay: `${star.d}s` }}
            aria-hidden
          />
        ))}
        {FLAKES.map((flake) => (
          <span
            key={flake.id}
            className={flake.front ? "flake flake-front" : "flake flake-back"}
            style={{
              left: `${flake.left}%`,
              top: `${flake.top}%`,
              width: flake.size,
              height: flake.size,
              opacity: flake.opacity,
              animationDuration: `${flake.duration}s`,
              animationDelay: `${flake.delay}s`,
            }}
            aria-hidden
          />
        ))}

        <div className="tree" role="group" aria-label="Christmas tree">
          <svg className="fir" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <polygon className="fir-shadow" points={FIR} transform="translate(1.8 1.2)" />
            <polygon className="fir-body" points={FIR} />
            <polygon className="fir-lit" points={FIR} />
            <rect className="fir-trunk" x="46.2" y="90" width="7.6" height="8.5" rx="0.8" />
            <g className="fir-snow">
              <ellipse cx="62" cy="20" rx="2.4" ry="0.9" />
              <ellipse cx="38" cy="20" rx="2.4" ry="0.9" />
              <ellipse cx="72" cy="36" rx="2.8" ry="1" />
              <ellipse cx="28" cy="36" rx="2.8" ry="1" />
              <ellipse cx="82" cy="54" rx="3" ry="1" />
              <ellipse cx="18" cy="54" rx="3" ry="1" />
              <ellipse cx="92" cy="74" rx="3.2" ry="1.1" />
              <ellipse cx="8" cy="74" rx="3.2" ry="1.1" />
            </g>
          </svg>

          {LIGHTS.map((light) => (
            <span
              key={`${light.x}-${light.y}`}
              className={light.cran ? "light cran" : "light"}
              style={{
                left: `${light.x}%`,
                top: `${light.y}%`,
                animationDelay: `${light.delay}s`,
              }}
              aria-hidden
            />
          ))}

          <svg className="wires" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            {GARLANDS.map((garland) => {
              const on = selection?.kind === "garland" && selection.id === garland.id;
              return (
                <path
                  key={garland.id}
                  d={`M ${garland.a.x} ${garland.a.y} Q ${garland.b.x} ${garland.b.y} ${garland.c.x} ${garland.c.y}`}
                  fill="none"
                  stroke={on ? "var(--color-gold)" : "currentColor"}
                  strokeWidth={on ? 2.25 : 1.15}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          </svg>

          {GARLANDS.map((garland, index) => {
            const on = selection?.kind === "garland" && selection.id === garland.id;
            return (
              <button
                key={garland.id}
                type="button"
                className={on ? "garland bare is-chosen" : "garland bare"}
                aria-pressed={on}
                aria-label={garland.name}
                onClick={() => select({ kind: "garland", id: garland.id })}
              >
                {GARLAND_BEADS[index]?.map((point, beadIndex) => (
                  <span
                    key={beadIndex}
                    className={garland.tone === "frost" ? "bead is-frost" : "bead"}
                    style={
                      {
                        left: `${point.x}%`,
                        top: `${point.y}%`,
                        width: garland.bead,
                        height: garland.bead,
                        "--bead": beadColor(garland.tone, beadIndex),
                      } as CSSProperties
                    }
                  />
                ))}
              </button>
            );
          })}

          {ORNAMENTS.map((ornament) => {
            const on = selection?.kind === "ornament" && selection.id === ornament.id;
            return (
              <button
                key={ornament.id}
                type="button"
                className={
                  on
                    ? `ornament bare press is-chosen size-${ornament.size} pat-${ornament.pattern}`
                    : `ornament bare press size-${ornament.size} pat-${ornament.pattern}`
                }
                style={
                  {
                    left: `${ornament.x}%`,
                    top: `${ornament.y}%`,
                    animationDuration: `${3.2 + ornament.sway}s`,
                    animationDelay: `${ornament.delay}s`,
                    "--bauble": `var(--color-${ornament.tone})`,
                    "--sway": `${ornament.sway}deg`,
                  } as CSSProperties
                }
                aria-pressed={on}
                aria-label={ornament.name}
                onClick={() => select({ kind: "ornament", id: ornament.id }, ornament.note)}
              >
                <span className="string" aria-hidden />
                <span className="cap" aria-hidden />
                <span className="bauble-ball" aria-hidden />
              </button>
            );
          })}

          <button
            type="button"
            className={selection?.kind === "star" ? "star-btn bare press is-chosen" : "star-btn bare press"}
            aria-pressed={selection?.kind === "star"}
            aria-label="Gold star"
            onClick={() => select({ kind: "star", id: STAR.id })}
          >
            <span className="star-halo" aria-hidden />
            <span className="star-shape" aria-hidden />
          </button>
        </div>

        <div className="ground" aria-hidden />

        <div className="gift-row">
          {GIFTS.map((gift) => {
            const on = selection?.kind === "gift" && selection.id === gift.id;
            return (
              <button
                key={gift.id}
                type="button"
                className={[
                  "gift bare press",
                  gift.pattern,
                  gift.wrap,
                  gift.size === "sm" ? "" : `w-${gift.size}`,
                  on ? "is-open" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                style={
                  {
                    "--tilt": gift.tilt,
                    "--lift": gift.lift,
                    "--wrap": `var(--color-${gift.wrap})`,
                    "--ribbon": `var(--color-${gift.ribbon})`,
                  } as CSSProperties
                }
                aria-pressed={on}
                aria-label={gift.name}
                onClick={() => select({ kind: "gift", id: gift.id })}
              >
                <span className="bow" aria-hidden>
                  <span className="loop left" />
                  <span className="loop right" />
                  <span className="knot" />
                </span>
                <span className="lid" aria-hidden />
                <span className="box" aria-hidden />
                <span className="ribbon-v" aria-hidden />
                <span className="ribbon-h" aria-hidden />
              </button>
            );
          })}
        </div>
      </div>

      <footer className="panel-wrap">
        <section className="panel">
          <div className="chip-row" role="group" aria-label="What is on the tree">
            {(
              [
                ["ornament", "10", "ornaments"],
                ["garland", "5", "garlands"],
                ["gift", "5", "gifts"],
              ] as const
            ).map(([kind, count, label]) => (
              <button
                key={kind}
                type="button"
                className={browse === kind ? "chip press is-on" : "chip press"}
                aria-pressed={browse === kind}
                onClick={() => {
                  setBrowse((current) => (current === kind ? null : kind));
                  setSelection(null);
                }}
              >
                <span className="font-display text-xl leading-none tabular-nums text-gold">{count}</span>
                <span>{label}</span>
              </button>
            ))}
          </div>
          <div aria-live="polite">
            <p className="kicker">{detail.kicker}</p>
            <h2>{detail.title}</h2>
            <p className="lede">{detail.line}</p>
          </div>
          {browse ? (
            <div className="picks">
              {picks.map((pick) => {
                const on = selection?.id === pick.id;
                return (
                  <button
                    key={pick.id}
                    type="button"
                    className={on ? "pick press is-on" : "pick press"}
                    aria-pressed={on}
                    onClick={() => {
                      const next = { kind: browse, id: pick.id };
                      setSelection(next);
                      chimeFor(next, pick.note);
                    }}
                  >
                    {pick.name}
                  </button>
                );
              })}
            </div>
          ) : null}
        </section>
      </footer>
    </main>
  );
}
