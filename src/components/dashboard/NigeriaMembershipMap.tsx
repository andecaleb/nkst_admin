'use client';

import React, { useMemo, useState } from 'react';

export interface StateMemberCount {
  state: string;
  count: number;
}

interface StateGeoSpec {
  name: string;
  /** Approximate centroid [lon, lat] */
  center: [number, number];
  /** Polygon ring in [lon, lat] degrees */
  poly: Array<[number, number]>;
  /** Optional SVG label offset [dx, dy, textAnchor] */
  labelOffset?: [number, number, 'start' | 'end' | 'middle'];
}

function projectPoint([lon, lat]: [number, number]): [number, number] {
  const x = 22 + ((lon - 2.65) / 12.05) * 556;
  const y = 22 + ((13.9 - lat) / 9.65) * 448;
  return [Number(x.toFixed(1)), Number(y.toFixed(1))];
}

function polyToPath(poly: Array<[number, number]>): string {
  return (
    poly
      .map((pt, i) => {
        const [x, y] = projectPoint(pt);
        return `${i === 0 ? 'M' : 'L'}${x},${y}`;
      })
      .join(' ') + ' Z'
  );
}

/**
 * All 36 Nigerian States + FCT with contiguous schematic geographic polygons
 * projected from [lon, lat] so the silhouette and state boundaries are accurate.
 */
