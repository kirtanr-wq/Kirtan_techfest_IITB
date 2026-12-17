import { useState } from 'react';
import type { InfraCategory, InfraNode, SimulationResult } from '../../engine/types.ts';
import { computeSectorAvailability } from './landingData.ts';

interface HeroCityTwinProps {
  nodes: InfraNode[];
  edgeCount: number;
  demoSimulation: SimulationResult;
}

interface LandmarkOverlay {
  nodeId: string;
  code: string;
  label: string;
  sectorLabel: string;
  xPct: number;
  yPct: number;
  dxLabel: number;
  dyLabel: number;
}

const CITY_LANDMARKS: LandmarkOverlay[] = [
  {
    nodeId: 'E-01',
    code: 'E-01',
    label: 'North 220kV Substation',
    sectorLabel: 'POWER',
    xPct: 43,
    yPct: 71,
    dxLabel: -10,
    dyLabel: -46,
  },
  {
    nodeId: 'W-01',
    code: 'W-01',
    label: 'Narmada Intake WTP',
    sectorLabel: 'WATER',
    xPct: 68,
    yPct: 81,
    dxLabel: 8,
    dyLabel: -44,
  },
  {
    nodeId: 'T-01',
    code: 'T-01',
    label: 'Riverfront Bridge',
    sectorLabel: 'TRANSPORT',
    xPct: 33,
    yPct: 52,
    dxLabel: -88,
    dyLabel: -34,
  },
  {
    nodeId: 'C-01',
    code: 'C-01',
    label: 'Core Fiber Exchange',
    sectorLabel: 'TELECOM',
    xPct: 38,
    yPct: 24,
    dxLabel: -96,
    dyLabel: 16,
  },
  {
    nodeId: 'H-01',
    code: 'H-01',
    label: 'Civil General Hospital',
    sectorLabel: 'HEALTHCARE',
    xPct: 64,
    yPct: 22,
    dxLabel: -44,
    dyLabel: 30,
  },
  {
    nodeId: 'R-01',
    code: 'R-01',
    label: 'Emergency Command',
    sectorLabel: 'EMERGENCY',
    xPct: 84,
    yPct: 19,
    dxLabel: -96,
    dyLabel: 28,
  },
  {
    nodeId: 'W-02',
    code: 'P-04',
    label: 'Pump Station P-04',
    sectorLabel: 'WATER',
    xPct: 55,
    yPct: 73,
    dxLabel: 14,
    dyLabel: -40,
  },
  {
    nodeId: 'E-02',
    code: 'E-02',
    label: 'Central 132kV Hub',
    sectorLabel: 'POWER',
    xPct: 21,
    yPct: 76,
    dxLabel: -68,
    dyLabel: -42,
  },
];

const DEPENDENCY_LINKS: Array<{
  id: string;
  from: string;
  to: string;
  curve: [number, number];
  kind: 'primary' | 'water' | 'comms' | 'access';
}> = [
  { id: 'L1', from: 'E-01', to: 'W-01', curve: [56, 78], kind: 'primary' },
  { id: 'L2', from: 'E-01', to: 'E-02', curve: [31, 78], kind: 'primary' },
  { id: 'L3', from: 'E-01', to: 'C-01', curve: [39, 47], kind: 'primary' },
  { id: 'L4', from: 'W-01', to: 'W-02', curve: [62, 79], kind: 'water' },
  { id: 'L5', from: 'W-02', to: 'H-01', curve: [63, 48], kind: 'water' },
  { id: 'L6', from: 'E-02', to: 'T-01', curve: [25, 62], kind: 'access' },
  { id: 'L7', from: 'T-01', to: 'H-01', curve: [49, 39], kind: 'access' },
  { id: 'L8', from: 'C-01', to: 'R-01', curve: [61, 14], kind: 'comms' },
  { id: 'L9', from: 'H-01', to: 'R-01', curve: [74, 21], kind: 'comms' },
  { id: 'L10', from: 'E-02', to: 'H-01', curve: [44, 48], kind: 'primary' },
];

const SECTOR_DISPLAY: Array<{ id: InfraCategory; label: string }> = [
  { id: 'electricity', label: 'Power' },
  { id: 'water', label: 'Water' },
  { id: 'healthcare', label: 'Healthcare' },
  { id: 'transport', label: 'Transport' },
  { id: 'communication', label: 'Telecom' },
  { id: 'emergency', label: 'Emergency' },
];

