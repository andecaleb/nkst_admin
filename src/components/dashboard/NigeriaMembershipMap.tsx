'use client';

import React, { useMemo, useState } from 'react';
import nigeriaMap from '@svg-maps/nigeria';

interface SvgMapLocation {
  id: string;
  name: string;
  path: string;
}

const NIGERIA_LOCATIONS = nigeriaMap.locations as SvgMapLocation[];

export interface StateMemberCount {
  state: string;
  count: number;
}

interface StateMeta {
  id: string;
  name: string;
  center: [number, number];
  labelOffset?: [number, number, 'start' | 'end' | 'middle'];
}

/**
 * Exact bounding-box centers on the 744x600 @svg-maps/nigeria viewBox
 * with careful label offsets for coastal / clustered states.
 */
const STATE_META_BY_ID: Record<string, StateMeta> = {
  abia: { id: 'abia', name: 'Abia', center: [303, 529], labelOffset: [22, -6, 'start'] },
  adamawa: { id: 'adamawa', name: 'Adamawa', center: [612, 295] },
  'akwa-ibom': {
    id: 'akwa-ibom',
    name: 'Akwa Ibom',
    center: [324, 555],
    labelOffset: [22, 10, 'start'],
  },
  anambra: { id: 'anambra', name: 'Anambra', center: [268, 478], labelOffset: [-20, -4, 'end'] },
  bauchi: { id: 'bauchi', name: 'Bauchi', center: [447, 182] },
  bayelsa: { id: 'bayelsa', name: 'Bayelsa', center: [210, 565], labelOffset: [-20, 8, 'end'] },
  benue: { id: 'benue', name: 'Benue', center: [374, 413], labelOffset: [22, 4, 'start'] },
  borno: { id: 'borno', name: 'Borno', center: [650, 127], labelOffset: [-24, 4, 'end'] },
  'cross-river': {
    id: 'cross-river',
    name: 'Cross River',
    center: [372, 506],
    labelOffset: [22, 4, 'start'],
  },
  delta: { id: 'delta', name: 'Delta', center: [199, 507], labelOffset: [-20, 4, 'end'] },
  ebonyi: { id: 'ebonyi', name: 'Ebonyi', center: [329, 478], labelOffset: [20, -6, 'start'] },
  edo: { id: 'edo', name: 'Edo', center: [197, 452], labelOffset: [-20, 4, 'end'] },
  ekiti: { id: 'ekiti', name: 'Ekiti', center: [167, 389] },
  enugu: { id: 'enugu', name: 'Enugu', center: [292, 461], labelOffset: [20, -10, 'start'] },
  fct: { id: 'fct', name: 'FCT', center: [280, 314], labelOffset: [20, -8, 'start'] },
  gombe: { id: 'gombe', name: 'Gombe', center: [531, 216] },
  imo: { id: 'imo', name: 'Imo', center: [269, 521], labelOffset: [-20, -4, 'end'] },
  jigawa: { id: 'jigawa', name: 'Jigawa', center: [415, 121] },
  kaduna: { id: 'kaduna', name: 'Kaduna', center: [296, 229] },
  kano: { id: 'kano', name: 'Kano', center: [363, 147] },
  katsina: { id: 'katsina', name: 'Katsina', center: [326, 105] },
  kebbi: { id: 'kebbi', name: 'Kebbi', center: [130, 140] },
  kogi: { id: 'kogi', name: 'Kogi', center: [245, 392], labelOffset: [-22, 4, 'end'] },
  kwara: { id: 'kwara', name: 'Kwara', center: [112, 303] },
  lagos: { id: 'lagos', name: 'Lagos', center: [54, 460], labelOffset: [26, 12, 'start'] },
  nassarawa: { id: 'nassarawa', name: 'Nasarawa', center: [348, 334] },
  niger: { id: 'niger', name: 'Niger', center: [173, 259] },
  ogun: { id: 'ogun', name: 'Ogun', center: [60, 422], labelOffset: [22, -6, 'start'] },
  ondo: { id: 'ondo', name: 'Ondo', center: [157, 443] },
  osun: { id: 'osun', name: 'Osun', center: [117, 398] },
  oyo: { id: 'oyo', name: 'Oyo', center: [59, 362] },
  plateau: { id: 'plateau', name: 'Plateau', center: [429, 285] },
  rivers: { id: 'rivers', name: 'Rivers', center: [268, 553], labelOffset: [26, 10, 'start'] },
  sokoto: { id: 'sokoto', name: 'Sokoto', center: [173, 74] },
  taraba: { id: 'taraba', name: 'Taraba', center: [488, 366] },
  yobe: { id: 'yobe', name: 'Yobe', center: [521, 120] },
  zamfara: { id: 'zamfara', name: 'Zamfara', center: [215, 118] },
};

