import React, { useState } from 'react';

export function MiniSparkline({
  data,
  color = '#2563EB',
  height = 44,
}: {
  data: number[];
  color?: string;
  height?: number;
}) {
  const width = 120;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const pts = data
    .map((v, i) => {
      const x = (i / Math.max(1, data.length - 1)) * (width - 8) + 4;
      const y = height - 6 - ((v - min) / range) * (height - 12);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-28 h-11 overflow-visible">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
}

export function MiniBarChart({
  data,
  color = '#3B82F6',
  secondaryColor = '#CBD5E1',
}: {
  data: number[];
  color?: string;
  secondaryColor?: string;
}) {
  const max = Math.max(...data, 1);
  return (
    <div className="flex items-end gap-1.5 h-11" aria-hidden="true">
      {data.map((val, idx) => {
        const pct = Math.max(16, Math.round((val / max) * 100));
        return (
          <div
            key={idx}
            className="w-1.5 rounded-t-sm transition-all"
            style={{
              height: `${pct}%`,
              backgroundColor: idx % 2 === 0 ? color : secondaryColor,
            }}
          />
        );
      })}
    </div>
  );
}

export function DualLineComparisonChart({
  labels,
  current,
  previous,
  currentLabel = 'This year',
  previousLabel = 'Last year',
}: {
  labels: string[];
  current: number[];
  previous: number[];
  currentLabel?: string;
  previousLabel?: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const width = 640;
  const height = 210;
  const padX = 28;
  const padY = 20;
  const allVals = [...current, ...previous];
  const min = Math.min(...allVals) * 0.85;
  const max = Math.max(...allVals) * 1.1;
  const range = max - min || 1;

  const toPoints = (arr: number[]) =>
    arr.map((v, i) => {
      const x = padX + (i / Math.max(1, labels.length - 1)) * (width - padX * 2);
      const y = height - padY - ((v - min) / range) * (height - padY * 2);
      return { x, y, val: v };
    });

  const curPts = toPoints(current);
  const prevPts = toPoints(previous);

  return (
    <div className="relative w-full">
      <svg viewBox={`0 0 ${width} ${height + 24}`} className="w-full h-56 select-none">
        {[0.2, 0.45, 0.7, 0.92].map((ratio, idx) => {
          const y = padY + ratio * (height - padY * 2);
          return (
            <line
              key={idx}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="currentColor"
              className="text-slate-100 dark:text-slate-800"
              strokeWidth="1"
            />
          );
        })}

        <polyline
          fill="none"
          stroke="#CBD5E1"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={prevPts.map((p) => `${p.x},${p.y}`).join(' ')}
        />

        <polyline
          fill="none"
          stroke="var(--aurora-primary)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={curPts.map((p) => `${p.x},${p.y}`).join(' ')}
        />

        {prevPts.map((p, i) => (
          <circle
            key={`prev-${i}`}
            cx={p.x}
            cy={p.y}
            r={hoverIdx === i ? 4.5 : 3}
            fill="#94A3B8"
          />
        ))}

        {curPts.map((p, i) => (
          <g key={`cur-${i}`}>
            <circle
              cx={p.x}
              cy={p.y}
              r={hoverIdx === i ? 5.5 : 3.5}
              fill="var(--aurora-primary)"
              stroke="#ffffff"
              strokeWidth="1.5"
            />
            <rect
              x={p.x - 20}
              y={0}
              width={40}
              height={height}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
            />
          </g>
        ))}

        {labels.map((lbl, i) => {
          const x = padX + (i / Math.max(1, labels.length - 1)) * (width - padX * 2);
          return (
            <text
              key={lbl}
              x={x}
              y={height + 14}
              textAnchor="middle"
              className="fill-slate-400 dark:fill-slate-500 text-[11px]"
            >
              {lbl}
            </text>
          );
        })}
      </svg>

      {hoverIdx !== null && (
        <div
          className="pointer-events-none absolute top-2 right-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs shadow-sm"
        >
          <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">{labels[hoverIdx]}</div>
          <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300 tabular-nums">
            <span className="w-2 h-2 rounded-full bg-[var(--aurora-primary)]" />
            <span>{currentLabel}:</span>
            <span className="font-semibold">${current[hoverIdx].toLocaleString()}</span>
          </div>
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 tabular-nums">
            <span className="w-2 h-2 rounded-full bg-slate-300" />
            <span>{previousLabel}:</span>
            <span className="font-semibold">${previous[hoverIdx].toLocaleString()}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export function MarketShareDonut({
  totalLabel,
  subtitle = 'Total transactions',
  segments,
}: {
  totalLabel: string;
  subtitle?: string;
  segments: { label: string; pct: number; color: string }[];
}) {
  const radius = 78;
  const stroke = 10;
  const circ = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="relative flex items-center justify-center w-48 h-48 mx-auto">
      <svg viewBox="0 0 190 190" className="w-full h-full -rotate-90">
        <circle
          cx="95"
          cy="95"
          r={radius}
          fill="none"
          stroke="currentColor"
          className="text-slate-100 dark:text-slate-800"
          strokeWidth={stroke}
        />
        {segments.map((seg) => {
          const len = (seg.pct / 100) * circ;
          const dashArray = `${Math.max(0, len - 5)} ${circ}`;
          const dashOffset = -offset;
          offset += len;
          return (
            <circle
              key={seg.label}
              cx="95"
              cy="95"
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth={stroke}
              strokeDasharray={dashArray}
              strokeDashoffset={dashOffset}
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xl font-bold text-slate-900 dark:text-white tabular-nums tracking-tight">
          {totalLabel}
        </span>
        <span className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</span>
      </div>
    </div>
  );
}

export function GroupedBarChart({
  groups,
  seriesNames,
  colors,
}: {
  groups: { label: string; values: number[] }[];
  seriesNames: string[];
  colors: string[];
}) {
  const max = Math.max(...groups.flatMap((g) => g.values), 1);
  return (
    <div className="w-full">
      <div className="flex items-end justify-between gap-4 h-64 pt-6 pb-2 border-b border-slate-200 dark:border-slate-800">
        {groups.map((g) => (
          <div key={g.label} className="flex-1 flex flex-col items-center h-full justify-end">
            <div className="flex items-end gap-1.5 h-full w-full justify-center">
              {g.values.map((v, i) => (
                <div
                  key={i}
                  title={`${g.label} · ${seriesNames[i]}: $${v}k`}
                  className="w-2.5 rounded-t-full transition-all duration-200 hover:opacity-80"
                  style={{
                    height: `${Math.round((v / max) * 100)}%`,
                    backgroundColor: colors[i],
                  }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="flex justify-between gap-4 pt-2.5">
        {groups.map((g) => (
          <div key={g.label} className="flex-1 text-center text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {g.label}
          </div>
        ))}
      </div>
    </div>
  );
}

export function WorldClientsMap({
  highlightedCountries,
  clientsSuffix = 'clients',
  formatCountry = (name: string) => name,
}: {
  highlightedCountries: { name: string; clients: string; x: number; y: number }[];
  clientsSuffix?: string;
  formatCountry?: (name: string) => string;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  return (
    <div className="relative h-56 w-full overflow-hidden rounded-lg bg-slate-50/70 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800">
      <svg
        viewBox="0 0 800 380"
        className="w-full h-full transition-transform duration-200"
        style={{ transform: `scale(${zoom})`, transformOrigin: 'center' }}
      >
        {/* Simplified clean vector continents matching Aurora world map */}
        <g className="fill-slate-200 dark:fill-slate-700/80">
          {/* North America */}
          <path d="M90,65 L230,55 L265,95 L220,145 L180,175 L155,205 L130,190 L110,140 L75,110 Z" />
          {/* Greenland */}
          <path d="M275,28 L345,25 L360,65 L315,85 L280,65 Z" className="fill-blue-400 dark:fill-blue-500" />
          {/* South America */}
          <path d="M195,215 L250,220 L275,260 L255,320 L220,355 L200,315 L185,260 Z" />
          {/* Europe */}
          <path d="M365,65 L445,55 L465,95 L430,130 L375,125 L355,95 Z" />
          {/* Africa */}
          <path d="M365,145 L445,145 L480,195 L460,265 L420,310 L395,275 L385,220 L355,190 Z" />
          {/* Asia */}
          <path d="M460,55 L645,55 L695,105 L665,165 L595,195 L535,190 L485,155 L455,115 Z" />
          {/* Australia */}
          <path d="M615,245 L695,245 L710,295 L665,325 L615,300 Z" />
        </g>

        {/* Highlighted client countries */}
        <path d="M115,105 L195,105 L205,145 L145,155 L115,130 Z" className="fill-blue-500" />
        <path d="M210,235 L255,240 L265,275 L230,295 L210,265 Z" className="fill-blue-500" />
        <path d="M415,155 L445,155 L445,180 L415,180 Z" className="fill-blue-500" />
        <path d="M545,125 L585,125 L580,175 L555,180 L540,150 Z" className="fill-blue-500" />
        <path d="M670,105 L695,100 L692,135 L672,140 Z" className="fill-blue-500" />

        {highlightedCountries.map((c) => (
          <g
            key={c.name}
            className="cursor-pointer"
            onMouseEnter={() => setSelected(`${formatCountry(c.name)}: ${c.clients} ${clientsSuffix}`)}
            onMouseLeave={() => setSelected(null)}
          >
            <circle cx={c.x} cy={c.y} r="7" className="fill-blue-600/25" />
            <circle cx={c.x} cy={c.y} r="3.5" className="fill-blue-600 stroke-white" strokeWidth="1.2" />
          </g>
        ))}
      </svg>

      {selected && (
        <div className="absolute top-2.5 left-3 rounded-md bg-slate-900 text-white px-2.5 py-1 text-xs font-medium shadow">
          {selected}
        </div>
      )}

      <div className="absolute bottom-2.5 left-2.5 flex flex-col border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-md overflow-hidden shadow-xs">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))))}
          aria-label="Zoom in map"
          className="px-2 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border-b border-slate-200 dark:border-slate-700"
        >
          +
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.9, Number((z - 0.15).toFixed(2))))}
          aria-label="Zoom out map"
          className="px-2 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          −
        </button>
      </div>
    </div>
  );
}