function statusColor(status: string | undefined): string {
  switch (status) {
    case 'FAILED':
      return '#B34237';
    case 'CRITICAL':
      return '#C25934';
    case 'DEGRADED':
      return '#B57B2E';
    default:
      return '#3F7D58';
  }
}

export function HeroCityTwin({
  nodes,
  edgeCount,
  demoSimulation,
}: HeroCityTwinProps) {
  const [selectedId, setSelectedId] = useState<string>('E-01');
  const [imageError, setImageError] = useState(false);

  const demoSnap = demoSimulation.ticks[Math.min(6, demoSimulation.ticks.length - 1)];
  const sectorAvail = computeSectorAvailability(nodes, demoSnap.nodeStates);
  const selectedLandmark =
    CITY_LANDMARKS.find((l) => l.nodeId === selectedId) ?? CITY_LANDMARKS[0];
  const selectedNode = nodes.find((n) => n.id === selectedLandmark.nodeId);
  const selectedLive = demoSnap.nodeStates[selectedLandmark.nodeId];

  const landmarkMap = new Map(CITY_LANDMARKS.map((l) => [l.nodeId, l]));

  return (
    <div className="border border-[#DCD9CE] bg-[#FFFEFA]">
      {/* Architectural Twin Stage Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DCD9CE] bg-[#F9F7F0] px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-3 font-tech text-[11px] tracking-[0.14em] text-[#5E6155] uppercase">
          <span className="font-medium text-[#292D25]">
            NAVAPUR URBAN DIGITAL TWIN
          </span>
          <span aria-hidden="true">·</span>
          <span>ELEVATED ISOMETRIC OVERLAY</span>
        </div>
        <div className="font-tech flex flex-wrap items-center gap-4 text-[10px] tracking-[0.12em] text-[#77796E] uppercase">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full bg-[#3F7D58]" />
            Nominal
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full bg-[#B57B2E]" />
            Degraded
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full bg-[#B34237]" />
            Disrupted
          </span>
          <span>Click any city asset</span>
        </div>
      </div>

      {/* Main Isometric Architectural City Canvas */}
      <div className="relative aspect-[16/9] min-h-[340px] w-full overflow-hidden bg-[#ECE8DB]">
        {!imageError ? (
          <img
            src="/src/assets/images/hero_indian_city_twin_1797501057724.jpg"
            alt="Elevated isometric architectural illustration of Navapur urban infrastructure including electrical substation, water treatment plant, river bridge, telecom tower, hospital campus, and emergency center"
            referrerPolicy="no-referrer"
            onError={() => setImageError(true)}
            className="h-full w-full object-cover object-center"
          />
        ) : (
          <div className="landing-arch-grid flex h-full w-full items-center justify-center bg-[#ECE8DB]">
            <span className="font-tech text-xs tracking-[0.14em] text-[#77796E] uppercase">
              NAVAPUR ARCHITECTURAL TWIN CANVAS
            </span>
          </div>
        )}

        {/* Subtle edge readability scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#292D25]/35 via-transparent to-[#292D25]/10"
        />

        {/* Interactive SVG Dependency Network Overlay */}
        <svg
          viewBox="0 0 1000 562.5"
          className="absolute inset-0 h-full w-full"
          aria-label="Interactive infrastructure dependency overlay on Navapur city twin"
        >
          <defs>
            <marker
              id="city-arrow-olive"
              viewBox="0 0 8 8"
              refX="6"
              refY="4"
              markerWidth="5"
              markerHeight="5"
              orient="auto"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="#292D25" />
            </marker>
            <marker
              id="city-arrow-alert"
              viewBox="0 0 8 8"
              refX="6"
              refY="4"
              markerWidth="5"
              markerHeight="5"
              orient="auto"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="#B34237" />
            </marker>
          </defs>

          {/* Dependency Path Curves */}
          {DEPENDENCY_LINKS.map((link) => {
            const src = landmarkMap.get(link.from);
            const dst = landmarkMap.get(link.to);
            if (!src || !dst) return null;

            const x1 = src.xPct * 10;
            const y1 = src.yPct * 5.625;
            const cx = link.curve[0] * 10;
            const cy = link.curve[1] * 5.625;
            const x2 = dst.xPct * 10;
            const y2 = dst.yPct * 5.625;

            const srcLevel = demoSnap.nodeStates[src.nodeId]?.serviceLevel ?? 1;
            const isDisrupted = srcLevel < 0.45;
            const isStressed = !isDisrupted && srcLevel < 0.85;
            const isFocus =
              link.from === selectedId || link.to === selectedId;

            const stroke = isDisrupted
              ? '#B34237'
              : isStressed
              ? '#B57B2E'
              : '#292D25';

            return (
              <g key={link.id}>
                {/* Soft ivory halo so curves stay legible over city roofs */}
                <path
                  d={`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`}
                  fill="none"
                  stroke="#F5F3EB"
                  strokeWidth={isFocus ? 5 : 3.5}
                  strokeOpacity={0.78}
                />
                <path
                  d={`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={isFocus ? 2.6 : 1.7}
                  strokeOpacity={isFocus ? 0.98 : 0.82}
                  strokeDasharray={isDisrupted || isStressed ? '7 5' : undefined}
                  className={
                    isDisrupted || isStressed ? 'landing-signal-dash' : undefined
                  }
                  markerEnd={
                    isDisrupted
                      ? 'url(#city-arrow-alert)'
                      : 'url(#city-arrow-olive)'
                  }
                />
              </g>
            );
          })}

          {/* Landmark Node Markers & Callouts */}
          {CITY_LANDMARKS.map((lm) => {
            const x = lm.xPct * 10;
            const y = lm.yPct * 5.625;
            const st = demoSnap.nodeStates[lm.nodeId];
            const color = statusColor(st?.status);
            const isSelected = lm.nodeId === selectedId;
            const svcPct = Math.round((st?.serviceLevel ?? 1) * 100);

            return (
              <g
                key={lm.nodeId}
                transform={`translate(${x}, ${y})`}
                onClick={() => setSelectedId(lm.nodeId)}
                onMouseEnter={() => setSelectedId(lm.nodeId)}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={`${lm.code} ${lm.label}, ${svcPct}% service`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedId(lm.nodeId);
                  }
                }}
              >
                <circle
                  r={isSelected ? 19 : 14}
                  fill="#FFFEFA"
                  fillOpacity={0.94}
                  stroke={isSelected ? '#292D25' : color}
                  strokeWidth={isSelected ? 2.4 : 1.6}
                />
                <circle r={6.5} fill={color} />

                {/* Connector stem to technical callout */}
                <line
                  x1={0}
                  y1={0}
                  x2={lm.dxLabel * 0.6}
                  y2={lm.dyLabel * 0.65}
                  stroke="#292D25"
                  strokeWidth={1}
                  strokeOpacity={0.65}
                />

                {/* Technical annotation tag */}
                <g transform={`translate(${lm.dxLabel}, ${lm.dyLabel})`}>
                  <rect
                    x={-2}
                    y={-12}
                    width={124}
                    height={26}
                    fill={isSelected ? '#292D25' : '#FFFEFA'}
                    fillOpacity={0.95}
                    stroke={isSelected ? '#292D25' : '#CFCBC0'}
                    strokeWidth={1}
                  />
                  <text
                    x={5}
                    y={-1}
                    fill={isSelected ? '#F5F3EB' : '#292D25'}
                    fontSize="9"
                    fontWeight="600"
                    className="font-tech"
                  >
                    {lm.code} · {lm.sectorLabel} · {svcPct}%
                  </text>
                  <text
                    x={5}
                    y={10}
                    fill={isSelected ? '#D2D4C8' : '#5E6155'}
                    fontSize="8.5"
                  >
                    {lm.label}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>

        {/* Active Asset Detail Callout (Bottom-Left over canvas on desktop) */}
        <div className="hidden lg:block absolute bottom-4 left-4 z-10 max-w-sm border border-[#DCD9CE] bg-[#FFFEFA]/95 px-4 py-3">
          <div className="font-tech flex items-center gap-2 text-[10px] tracking-[0.12em] text-[#77796E] uppercase">
            <span>SELECTED NODE</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#292D25] font-medium">
              {selectedLandmark.code}
            </span>
            <span aria-hidden="true">·</span>
            <span style={{ color: statusColor(selectedLive?.status) }}>
              {selectedLive?.status ?? 'OPERATIONAL'}
            </span>
          </div>
          <div className="mt-1 text-sm font-medium text-[#292D25]">
            {selectedNode?.name ?? selectedLandmark.label}
          </div>
          <div className="font-tech mt-1 text-[11px] text-[#5E6155] tabular-nums">
            Demo Output:{' '}
            {Math.round(
              (selectedNode?.capacity ?? 100) *
                (selectedLive?.serviceLevel ?? 1)
            )}{' '}
            / {selectedNode?.capacity ?? 100} {selectedNode?.unit ?? 'units'} (
            {Math.round((selectedLive?.serviceLevel ?? 1) * 100)}%)
          </div>
        </div>
      </div>

      {/* Selected Node Inspector (Mobile & Tablet Responsive Band) */}
      <div className="border-t border-[#DCD9CE] bg-[#F9F7F0] px-5 py-3.5 lg:hidden">
        <div className="font-tech flex flex-wrap items-center justify-between gap-2 text-[10px] tracking-[0.12em] text-[#77796E] uppercase">
          <span>
            SELECTED NODE · <strong className="text-[#292D25]">{selectedLandmark.code}</strong>
          </span>
          <span style={{ color: statusColor(selectedLive?.status) }}>
            {selectedLive?.status ?? 'OPERATIONAL'} ·{' '}
            {Math.round((selectedLive?.serviceLevel ?? 1) * 100)}%
          </span>
        </div>
        <div className="mt-1 text-sm font-medium text-[#292D25]">
          {selectedNode?.name ?? selectedLandmark.label}
        </div>
      </div>

      {/* 4 Layered Technical Telemetry Panels Around the City */}
      <div className="grid grid-cols-1 divide-y divide-[#DCD9CE] border-t border-[#DCD9CE] bg-[#FFFEFA] sm:grid-cols-2 sm:divide-x lg:grid-cols-4 lg:divide-y-0">
        {/* PANEL 1 */}
        <div className="p-5">
          <div className="font-tech text-[10px] tracking-[0.16em] text-[#77796E] uppercase">
            PANEL 01 · CITY NETWORK
          </div>
          <div className="font-editorial mt-2 text-lg font-medium text-[#292D25] tabular-nums">
            {nodes.length} infrastructure nodes
          </div>
          <div className="font-tech mt-1 text-xs text-[#5E6155] tabular-nums">
            {edgeCount} dependency connections
          </div>
        </div>

        {/* PANEL 2 */}
        <div className="p-5">
          <div className="font-tech text-[10px] tracking-[0.16em] text-[#77796E] uppercase">
            PANEL 02 · ACTIVE SCENARIO
          </div>
          <div className="font-editorial mt-2 text-lg font-medium text-[#292D25]">
            Grid disruption
          </div>
          <div className="font-tech mt-1 text-xs text-[#B66D50]">
            E-01 220kV Substation trip · Illustrative demo
          </div>
        </div>

        {/* PANEL 3 */}
        <div className="p-5">
          <div className="font-tech text-[10px] tracking-[0.16em] text-[#77796E] uppercase">
            PANEL 03 · SYSTEM CONDITION
          </div>
          <div className="font-editorial mt-2 text-lg font-medium text-[#292D25] tabular-nums">
            {demoSnap.essentialServiceAvailability.toFixed(1)}% availability
          </div>
          <div className="font-tech mt-1 text-xs text-[#5E6155] tabular-nums">
            Demonstration simulation status · T+6 tick ({demoSnap.counts.OPERATIONAL}/{nodes.length} nominal)
          </div>
        </div>

        {/* PANEL 4 */}
        <div className="p-5">
          <div className="font-tech text-[10px] tracking-[0.16em] text-[#77796E] uppercase">
            PANEL 04 · AFFECTED SECTORS
          </div>
          <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 font-tech text-xs tabular-nums">
            {SECTOR_DISPLAY.map((s) => {
              const val = sectorAvail[s.id];
              return (
                <div key={s.id} className="flex items-center justify-between">
                  <span className="text-[#5E6155]">{s.label}</span>
                  <span
                    className={
                      val < 60
                        ? 'font-medium text-[#B34237]'
                        : val < 90
                        ? 'font-medium text-[#B57B2E]'
                        : 'text-[#3F7D58]'
                    }
                  >
                    {val.toFixed(0)}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
