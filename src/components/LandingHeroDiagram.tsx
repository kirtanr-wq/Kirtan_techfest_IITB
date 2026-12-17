import { useState } from 'react';

interface SchematicNode {
  id: string;
  code: string;
  label: string;
  sector: string;
  x: number;
  y: number;
  status: 'OPERATIONAL' | 'DEGRADED' | 'DISRUPTED' | 'CRITICAL';
  note: string;
}

interface SchematicEdge {
  id: string;
  from: string;
  to: string;
  kind: 'normal' | 'stressed' | 'disrupted' | 'backup';
  path: string;
}

const NODES: SchematicNode[] = [
  {
    id: 'E-01',
    code: 'E-01',
    label: 'West Substation',
    sector: 'POWER',
    x: 108,
    y: 120,
    status: 'DISRUPTED',
    note: 'Primary transformer trip · -68% output capacity',
  },
  {
    id: 'W-02',
    code: 'W-02',
    label: 'Water Treatment',
    sector: 'WATER',
    x: 274,
    y: 104,
    status: 'DEGRADED',
    note: 'Running on auxiliary pressure · downstream drop',
  },
  {
    id: 'H-01',
    code: 'H-01',
    label: 'District Hospital',
    sector: 'HEALTH',
    x: 426,
    y: 158,
    status: 'CRITICAL',
    note: 'Dual dependency on W-02 potable supply & E-02 tie',
  },
  {
    id: 'T-01',
    code: 'T-01',
    label: 'Arterial Corridor',
    sector: 'TRANSPORT',
    x: 156,
    y: 266,
    status: 'OPERATIONAL',
    note: 'Clear crew dispatch corridor to West & Central',
  },
  {
    id: 'E-02',
    code: 'E-02',
    label: 'East Grid Tie',
    sector: 'POWER',
    x: 306,
    y: 282,
    status: 'OPERATIONAL',
    note: 'Carrying rerouted reserve load (+24% utilisation)',
  },
  {
    id: 'C-01',
    code: 'C-01',
    label: 'Core Telecom Hub',
    sector: 'TELECOM',
    x: 444,
    y: 286,
    status: 'OPERATIONAL',
    note: 'Telemetry & SCADA routing maintained via E-02',
  },
];

const EDGES: SchematicEdge[] = [
  {
    id: 'e1',
    from: 'E-01',
    to: 'W-02',
    kind: 'disrupted',
    path: 'M 108 120 C 174 88, 214 88, 274 104',
  },
  {
    id: 'e2',
    from: 'W-02',
    to: 'H-01',
    kind: 'stressed',
    path: 'M 274 104 C 338 108, 378 130, 426 158',
  },
  {
    id: 'e3',
    from: 'E-01',
    to: 'T-01',
    kind: 'stressed',
    path: 'M 108 120 C 110 182, 128 220, 156 266',
  },
  {
    id: 'e4',
    from: 'T-01',
    to: 'H-01',
    kind: 'normal',
    path: 'M 156 266 C 266 232, 344 198, 426 158',
  },
  {
    id: 'e5',
    from: 'E-02',
    to: 'H-01',
    kind: 'backup',
    path: 'M 306 282 C 356 236, 392 198, 426 158',
  },
  {
    id: 'e6',
    from: 'E-02',
    to: 'C-01',
    kind: 'normal',
    path: 'M 306 282 C 362 292, 396 292, 444 286',
  },
  {
    id: 'e7',
    from: 'C-01',
    to: 'H-01',
    kind: 'normal',
    path: 'M 444 286 C 454 236, 448 202, 426 158',
  },
];

const STATUS_STYLE: Record<
  SchematicNode['status'],
  { fill: string; stroke: string; badge: string }
> = {
  OPERATIONAL: {
    fill: '#3F7D58',
    stroke: '#3F7D58',
    badge: 'text-[#3F7D58]',
  },
  DEGRADED: {
    fill: '#B57B2E',
    stroke: '#B57B2E',
    badge: 'text-[#B57B2E]',
  },
  CRITICAL: {
    fill: '#C25934',
    stroke: '#C25934',
    badge: 'text-[#C25934]',
  },
  DISRUPTED: {
    fill: '#B34237',
    stroke: '#B34237',
    badge: 'text-[#B34237]',
  },
};

