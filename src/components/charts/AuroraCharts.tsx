import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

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

export interface WorldClientPoint {
  name: string;
  clients: string;
  lat: number;
  lng: number;
  x?: number;
  y?: number;
}

function formatGpsCoord(lat: number, lng: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lng).toFixed(4)}° ${lngDir}`;
}

export function WorldClientsMap({
  highlightedCountries,
  clientsSuffix = 'clients',
  formatCountry = (name: string) => name,
  isDark = false,
  selectedCountryName = null,
  onSelectCountry,
  labels,
}: {
  highlightedCountries: WorldClientPoint[];
  clientsSuffix?: string;
  formatCountry?: (name: string) => string;
  isDark?: boolean;
  selectedCountryName?: string | null;
  onSelectCountry?: (name: string | null) => void;
  labels?: {
    street: string;
    satellite: string;
    reset: string;
    locate: string;
    gpsUnavailable: string;
  };
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.CircleMarker | null>(null);

  const [layerMode, setLayerMode] = useState<'street' | 'satellite'>('street');
  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lng: number }>({ lat: 18.0, lng: 15.0 });
  const [activePoint, setActivePoint] = useState<WorldClientPoint | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  const copy = labels || {
    street: 'GPS Map',
    satellite: 'Satellite',
    reset: 'Global View',
    locate: 'My GPS',
    gpsUnavailable: 'GPS unavailable',
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [20, 12],
      zoom: 2,
      minZoom: 1,
      maxZoom: 18,
      worldCopyJump: true,
      zoomControl: false,
      attributionControl: true,
    });

    map.attributionControl.setPrefix(false);

    const markersGroup = L.layerGroup().addTo(map);
    markersLayerRef.current = markersGroup;
    mapRef.current = map;

    map.on('mousemove', (ev: L.LeafletMouseEvent) => {
      setCursorCoords({ lat: ev.latlng.lat, lng: ev.latlng.lng });
    });

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(el);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markersLayerRef.current = null;
      userMarkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    const url =
      layerMode === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

    const attribution =
      layerMode === 'satellite'
        ? 'Esri World Imagery'
        : '&copy; OpenStreetMap contributors';

    const layer = L.tileLayer(url, {
      attribution,
      maxZoom: 18,
    }).addTo(map);

    const tilePane = map.getPane('tilePane');
    if (tilePane) {
      tilePane.style.filter =
        layerMode === 'street' && isDark
          ? 'invert(100%) hue-rotate(180deg) brightness(92%) contrast(90%)'
          : '';
    }

    tileLayerRef.current = layer;
  }, [layerMode, isDark]);

  useEffect(() => {
    const map = mapRef.current;
    const group = markersLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();

    for (const c of highlightedCountries) {
      const isSelected = selectedCountryName === c.name || activePoint?.name === c.name;

      L.circleMarker([c.lat, c.lng], {
        radius: isSelected ? 14 : 10,
        color: '#2563EB',
        weight: 1.5,
        opacity: 0.45,
        fillColor: '#3B82F6',
        fillOpacity: 0.2,
      }).addTo(group);

      const pin = L.circleMarker([c.lat, c.lng], {
        radius: isSelected ? 6.5 : 5,
        color: '#FFFFFF',
        weight: 2,
        fillColor: isSelected ? '#10B981' : '#2563EB',
        fillOpacity: 1,
      }).addTo(group);

      pin.on('click', () => {
        setActivePoint(c);
        setCursorCoords({ lat: c.lat, lng: c.lng });
        onSelectCountry?.(c.name);
        map.flyTo([c.lat, c.lng], Math.max(map.getZoom(), 4), { duration: 0.7 });
      });

      pin.on('mouseover', () => {
        setActivePoint(c);
        setCursorCoords({ lat: c.lat, lng: c.lng });
      });
    }
  }, [highlightedCountries, selectedCountryName, activePoint?.name, onSelectCountry]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedCountryName) return;
    const match = highlightedCountries.find((c) => c.name === selectedCountryName);
    if (match) {
      setActivePoint(match);
      setCursorCoords({ lat: match.lat, lng: match.lng });
      map.flyTo([match.lat, match.lng], Math.max(map.getZoom(), 4), { duration: 0.7 });
    }
  }, [selectedCountryName, highlightedCountries]);

  const handleZoomIn = () => {
    mapRef.current?.zoomIn();
  };

  const handleZoomOut = () => {
    mapRef.current?.zoomOut();
  };

  const handleResetView = () => {
    setActivePoint(null);
    onSelectCountry?.(null);
    mapRef.current?.flyTo([20, 12], 2, { duration: 0.7 });
  };

  const handleLocateMe = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus(copy.gpsUnavailable);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const map = mapRef.current;
        if (!map) return;
        setGpsStatus(null);
        setCursorCoords({ lat: latitude, lng: longitude });
        if (userMarkerRef.current) {
          map.removeLayer(userMarkerRef.current);
        }
        userMarkerRef.current = L.circleMarker([latitude, longitude], {
          radius: 7,
          color: '#FFFFFF',
          weight: 2,
          fillColor: '#10B981',
          fillOpacity: 1,
        }).addTo(map);
        map.flyTo([latitude, longitude], 11, { duration: 0.9 });
      },
      () => {
        setGpsStatus(copy.gpsUnavailable);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  return (
    <div className="relative h-72 sm:h-80 w-full overflow-hidden rounded-xl bg-sky-50 dark:bg-slate-900 border border-[var(--aurora-border)]">
      <div ref={containerRef} className="w-full h-full z-0" aria-label="Interactive global GPS map" />

      {/* Top Left: Selected Hub / Live GPS Readout */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 z-[400] flex flex-col gap-1.5 max-w-[75%]">
        <div className="rounded-lg bg-slate-900/90 text-white px-2.5 py-1.5 text-[11px] font-mono-num shadow-sm backdrop-blur-xs flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
          <span className="truncate">GPS: {formatGpsCoord(cursorCoords.lat, cursorCoords.lng)}</span>
        </div>
        {activePoint && (
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-2.5 py-1.5 text-xs shadow-sm backdrop-blur-xs">
            <div className="font-bold text-slate-900 dark:text-white">
              {formatCountry(activePoint.name)} · {activePoint.clients} {clientsSuffix}
            </div>
            <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
              {formatGpsCoord(activePoint.lat, activePoint.lng)}
            </div>
          </div>
        )}
        {gpsStatus && (
          <div className="rounded-md bg-amber-900/90 text-amber-100 px-2.5 py-1 text-[11px] font-medium shadow">
            {gpsStatus}
          </div>
        )}
      </div>

      {/* Top Right: Map / Satellite + My GPS + Reset Controls */}
      <div className="absolute top-2.5 right-2.5 z-[400] flex flex-wrap items-center justify-end gap-1.5">
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 p-0.5 shadow-xs">
          <button
            type="button"
            onClick={() => setLayerMode('street')}
            className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
              layerMode === 'street'
                ? 'bg-[var(--aurora-primary)] text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {copy.street}
          </button>
          <button
            type="button"
            onClick={() => setLayerMode('satellite')}
            className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
              layerMode === 'satellite'
                ? 'bg-[var(--aurora-primary)] text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {copy.satellite}
          </button>
        </div>

        <button
          type="button"
          onClick={handleLocateMe}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shadow-xs"
        >
          {copy.locate}
        </button>

        <button
          type="button"
          onClick={handleResetView}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shadow-xs"
        >
          {copy.reset}
        </button>
      </div>

      {/* Bottom Left: Zoom Controls */}
      <div className="absolute bottom-2.5 left-2.5 z-[400] flex flex-col border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 rounded-lg overflow-hidden shadow-xs">
        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Zoom in map"
          className="px-2.5 py-1 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border-b border-slate-200 dark:border-slate-700"
        >
          +
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Zoom out map"
          className="px-2.5 py-1 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          −
        </button>
      </div>
    </div>
  );
}
