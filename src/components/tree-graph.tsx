import { formatDistance } from "@/lib/travel/geo";
import type { BranchItem, BranchResult, TreeSelection } from "@/lib/travel/types";

interface TreeGraphProps {
  branch: BranchResult;
  activeSelection: TreeSelection;
  onSelectNode: (selection: TreeSelection) => void;
  onHoverItem?: (itemId: string | null) => void;
}

/**
 * Interactive node-and-link tree drawn with clean SVG elbow connectors.
 * Ancestor chain runs down from Earth; the current branch fans out below its parent.
 */
export function TreeGraph({ branch, activeSelection, onSelectNode, onHoverItem }: TreeGraphProps) {
  const path = branch.path;
  // For search mode, root is Earth (or matched country/region); for drill mode, ancestors lead to current parent.
  const activeCrumb = path[path.length - 1] ?? { label: "Earth", selection: { level: "earth" as const } };
  const ancestors =
    branch.mode === "drill" && activeSelection.level === "place"
      ? path.slice(0, -1)
      : path;

  const isPlaceSelected = activeSelection.level === "place" && Boolean(activeSelection.placeId);
  const children: BranchItem[] = branch.items;

  return (
    <div className="rounded-xl border border-line bg-surface p-3" aria-label="World navigation tree">
      {/* Vertical ancestor trunk */}
      <div className="relative flex flex-col">
        {ancestors.map((crumb, idx) => {
          const isLastAncestor = idx === ancestors.length - 1;
          const isRoot = idx === 0;
          return (
            <div key={`${crumb.label}-${idx}`} className="relative flex items-center" style={{ paddingLeft: `${Math.min(idx, 3) * 14}px` }}>
              {!isRoot && (
                <svg
                  className="pointer-events-none absolute -top-2.5 h-7 w-4 text-line-strong"
                  style={{ left: `${Math.min(idx - 1, 2) * 14 + 7}px` }}
                  viewBox="0 0 16 28"
                  fill="none"
                  aria-hidden="true"
                >
                  <path d="M 1 0 V 18 Q 1 22 5 22 H 16" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              )}
              <button
                type="button"
                onClick={() => onSelectNode(crumb.selection)}
                className={`tap-target my-0.5 flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors ${
                  isLastAncestor && !isPlaceSelected
                    ? "bg-accent-soft font-semibold text-accent"
                    : "text-ink hover:bg-subtle"
                }`}
              >
                <span
                  className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full border-2 ${
                    isLastAncestor && !isPlaceSelected
                      ? "border-accent bg-accent"
                      : "border-accent bg-surface"
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">{crumb.label}</span>
                <span className="ml-auto shrink-0 text-[11px] font-normal text-muted">
                  {crumb.selection.level === "earth"
                    ? "Root"
                    : crumb.selection.level === "country"
                      ? "Country"
                      : crumb.selection.level === "region"
                        ? "Region"
                        : crumb.selection.level === "city"
                          ? "City"
                          : "Place"}
                </span>
              </button>
            </div>
          );
        })}

        {/* Branching leaf/child nodes with elbow SVG links */}
        {children.length > 0 && (
          <div
            className="relative mt-0.5 flex flex-col gap-1"
            style={{
              paddingLeft: `${Math.min(ancestors.length, 3) * 14 + 14}px`,
            }}
          >
            {/* Continuous vertical stem line from parent down to last child */}
            <div
              className="pointer-events-none absolute top-0 bottom-5 w-[1.5px] bg-line-strong"
              style={{
                left: `${Math.min(Math.max(ancestors.length - 1, 0), 2) * 14 + 10}px`,
              }}
              aria-hidden="true"
            />
            {children.map((item) => {
              const isSelected =
                activeSelection.level === "place" &&
                item.selection.level === "place" &&
                activeSelection.placeId === item.selection.placeId;
              const isBest = branch.best?.id === item.id;
              const isNearest = branch.nearest?.id === item.id;

              return (
                <div key={item.id} className="relative flex items-center">
                  {/* Horizontal branch elbow */}
                  <span
                    className="pointer-events-none absolute top-1/2 -left-3.5 h-[1.5px] w-3.5 bg-line-strong"
                    aria-hidden="true"
                  />
                  <button
                    type="button"
                    onClick={() => onSelectNode(item.selection)}
                    onMouseEnter={() => onHoverItem?.(item.id)}
                    onMouseLeave={() => onHoverItem?.(null)}
                    className={`tap-target flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      isSelected
                        ? "border-accent bg-accent-soft text-accent"
                        : "border-transparent bg-paper/60 text-ink hover:border-line hover:bg-subtle"
                    }`}
                  >
                    <span
                      className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                        isSelected
                          ? "bg-accent"
                          : item.isTop5
                            ? "bg-accent"
                            : "bg-line-strong"
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`truncate text-sm ${isSelected ? "font-semibold" : "font-medium"}`}>
                          {item.label}
                        </span>
                        {item.isTop5 && (
                          <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
                            Top 5
                          </span>
                        )}
                        {isBest && (
                          <span className="rounded bg-ink px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-on-accent">
                            Best
                          </span>
                        )}
                        {isNearest && (
                          <span className="rounded border border-accent px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
                            Nearest
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-muted">
                        {item.subtitle}
                        {item.distanceKm !== undefined ? ` · ${formatDistance(item.distanceKm)}` : ""}
                      </p>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <div className="text-xs font-semibold text-ink">{item.score}</div>
                      <div className="text-[10px] text-muted">score</div>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {children.length === 0 && (
          <p className="mt-2 px-2 text-xs text-muted">
            No matching nodes under {activeCrumb.label}.
          </p>
        )}
      </div>
    </div>
  );
}