export const NIGERIA_STATE_GEO: readonly StateMeta[] = Object.values(STATE_META_BY_ID);

const CANONICAL_STATE_LOOKUP: Record<string, string> = (() => {
  const map: Record<string, string> = {
    fct: 'FCT',
    'fct abuja': 'FCT',
    'f.c.t': 'FCT',
    'f.c.t.': 'FCT',
    abuja: 'FCT',
    'federal capital territory': 'FCT',
    nassarawa: 'Nasarawa',
    nasarawa: 'Nasarawa',
  };
  for (const meta of NIGERIA_STATE_GEO) {
    map[meta.name.toLowerCase()] = meta.name;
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
  const minR = 14;
  const maxR = 32;
  if (maxCount === 1) return 18;
  const ratio = Math.sqrt(count / maxCount);
  return Number((minR + ratio * (maxR - minR)).toFixed(1));
}

export function NigeriaMembershipMap({
  data,
  churchesByState = [],
}: {
  data: StateMemberCount[];
  churchesByState?: StateMemberCount[];
}) {
  const [activeState, setActiveState] = useState<{
    name: string;
    count: number;
    churchCount: number;
    cx: number;
    cy: number;
  } | null>(null);

  const stateTotals = useMemo(() => aggregateMembersByState(data), [data]);
  const churchTotals = useMemo(
    () => aggregateMembersByState(churchesByState),
    [churchesByState],
  );

  const activeEntries = useMemo(() => {
    const entries: Array<{
      meta: StateMeta;
      count: number;
      churchCount: number;
      cx: number;
      cy: number;
    }> = [];
    for (const meta of NIGERIA_STATE_GEO) {
      const count = stateTotals.get(meta.name) ?? 0;
      const churchCount = churchTotals.get(meta.name) ?? 0;
      if (count > 0 || churchCount > 0) {
        entries.push({
          meta,
          count,
          churchCount,
          cx: meta.center[0],
          cy: meta.center[1],
        });
      }
    }
    return entries.sort((a, b) => a.count - b.count);
  }, [stateTotals, churchTotals]);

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
      <div className="relative flex flex-col items-center justify-center rounded-xl bg-transparent p-4 min-h-[280px]">
        <svg
          viewBox={nigeriaMap.viewBox}
          className="h-56 w-full max-w-md opacity-75"
          role="img"
          aria-label="Map of Nigeria with no state member data"
        >
          {NIGERIA_LOCATIONS.map((loc) => (
            <path
              key={loc.id}
              d={loc.path}
              fill="#ece6d8"
              stroke="#ffffff"
              strokeWidth={1.75}
              strokeLinejoin="round"
            />
          ))}
        </svg>
        <p className="mt-2 text-xs text-[#56635a]">No state distribution data available yet.</p>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col justify-between rounded-xl bg-transparent p-2 min-h-[290px]">
      {activeState && (() => {
        const placeBelow = activeState.cy < 140;
        const leftPct = Math.min(84, Math.max(16, (activeState.cx / 744) * 100));
        const topPct = (activeState.cy / 600) * 100;
        return (
          <div
            role="status"
            style={{ left: `${leftPct}%`, top: `${topPct}%` }}
            className={`pointer-events-none absolute z-20 w-44 -translate-x-1/2 rounded-xl border border-[#dad3c4] bg-white px-3 py-2 text-xs shadow-lg ${
              placeBelow ? 'translate-y-4' : '-translate-y-[calc(100%+14px)]'
            }`}
          >
            {/* Fly-out pointer arrow */}
            <span
              className={`absolute left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-[#dad3c4] bg-white ${
                placeBelow
                  ? '-top-1.5 border-l border-t'
                  : '-bottom-1.5 border-b border-r'
              }`}
            />
            <p className="font-semibold text-[#16241b]">{activeState.name}</p>
            <div className="mt-1 space-y-0.5 text-[11px]">
              <p className="flex items-center justify-between gap-2 text-[#56635a]">
                <span>NKST Churches</span>
                <span className="font-mono font-bold text-[#16241b]">
                  {activeState.churchCount}
                </span>
              </p>
              <p className="flex items-center justify-between gap-2 text-[#56635a]">
                <span>Total Members</span>
                <span className="font-mono font-bold text-[#0a542d]">
                  {activeState.count}
                </span>
              </p>
            </div>
          </div>
        );
      })()}

      <svg
        viewBox={nigeriaMap.viewBox}
        className="w-full h-auto max-h-[340px]"
        role="img"
        aria-label="Nigeria membership distribution map by state"
      >
        {/* Seamless 36 States + FCT Cartographic Paths */}
        <g>
          {NIGERIA_LOCATIONS.map((loc) => {
            const meta = STATE_META_BY_ID[loc.id];
            const hasMembers = meta ? (stateTotals.get(meta.name) ?? 0) > 0 : false;
            return (
              <path
                key={loc.id}
                d={loc.path}
                fill={hasMembers ? '#e5decb' : '#efe9dc'}
                stroke="#ffffff"
                strokeWidth={1.75}
                strokeLinejoin="round"
              />
            );
          })}
        </g>

        {/* Proportional Dark-Green Bubbles for States with Members */}
        <g>
          {activeEntries.map(({ meta, count, churchCount, cx, cy }) => {
            const r = computeBubbleRadius(Math.max(count, 1), Math.max(maxCount, 1));
            const [dx, dy, anchor] = meta.labelOffset ?? [r + 8, 5, 'start'];
            const labelX = meta.labelOffset ? cx + dx : cx + r + 8;
            const labelY = meta.labelOffset ? cy + dy : cy + 5;
            const isHovered = activeState?.name === meta.name;
            const payload = { name: meta.name, count, churchCount, cx, cy };

            return (
              <g
                key={meta.id}
                tabIndex={0}
                role="button"
                aria-label={`${meta.name}: ${churchCount} ${churchCount === 1 ? 'church' : 'churches'}, ${count} ${count === 1 ? 'member' : 'members'}`}
                className="cursor-pointer outline-none"
                onMouseEnter={() => setActiveState(payload)}
                onMouseLeave={() => setActiveState(null)}
                onFocus={() => setActiveState(payload)}
                onBlur={() => setActiveState(null)}
                onClick={() => setActiveState(payload)}
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="#0a542d"
                  fillOpacity={isHovered ? 0.98 : 0.9}
                  stroke="#ffffff"
                  strokeWidth={isHovered ? 3 : 2}
                />
                <text
                  x={cx}
                  y={cy + 5}
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize={r >= 24 ? 16 : 14}
                  fontWeight={700}
                >
                  {count}
                </text>
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor={anchor}
                  fill="#16241b"
                  fontSize={16}
                  fontWeight={600}
                  stroke="#ffffff"
                  strokeWidth={3}
                  paintOrder="stroke"
                >
                  {meta.name}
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