export const NIGERIA_STATE_GEO: readonly StateGeoSpec[] = [
  // North-West
  {
    name: 'Sokoto',
    center: [5.25, 13.05],
    poly: [[3.6, 13.6], [5.8, 13.85], [6.6, 13.2], [6.0, 12.3], [4.5, 12.2], [3.6, 12.9]],
  },
  {
    name: 'Zamfara',
    center: [6.25, 12.1],
    poly: [[5.1, 12.3], [6.6, 13.0], [7.2, 12.2], [6.7, 11.2], [5.4, 11.4]],
  },
  {
    name: 'Kebbi',
    center: [4.2, 11.65],
    poly: [[3.6, 12.9], [4.5, 12.2], [5.4, 11.4], [5.1, 10.7], [3.7, 10.8], [3.4, 12.0]],
  },
  {
    name: 'Katsina',
    center: [7.6, 12.45],
    poly: [[6.6, 13.2], [8.5, 13.25], [8.3, 11.8], [7.2, 11.4], [6.7, 12.2]],
  },
  {
    name: 'Kano',
    center: [8.55, 11.85],
    poly: [[7.8, 12.4], [9.2, 12.3], [9.3, 11.3], [8.3, 11.0], [7.7, 11.6]],
  },
  {
    name: 'Jigawa',
    center: [9.65, 12.3],
    poly: [[8.5, 13.1], [10.6, 12.9], [10.4, 11.7], [9.2, 11.8], [8.6, 12.4]],
  },
  {
    name: 'Kaduna',
    center: [7.45, 10.55],
    poly: [[6.2, 11.3], [8.3, 11.4], [8.7, 10.0], [7.9, 9.2], [6.6, 9.6], [6.1, 10.5]],
  },
  // North-East
  {
    name: 'Yobe',
    center: [11.45, 12.3],
    poly: [[10.3, 13.0], [12.4, 13.2], [12.4, 11.6], [10.6, 11.5], [10.1, 12.2]],
  },
  {
    name: 'Borno',
    center: [13.15, 11.85],
    poly: [[12.4, 13.5], [14.3, 13.0], [14.6, 11.2], [13.5, 10.2], [12.3, 10.7], [12.3, 12.0]],
  },
  {
    name: 'Bauchi',
    center: [9.85, 10.7],
    poly: [[8.7, 11.7], [10.8, 11.7], [10.9, 10.1], [9.6, 9.6], [8.7, 10.3]],
  },
  {
    name: 'Gombe',
    center: [11.15, 10.3],
    poly: [[10.7, 11.1], [11.8, 11.0], [11.7, 9.7], [10.7, 9.8]],
  },
  {
    name: 'Adamawa',
    center: [12.4, 9.3],
    poly: [[11.7, 10.8], [13.5, 10.3], [13.2, 8.2], [11.9, 8.1], [11.5, 9.5]],
  },
  {
    name: 'Taraba',
    center: [10.75, 7.9],
    poly: [[9.5, 9.1], [11.9, 8.8], [11.8, 6.7], [10.1, 6.7], [9.4, 7.8]],
  },
  // North-Central
  {
    name: 'Niger',
    center: [5.65, 9.75],
    poly: [[3.7, 10.8], [6.2, 10.9], [7.0, 9.6], [6.4, 8.7], [4.5, 9.0], [3.6, 10.0]],
  },
  {
    name: 'FCT',
    center: [7.2, 8.95],
    poly: [[6.8, 9.3], [7.6, 9.3], [7.6, 8.6], [6.8, 8.6]],
    labelOffset: [16, -8, 'start'],
  },
  {
    name: 'Nasarawa',
    center: [8.25, 8.55],
    poly: [[7.5, 9.2], [9.2, 9.0], [9.1, 7.9], [7.5, 8.0]],
  },
  {
    name: 'Plateau',
    center: [9.3, 9.3],
    poly: [[8.6, 10.1], [10.4, 9.8], [10.3, 8.6], [8.7, 8.8]],
  },
  {
    name: 'Kwara',
    center: [4.55, 8.55],
    poly: [[2.8, 9.7], [4.6, 9.3], [5.8, 8.6], [5.1, 7.9], [3.2, 8.2]],
  },
  {
    name: 'Kogi',
    center: [6.6, 7.75],
    poly: [[5.4, 8.5], [7.7, 8.2], [7.8, 6.9], [6.0, 7.0], [5.4, 7.7]],
    labelOffset: [-14, -4, 'end'],
  },
  {
    name: 'Benue',
    center: [8.75, 7.35],
    poly: [[7.6, 8.0], [9.9, 7.9], [9.8, 6.5], [7.7, 6.6]],
  },
  // South-West
  {
    name: 'Oyo',
    center: [3.6, 7.85],
    poly: [[2.7, 8.9], [4.4, 8.3], [4.4, 7.1], [2.8, 7.2]],
  },
  {
    name: 'Osun',
    center: [4.55, 7.55],
    poly: [[4.1, 8.0], [5.1, 7.9], [5.0, 7.0], [4.1, 7.1]],
  },
  {
    name: 'Ekiti',
    center: [5.3, 7.7],
    poly: [[4.9, 8.1], [5.8, 8.0], [5.7, 7.3], [4.9, 7.4]],
  },
  {
    name: 'Ondo',
    center: [5.1, 6.9],
    poly: [[4.6, 7.5], [5.9, 7.4], [5.7, 5.9], [4.5, 6.2]],
  },
  {
    name: 'Ogun',
    center: [3.4, 6.95],
    poly: [[2.7, 7.4], [4.5, 7.2], [4.5, 6.5], [2.75, 6.55]],
  },
  {
    name: 'Lagos',
    center: [3.55, 6.45],
    poly: [[2.75, 6.65], [4.45, 6.6], [4.45, 6.32], [2.75, 6.38]],
    labelOffset: [14, 10, 'start'],
  },
  // South-South & South-East
  {
    name: 'Edo',
    center: [5.9, 6.55],
    poly: [[5.1, 7.4], [6.6, 7.2], [6.5, 5.7], [5.3, 5.9]],
  },
  {
    name: 'Delta',
    center: [5.9, 5.55],
    poly: [[5.1, 6.1], [6.6, 6.0], [6.4, 4.9], [5.0, 5.3]],
  },
  {
    name: 'Bayelsa',
    center: [6.05, 4.8],
    poly: [[5.4, 5.2], [6.6, 5.1], [6.5, 4.3], [5.5, 4.5]],
  },
  {
    name: 'Rivers',
    center: [6.9, 4.95],
    poly: [[6.4, 5.4], [7.5, 5.3], [7.4, 4.4], [6.4, 4.5]],
    labelOffset: [14, 6, 'start'],
  },
  {
    name: 'Anambra',
    center: [6.95, 6.2],
    poly: [[6.6, 6.7], [7.3, 6.6], [7.2, 5.8], [6.6, 5.9]],
  },
  {
    name: 'Enugu',
    center: [7.5, 6.5],
    poly: [[7.1, 7.0], [7.9, 6.9], [7.8, 6.0], [7.2, 6.1]],
  },
  {
    name: 'Ebonyi',
    center: [8.05, 6.25],
    poly: [[7.7, 6.7], [8.5, 6.6], [8.4, 5.7], [7.8, 5.8]],
  },
  {
    name: 'Imo',
    center: [7.05, 5.55],
    poly: [[6.7, 5.9], [7.4, 5.9], [7.3, 5.2], [6.7, 5.3]],
  },
  {
    name: 'Abia',
    center: [7.5, 5.45],
    poly: [[7.2, 5.9], [7.9, 5.8], [7.8, 4.9], [7.3, 5.0]],
  },
  {
    name: 'Akwa Ibom',
    center: [7.85, 4.9],
    poly: [[7.4, 5.3], [8.3, 5.2], [8.2, 4.45], [7.4, 4.55]],
  },
  {
    name: 'Cross River',
    center: [8.6, 5.85],
    poly: [[8.1, 6.7], [9.4, 6.6], [9.0, 4.7], [8.1, 4.9]],
  },
];