export function LandingHeroDiagram() {
  const [activeId, setActiveId] = useState<string>('E-01');
  const activeNode = NODES.find((n) => n.id === activeId) ?? NODES[0];

  return (
    <div className="border border-[#DCD9CE] bg-[#FFFEFA]">
      {/* Technical frame header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCD9CE] px-4 py-2.5">
        <span className="font-tech text-[10px] tracking-[0.16em] text-[#77796E] uppercase">
          SYSTEM TOPOLOGY · SCHEMATIC VIEW
        </span>
        <span className="font-tech text-[10px] tracking-[0.14em] text-[#B66D50] uppercase">
          FAULT ORIGIN: E-01 → 2 DOWNSTREAM IMPACTS
        </span>
      </div>

      {/* Architectural Grid SVG Canvas */}
      <div className="relative px-3 py-4 sm:px-5">
        <svg
          viewBox="0 0 540 360"
          className="h-auto w-full select-none"
          role="img"
          aria-label="Architectural diagram of interconnected urban power, water, hospital, transport, and telecom infrastructure"
        >
          <defs>
            <pattern
              id="hero-arch-grid"
              width="36"
              height="36"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 36 0 L 0 0 0 36"
                fill="none"
                stroke="#EAE7DC"
                strokeWidth="0.9"
              />
            </pattern>
            <marker
              id="arrow-olive"
              viewBox="0 0 8 8"
              refX="6.5"
              refY="4"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="#777B59" />
            </marker>
            <marker
              id="arrow-disrupted"
              viewBox="0 0 8 8"
              refX="6.5"
              refY="4"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="#B34237" />
            </marker>
            <marker
              id="arrow-amber"
              viewBox="0 0 8 8"
              refX="6.5"
              refY="4"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="#B57B2E" />
            </marker>
          </defs>

          {/* Background Grid */}
          <rect width="540" height="360" fill="url(#hero-arch-grid)" />

          {/* Subtle urban river / topographic contour datum */}
          <path
            d="M 0 212 C 130 198, 225 236, 360 214 C 440 202, 495 212, 540 220"
            fill="none"
            stroke="#DFDDD2"
            strokeWidth="12"
            strokeOpacity="0.45"
          />
          <path
            d="M 0 212 C 130 198, 225 236, 360 214 C 440 202, 495 212, 540 220"
            fill="none"
            stroke="#CFCBC0"
            strokeWidth="1"
            strokeDasharray="3 4"
          />
          <text
            x="22"
            y="200"
            className="font-tech"
            fill="#94968B"
            fontSize="8.5"
            letterSpacing="1.6"
          >
            SECTOR CORRIDOR 02
          </text>

          {/* District coordinate frame ticks */}
          <rect
            x="14"
            y="14"
            width="512"
            height="332"
            fill="none"
            stroke="#DCD9CE"
            strokeWidth="1"
          />

          {/* Directed dependency paths */}
          {EDGES.map((edge) => {
            const isHighlighted =
              edge.from === activeId || edge.to === activeId;
            const strokeColor =
              edge.kind === 'disrupted'
                ? '#B34237'
                : edge.kind === 'stressed'
                ? '#B57B2E'
                : edge.kind === 'backup'
                ? '#2F7A78'
                : '#777B59';
            const markerEnd =
              edge.kind === 'disrupted'
                ? 'url(#arrow-disrupted)'
                : edge.kind === 'stressed'
                ? 'url(#arrow-amber)'
                : 'url(#arrow-olive)';

            return (
              <g key={edge.id}>
                <path
                  d={edge.path}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={isHighlighted ? 1.85 : 1.2}
                  strokeOpacity={isHighlighted ? 0.92 : 0.62}
                  strokeDasharray={
                    edge.kind === 'disrupted' || edge.kind === 'stressed'
                      ? '6 4'
                      : edge.kind === 'backup'
                      ? '3 3'
                      : undefined
                  }
                  className={
                    edge.kind === 'disrupted' || edge.kind === 'stressed'
                      ? 'landing-signal-dash'
                      : undefined
                  }
                  markerEnd={markerEnd}
                />
              </g>
            );
          })}

          {/* Nodes */}
          {NODES.map((node) => {
            const style = STATUS_STYLE[node.status];
            const isSelected = node.id === activeId;

            return (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                onMouseEnter={() => setActiveId(node.id)}
                onClick={() => setActiveId(node.id)}
                className="cursor-pointer"
              >
                {/* Outer architectural target ring */}
                <circle
                  r={isSelected ? 22 : 17}
                  fill="#FFFEFA"
                  fillOpacity={0.94}
                  stroke={isSelected ? '#292D25' : style.stroke}
                  strokeWidth={isSelected ? 1.4 : 1}
                  strokeOpacity={isSelected ? 0.9 : 0.45}
                />
                {node.status === 'DISRUPTED' && (
                  <circle
                    r="27"
                    fill="none"
                    stroke="#B34237"
                    strokeWidth="0.9"
                    strokeDasharray="3 3"
                    strokeOpacity="0.65"
                  />
                )}
                <circle r="5.5" fill={style.fill} />

                {/* Engineering Callout Tag */}
                <g transform="translate(0, 29)">
                  <rect
                    x="-46"
                    y="0"
                    width="92"
                    height="24"
                    fill="#FFFEFA"
                    stroke={isSelected ? '#777B59' : '#DCD9CE'}
                    strokeWidth="0.9"
                  />
                  <text
                    x="0"
                    y="10"
                    textAnchor="middle"
                    fill="#292D25"
                    fontSize="8.5"
                    fontWeight="600"
                    className="font-tech"
                  >
                    {node.code} · {node.sector}
                  </text>
                  <text
                    x="0"
                    y="20"
                    textAnchor="middle"
                    fill="#77796E"
                    fontSize="8"
                  >
                    {node.label}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Live node telemetry summary + restrained legend */}
      <div className="border-t border-[#DCD9CE] bg-[#F9F7F0] px-4 py-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-tech text-[11px] font-medium text-[#292D25]">
                {activeNode.code} · {activeNode.label}
              </span>
              <span
                className={`font-tech text-[10px] tracking-[0.12em] uppercase ${
                  STATUS_STYLE[activeNode.status].badge
                }`}
              >
                [{activeNode.status}]
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#77796E]">{activeNode.note}</p>
          </div>

          <div className="font-tech flex flex-wrap items-center gap-3 text-[10px] tracking-[0.1em] text-[#77796E] uppercase shrink-0">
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
          </div>
        </div>
      </div>
    </div>
  );
}