const CANONICAL_STATE_LOOKUP: Record<string, string> = (() => {
  const map: Record<string, string> = {
    fct: 'FCT',
    'fct abuja': 'FCT',
    'f.c.t': 'FCT',
    'f.c.t.': 'FCT',
    abuja: 'FCT',
    'federal capital territory': 'FCT',
  };
  for (const spec of NIGERIA_STATE_GEO) {
    map[spec.name.toLowerCase()] = spec.name;
  }
  return map;
})();

export function normalizeNigeriaStateName(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/\s+state$/i, '').replace(/\s+/g, ' ').toLowerCase();
  if (!cleaned) return null;
  return CANONICAL_STATE_LOOKUP[cleaned] ?? null;
}

export function aggregateMembersByState(
  rows: StateMemberCount[],
): Map<string, number> {
  const totals = new Map<string, number>();
  for (const row of rows) {
    if (!row || typeof row.count !== 'number' || row.count <= 0) continue;
    const canonical = normalizeNigeriaStateName(row.state);
    if (!canonical) continue;
    totals.set(canonical, (totals.get(canonical) ?? 0) + row.count);
  }
  return totals;
}

export function computeBubbleRadius(count: number, maxCount: number): number {
  if (count <= 0 || maxCount <= 0) return 0;
  const minR = 11;
  const maxR = 25;
  if (maxCount === 1) return 15;
  const ratio = Math.sqrt(count / maxCount);
  return Number((minR + ratio * (maxR - minR)).toFixed(1));
}

export function NigeriaMembershipMap({
  data,
}: {
  data: StateMemberCount[];
}) {
  const [activeState, setActiveState] = useState<{ name: string; count: number } | null>(null);

  const stateTotals = useMemo(() => aggregateMembersByState(data), [data]);

  const activeEntries = useMemo(() => {
    const entries: Array<{
      spec: StateGeoSpec;
      count: number;
      cx: number;
      cy: number;
    }> = [];
    for (const spec of NIGERIA_STATE_GEO) {
      const count = stateTotals.get(spec.name) ?? 0;
      if (count > 0) {
        const [cx, cy] = projectPoint(spec.center);
        entries.push({ spec, count, cx, cy });
      }
    }
    return entries.sort((a, b) => a.count - b.count);
  }, [stateTotals]);

  const maxCount = useMemo(
    () => activeEntries.reduce((max, item) => Math.max(max, item.count), 0),
    [activeEntries],
  );
  const minCount = useMemo(
    () =>
      activeEntries.length > 0
        ? activeEntries.reduce((min, item) => Math.min(min, item.count), activeEntries[0].count)
        : 0,
    [activeEntries],
  );

  if (activeEntries.length === 0) {
    return (
      <div className="relative flex flex-col items-center justify-center rounded-xl border border-[#ece7dc] bg-[#faf7f0] p-4 min-h-[270px]">
        <svg
          viewBox="0 0 600 490"
          className="h-52 w-full max-w-md opacity-70"
          role="img"
          aria-label="Map of Nigeria with no state member data"
        >
          {NIGERIA_STATE_GEO.map((spec) => (
            <path
              key={spec.name}
              d={polyToPath(spec.poly)}
              fill="#ece5d6"
              stroke="#ffffff"
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
          ))}
        </svg>
        <p className="mt-2 text-xs text-[#56635a]">No state distribution data available yet.</p>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col justify-between rounded-xl bg-[#faf7f0]/60 p-2 min-h-[280px]">
      {activeState && (
        <div
          role="status"
          className="pointer-events-none absolute left-3 top-3 z-10 rounded-lg border border-[#dad3c4] bg-white px-2.5 py-1.5 text-xs shadow-sm"
        >
          <span className="font-semibold text-[#16241b]">{activeState.name}:</span>{' '}
          <span className="font-mono font-bold text-[#0a542d]">
            {activeState.count} {activeState.count === 1 ? 'member' : 'members'}
          </span>
        </div>
      )}

      <svg
        viewBox="0 0 600 490"
        className="w-full h-auto max-h-[340px]"
        role="img"
        aria-label="Nigeria membership distribution map by state"
      >
        {/* 36 States + FCT Base Polygons */}
        <g>
          {NIGERIA_STATE_GEO.map((spec) => (
            <path
              key={spec.name}
              d={polyToPath(spec.poly)}
              fill="#ede6d8"
              stroke="#ffffff"
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
          ))}
        </g>

        {/* Proportional Bubbles only for states with count > 0 */}
        <g>
          {activeEntries.map(({ spec, count, cx, cy }) => {
            const r = computeBubbleRadius(count, maxCount);
            const [dx, dy, anchor] = spec.labelOffset ?? [r + 6, 4, 'start'];
            const labelX = spec.labelOffset ? cx + dx : cx + r + 6;
            const labelY = spec.labelOffset ? cy + dy : cy + 4;
            const isHovered = activeState?.name === spec.name;

            return (
              <g
                key={spec.name}
                tabIndex={0}
                role="button"
                aria-label={`${spec.name}: ${count} ${count === 1 ? 'member' : 'members'}`}
                className="cursor-pointer outline-none"
                onMouseEnter={() => setActiveState({ name: spec.name, count })}
                onMouseLeave={() => setActiveState(null)}
                onFocus={() => setActiveState({ name: spec.name, count })}
                onBlur={() => setActiveState(null)}
                onClick={() => setActiveState({ name: spec.name, count })}
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="#0a542d"
                  fillOpacity={isHovered ? 0.96 : 0.88}
                  stroke="#ffffff"
                  strokeWidth={isHovered ? 2.5 : 1.75}
                />
                <text
                  x={cx}
                  y={cy + 4}
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize={r >= 18 ? 12 : 11}
                  fontWeight={700}
                >
                  {count}
                </text>
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor={anchor}
                  fill="#16241b"
                  fontSize={12}
                  fontWeight={600}
                >
                  {spec.name}
                </text>
              </g>
            );
          })}
        </g>
      </svg>

      {/* Bubble-size legend */}
      <div className="mt-1 flex items-center justify-end gap-3 px-2 pb-1 text-[11px] text-[#56635a]">
        <span className="font-medium">Members per state</span>
        <span className="inline-flex items-center gap-1">
          <span
            className="inline-block rounded-full bg-[#0a542d]"
            style={{ width: 10, height: 10 }}
          />
          <span className="font-mono">{minCount}</span>
        </span>
        {maxCount > minCount && (
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block rounded-full bg-[#0a542d]"
              style={{ width: 18, height: 18 }}
            />
            <span className="font-mono">{maxCount}</span>
          </span>
        )}
      </div>
    </div>
  );
}
