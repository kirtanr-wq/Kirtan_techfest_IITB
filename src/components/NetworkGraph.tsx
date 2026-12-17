import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Activity,
  Droplets,
  Flame,
  HeartPulse,
  LayoutGrid,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Radio,
  RotateCcw,
  Route,
  Scan,
  Zap,
} from 'lucide-react';
import {
  CLUSTER_ZONES,
  NODE_CARD_HEIGHT,
  NODE_CARD_WIDTH,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  computeLayeredClusterLayout,
  computeRoutedEdgeCurve,
  formatShortInfraName,
  traceNodeDependencies,
  type FailureImpactPreview,
  type NodeBox,
} from '../engine/graphLayout.ts';
import type {
  EdgeOperationalState,
  EdgeTickState,
  InfraCategory,
  InfraEdge,
  InfraNode,
  NodeStatus,
  NodeTickState,
} from '../engine/types.ts';

export type HealthOverlayMode =
  | 'status'
  | 'capacity'
  | 'criticality'
  | 'stress'
  | 'impact'
  | 'availability';

export type DependencyFilterMode = 'all' | 'upstream' | 'downstream' | 'critical';

interface NetworkGraphProps {
  nodes: InfraNode[];
  edges: InfraEdge[];
  tickNodeStates?: Record<string, NodeTickState>;
  tickEdgeStates?: Record<string, EdgeTickState>;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  activeGeneratorNodeIds?: string[];
  repairingNodeIds?: string[];
  originFaultNodeIds?: string[];
  visibleCategories: Set<InfraCategory>;
  overlayMode: HealthOverlayMode;
  dependencyFilter: DependencyFilterMode;
  onChangeDependencyFilter: (mode: DependencyFilterMode) => void;
  criticalityScores?: Record<string, number>;
  previewImpact?: FailureImpactPreview | null;
  focusRequest?: { nodeId: string; nonce: number } | null;
}

const STATUS_COLORS: Record<
  NodeStatus,
  { stroke: string; fill: string; text: string; shortLabel: string }
> = {
  OPERATIONAL: {
    stroke: '#10b981',
    fill: '#0c201c',
    text: '#34d399',
    shortLabel: 'OK',
  },
  DEGRADED: {
    stroke: '#f59e0b',
    fill: '#241b0c',
    text: '#fbbf24',
    shortLabel: 'DEG',
  },
  CRITICAL: {
    stroke: '#f97316',
    fill: '#2b150a',
    text: '#fb923c',
    shortLabel: 'CRIT',
  },
  FAILED: {
    stroke: '#ef4444',
    fill: '#2a0f14',
    text: '#f87171',
    shortLabel: 'FAIL',
  },
  RECOVERING: {
    stroke: '#06b6d4',
    fill: '#0b222e',
    text: '#22d3ee',
    shortLabel: 'REC',
  },
};

const CLUSTER_ACCENT: Record<InfraCategory, string> = {
  electricity: '#f59e0b',
  water: '#38bdf8',
  healthcare: '#34d399',
  transport: '#94a3b8',
  communication: '#a78bfa',
  emergency: '#fb7185',
};

function CategoryIcon({ category }: { category: InfraCategory }) {
  const cls = 'w-3.5 h-3.5 shrink-0';
  switch (category) {
    case 'electricity':
      return <Zap className={cls} />;
    case 'water':
      return <Droplets className={cls} />;
    case 'healthcare':
      return <HeartPulse className={cls} />;
    case 'transport':
      return <Route className={cls} />;
    case 'communication':
      return <Radio className={cls} />;
    case 'emergency':
      return <Flame className={cls} />;
    default:
      return <Activity className={cls} />;
  }
}

export const NetworkGraph: React.FC<NetworkGraphProps> = ({
  nodes,
  edges,
  tickNodeStates,
  tickEdgeStates,
  selectedNodeId,
  onSelectNode,
  activeGeneratorNodeIds = [],
  repairingNodeIds = [],
  originFaultNodeIds = [],
  visibleCategories,
  overlayMode,
  dependencyFilter,
  onChangeDependencyFilter,
  criticalityScores,
  previewImpact,
  focusRequest,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const defaultPositions = useMemo(
    () => computeLayeredClusterLayout(nodes, edges),
    [nodes, edges]
  );

  const [manualPositions, setManualPositions] = useState<
    Record<string, { x: number; y: number }>
  >({});
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const [viewport, setViewport] = useState<{ x: number; y: number; scale: number }>({
    x: 14,
    y: 14,
    scale: 0.65,
  });
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({
    w: 840,
    h: 560,
  });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showMinimap, setShowMinimap] = useState(true);
  const userAdjustedViewportRef = useRef(false);

  const dragRef = useRef<{
    type: 'pan' | 'node';
    nodeId?: string;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);

  const getNodePos = useCallback(
    (id: string) =>
      manualPositions[id] ?? defaultPositions[id] ?? { x: 400, y: 300 },
    [manualPositions, defaultPositions]
  );

  useEffect(() => {
    const el = svgRef.current ?? containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCanvasSize({ w: rect.width, h: rect.height });
      }
    };
    updateSize();
    const obs = new ResizeObserver(updateSize);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const fitToScreen = useCallback(() => {
    const el = svgRef.current;
    const rect = el?.getBoundingClientRect();
    const w = rect?.width || canvasSize.w;
    const h = rect?.height || canvasSize.h;
    const pad = 12;
    const topClearance = 40;
    const bottomClearance = 92;
    const availW = Math.max(240, w - pad * 2);
    const availH = Math.max(220, h - topClearance - bottomClearance);
    const scale = Math.min(availW / WORLD_WIDTH, availH / WORLD_HEIGHT);
    const clampedScale = Math.max(0.42, Math.min(1.25, scale));
    const offsetX = (w - WORLD_WIDTH * clampedScale) / 2;
    const offsetY = topClearance + Math.max(0, (availH - WORLD_HEIGHT * clampedScale) / 2);
    userAdjustedViewportRef.current = false;
    setViewport({ x: offsetX, y: offsetY, scale: clampedScale });
  }, [canvasSize.h, canvasSize.w]);

  useEffect(() => {
    if (userAdjustedViewportRef.current) return;
    const id = window.requestAnimationFrame(() => fitToScreen());
    return () => window.cancelAnimationFrame(id);
  }, [fitToScreen]);

  useEffect(() => {
    if (!focusRequest) return;
    const pos = getNodePos(focusRequest.nodeId);
    const targetScale = Math.max(0.92, Math.min(1.25, viewport.scale));
    const cx = canvasSize.w / 2 - pos.x * targetScale;
    const cy = canvasSize.h / 2 - pos.y * targetScale;
    userAdjustedViewportRef.current = true;
    setViewport({ x: cx, y: cy, scale: targetScale });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest?.nonce]);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    if (!isFullscreen) {
      if (el.requestFullscreen) {
        try {
          await el.requestFullscreen();
          setIsFullscreen(true);
          return;
        } catch {
          // Fallback to CSS fullscreen mode if iframe blocks native fullscreen
        }
      }
      setIsFullscreen(true);
    } else {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen().catch(() => {});
      }
      setIsFullscreen(false);
    }
  };

  const zoomAt = useCallback(
    (factor: number, clientX?: number, clientY?: number) => {
      const rect = svgRef.current?.getBoundingClientRect();
      const pivotX =
        clientX !== undefined && rect ? clientX - rect.left : canvasSize.w / 2;
      const pivotY =
        clientY !== undefined && rect ? clientY - rect.top : canvasSize.h / 2;

      userAdjustedViewportRef.current = true;
      setViewport((prev) => {
        const nextScale = Math.max(0.38, Math.min(2.0, prev.scale * factor));
        const ratio = nextScale / prev.scale;
        return {
          scale: nextScale,
          x: pivotX - (pivotX - prev.x) * ratio,
          y: pivotY - (pivotY - prev.y) * ratio,
        };
      });
    },
    [canvasSize.h, canvasSize.w]
  );

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    zoomAt(factor, e.clientX, e.clientY);
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    dragRef.current = {
      type: 'pan',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: viewport.x,
      startY: viewport.y,
      moved: false,
    };
  };

  const handleNodeMouseDown = (e: React.MouseEvent, nodeId: string) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    const pos = getNodePos(nodeId);
    dragRef.current = {
      type: 'node',
      nodeId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: pos.x,
      startY: pos.y,
      moved: false,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.startClientX;
    const dy = e.clientY - d.startClientY;
    if (Math.hypot(dx, dy) > 3) d.moved = true;

    if (d.type === 'pan') {
      userAdjustedViewportRef.current = true;
      setViewport((prev) => ({
        ...prev,
        x: d.startX + dx,
        y: d.startY + dy,
      }));
    } else if (d.type === 'node' && d.nodeId) {
      const nextX = Math.max(
        NODE_CARD_WIDTH / 2 + 12,
        Math.min(WORLD_WIDTH - NODE_CARD_WIDTH / 2 - 12, d.startX + dx / viewport.scale)
      );
      const nextY = Math.max(
        NODE_CARD_HEIGHT / 2 + 12,
        Math.min(WORLD_HEIGHT - NODE_CARD_HEIGHT / 2 - 12, d.startY + dy / viewport.scale)
      );
      setManualPositions((prev) => ({
        ...prev,
        [d.nodeId!]: { x: Math.round(nextX), y: Math.round(nextY) },
      }));
    }
  };

  const handleMouseUp = () => {
    const d = dragRef.current;
    if (d && d.type === 'node' && d.nodeId && !d.moved) {
      onSelectNode(d.nodeId);
    }
    dragRef.current = null;
  };

  const focusNodeId = selectedNodeId;

  const criticalEdgeIdSet = useMemo(() => {
    const set = new Set<string>();
    for (const edge of edges) {
      const st = tickEdgeStates?.[edge.id];
      if (st ? st.isCriticalPath : edge.critical) {
        set.add(edge.id);
      }
    }
    return set;
  }, [edges, tickEdgeStates]);

  const traced = useMemo(
    () => traceNodeDependencies(focusNodeId, edges, criticalEdgeIdSet),
    [focusNodeId, edges, criticalEdgeIdSet]
  );

  const previewAffectedSet = useMemo(() => {
    if (!previewImpact) return new Set<string>();
    return new Set([
      previewImpact.targetNodeId,
      ...previewImpact.directlyAffectedNodes.map((n) => n.id),
      ...previewImpact.indirectlyAffectedNodes.map((n) => n.id),
    ]);
  }, [previewImpact]);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const allNodeBoxes: NodeBox[] = useMemo(
    () =>
      nodes
        .filter((n) => visibleCategories.has(n.category))
        .map((n) => {
          const pos = getNodePos(n.id);
          return {
            id: n.id,
            x: pos.x,
            y: pos.y,
            width: NODE_CARD_WIDTH,
            height: NODE_CARD_HEIGHT,
          };
        }),
    [nodes, visibleCategories, getNodePos]
  );

  // Group undirected node pairs so parallel/reciprocal edges spread cleanly apart
  const edgePairGroups = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const e of edges) {
      const key =
        e.sourceId < e.targetId
          ? `${e.sourceId}::${e.targetId}`
          : `${e.targetId}::${e.sourceId}`;
      const list = groups.get(key) ?? [];
      list.push(e.id);
      groups.set(key, list);
    }
    return groups;
  }, [edges]);

  // Decide edge visibility & styling strictly from simulation-calculated EdgeTickState
  const getEdgeVisual = useCallback(
    (edge: InfraEdge) => {
      const src = nodeMap.get(edge.sourceId);
      const dst = nodeMap.get(edge.targetId);
      if (!src || !dst) return null;

      const categoryVisible =
        visibleCategories.has(src.category) && visibleCategories.has(dst.category);
      if (!categoryVisible) return null;

      const edgeState = tickEdgeStates?.[edge.id];
      const isCriticalPath = edgeState
        ? edgeState.isCriticalPath
        : edge.critical;

      const isUpstream = traced.upstreamEdgeIds.has(edge.id);
      const isDirectDown = traced.directDownstreamEdgeIds.has(edge.id);
      const isIndirectDown = traced.indirectDownstreamEdgeIds.has(edge.id);
      const isSelectedCriticalPath = traced.criticalPathEdgeIds.has(edge.id);

      // Strictly filter out non-matching edges when a dependency filter tab is active
      if (dependencyFilter === 'upstream' && !isUpstream) return null;
      if (dependencyFilter === 'downstream' && !isDirectDown && !isIndirectDown)
        return null;
      if (
        dependencyFilter === 'critical' &&
        !(focusNodeId ? isSelectedCriticalPath : isCriticalPath)
      ) {
        return null;
      }

      const srcState = tickNodeStates?.[src.id];
      const srcLevel = srcState?.serviceLevel ?? src.serviceLevel;
      const srcStatus: NodeStatus = srcState?.status ?? src.status;
      const isConnected = isUpstream || isDirectDown || isIndirectDown;

      const operationalState: EdgeOperationalState = edgeState
        ? edgeState.operationalState
        : srcStatus === 'FAILED' || srcLevel <= src.failureThreshold
        ? 'FAILED'
        : srcStatus === 'RECOVERING'
        ? 'RECOVERING'
        : srcLevel < src.degradedThreshold
        ? 'STRESSED'
        : 'NORMAL';

      let stroke = isCriticalPath ? '#22d3ee' : '#64748b';
      let dashArray: string | undefined;
      let animatedFlow = false;
      let markerId = isCriticalPath ? 'arrow-critical' : 'arrow-normal';
      let isAbnormalState = false;

      if (operationalState === 'FAILED') {
        stroke = '#ef4444';
        dashArray = undefined;
        animatedFlow = false;
        markerId = 'arrow-failed';
        isAbnormalState = true;
      } else if (operationalState === 'RECOVERING') {
        stroke = '#06b6d4';
        dashArray = '6 4';
        animatedFlow = true;
        markerId = 'arrow-recovering';
        isAbnormalState = true;
      } else if (operationalState === 'STRESSED') {
        stroke = '#f59e0b';
        dashArray = '5 4';
        animatedFlow = false;
        markerId = 'arrow-stressed';
        isAbnormalState = true;
      }

      if (
        previewImpact &&
        previewAffectedSet.has(edge.sourceId) &&
        previewAffectedSet.has(edge.targetId)
      ) {
        stroke = '#f97316';
        dashArray = '6 4';
        animatedFlow = true;
        markerId = 'arrow-stressed';
        isAbnormalState = true;
      }

      // Connections remain continuously visible regardless of hover or selection.
      let opacity = isCriticalPath ? 0.78 : 0.56;
      if (isAbnormalState || (focusNodeId && isConnected) || dependencyFilter !== 'all') {
        opacity = 0.94;
      } else if (overlayMode === 'stress') {
        opacity = operationalState !== 'NORMAL' ? 0.94 : 0.42;
      }

      const strokeWidth = isConnected
        ? isCriticalPath
          ? 2.5
          : 2.0
        : isAbnormalState
        ? 1.9
        : isCriticalPath
        ? 1.8
        : 1.25;

      return {
        src,
        dst,
        stroke,
        dashArray,
        animatedFlow,
        markerId,
        opacity,
        strokeWidth,
        isCriticalPath,
        showCriticalUnderlay: isCriticalPath && operationalState !== 'NORMAL',
        isHighlighted: isConnected || isAbnormalState,
      };
    },
    [
      nodeMap,
      tickEdgeStates,
      tickNodeStates,
      traced,
      dependencyFilter,
      focusNodeId,
      visibleCategories,
      previewImpact,
      previewAffectedSet,
      overlayMode,
    ]
  );

  // Order edges so non-highlighted edges draw underneath highlighted/animated edges
  const renderedEdges = useMemo(() => {
    const items: Array<{
      edge: InfraEdge;
      vis: NonNullable<ReturnType<typeof getEdgeVisual>>;
    }> = [];
    for (const edge of edges) {
      const vis = getEdgeVisual(edge);
      if (vis) items.push({ edge, vis });
    }
    items.sort((a, b) => {
      const rankA = a.vis.isHighlighted ? 2 : a.vis.isCriticalPath ? 1 : 0;
      const rankB = b.vis.isHighlighted ? 2 : b.vis.isCriticalPath ? 1 : 0;
      return rankA - rankB;
    });
    return items;
  }, [edges, getEdgeVisual]);

  const handleMinimapNav = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / rect.width) * WORLD_WIDTH;
    const clickY = ((e.clientY - rect.top) / rect.height) * WORLD_HEIGHT;
    userAdjustedViewportRef.current = true;
    setViewport((prev) => ({
      ...prev,
      x: canvasSize.w / 2 - clickX * prev.scale,
      y: canvasSize.h / 2 - clickY * prev.scale,
    }));
  };

  const viewWorldX = Math.max(0, -viewport.x / viewport.scale);
  const viewWorldY = Math.max(0, -viewport.y / viewport.scale);
  const viewWorldW = Math.min(WORLD_WIDTH, canvasSize.w / viewport.scale);
  const viewWorldH = Math.min(WORLD_HEIGHT, canvasSize.h / viewport.scale);

  const isCompactZoom = viewport.scale < 0.42;
  const isDetailedZoom = viewport.scale > 1.05;

  return (
    <div
      ref={containerRef}
      className={`relative flex flex-col overflow-hidden rounded border border-slate-800 bg-[#070C14] w-full min-w-0 ${
        isFullscreen
          ? 'fixed inset-0 z-50 h-screen w-screen rounded-none'
          : 'h-[520px] lg:h-full'
      }`}
    >
      {/* Main Interactive Pan/Zoom SVG Canvas */}
      <div className="relative flex-1 overflow-hidden">
        {/* Top-Left Graph Controls Overlay: Zoom In, Zoom Out, Fit to Screen + Dependency Filters */}
        <div className="absolute left-2.5 top-2.5 z-20 flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1 rounded border border-slate-800 bg-[#0B121E]/95 p-0.5 backdrop-blur-sm">
            <button
              type="button"
              onClick={() => zoomAt(1.18)}
              className="rounded p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
              title="Zoom in"
              aria-label="Zoom in"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => zoomAt(0.85)}
              className="rounded p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
              title="Zoom out"
              aria-label="Zoom out"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={fitToScreen}
              className="flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-slate-300 hover:bg-slate-800 hover:text-white whitespace-nowrap"
              title="Fit entire network to screen"
            >
              <Scan className="h-3 w-3" />
              Fit
            </button>
            <span className="px-1.5 font-mono text-[10px] text-slate-400 tabular-nums border-l border-slate-800">
              {Math.round(viewport.scale * 100)}%
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-0.5 rounded border border-slate-800 bg-[#0B121E]/95 p-0.5 text-[11px] backdrop-blur-sm">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'upstream', label: 'Upstream' },
                { id: 'downstream', label: 'Downstream' },
                { id: 'critical', label: 'Critical Path' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeDependencyFilter(tab.id)}
                className={`rounded px-2 py-0.5 font-medium whitespace-nowrap transition-colors ${
                  dependencyFilter === tab.id
                    ? 'bg-cyan-950/70 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {Object.keys(manualPositions).length > 0 && (
            <button
              type="button"
              onClick={() => setManualPositions({})}
              className="flex items-center gap-1 rounded border border-slate-800 bg-[#0B121E]/95 px-2 py-1 text-[11px] font-medium text-amber-300 hover:border-amber-500/50 whitespace-nowrap"
              title="Reset manual node arrangement back to layered clusters"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>

        {/* Top-Right Minimap Toggle & Fullscreen */}
        <div className="absolute right-2.5 top-2.5 z-20 flex items-center gap-1.5">
          <span className="hidden md:inline rounded border border-slate-800 bg-[#0B121E]/90 px-2 py-1 font-mono text-[10px] text-slate-400 tabular-nums">
            {renderedEdges.length} edges
          </span>
          <button
            type="button"
            onClick={() => setShowMinimap((m) => !m)}
            className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium whitespace-nowrap backdrop-blur-sm ${
              showMinimap
                ? 'border-cyan-500/50 bg-cyan-950/40 text-cyan-300'
                : 'border-slate-800 bg-[#0B121E]/95 text-slate-300 hover:text-white'
            }`}
            title="Toggle Minimap"
          >
            <MapIcon className="h-3.5 w-3.5" />
            Minimap
          </button>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="rounded border border-slate-800 bg-[#0B121E]/95 p-1.5 text-slate-300 hover:border-cyan-500/50 hover:text-white backdrop-blur-sm"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Canvas'}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Canvas'}
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        <svg
          ref={svgRef}
          onWheel={handleWheel}
          onMouseDown={handleCanvasMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          className="h-full w-full cursor-grab active:cursor-grabbing select-none"
          role="img"
          aria-label="Navapur Layered Infrastructure Digital Twin"
        >
          <defs>
            <pattern
              id="twin-engineering-grid"
              width="40"
              height="40"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="rgba(148, 163, 184, 0.05)"
                strokeWidth="1"
              />
            </pattern>
            {(
              [
                ['normal', '#64748b'],
                ['critical', '#22d3ee'],
                ['stressed', '#f59e0b'],
                ['failed', '#ef4444'],
                ['recovering', '#06b6d4'],
              ] as const
            ).map(([id, color]) => (
              <marker
                key={id}
                id={`arrow-${id}`}
                viewBox="0 0 10 10"
                refX="8.5"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={color} />
              </marker>
            ))}
          </defs>

          {/* Near-Black Subtle Engineering Grid Background */}
          <rect width="100%" height="100%" fill="#070C14" />
          <rect width="100%" height="100%" fill="url(#twin-engineering-grid)" />

          {/* World Transform Group */}
          <g
            transform={`translate(${viewport.x}, ${viewport.y}) scale(${viewport.scale})`}
          >
            {/* Six Clearly Defined Sector Cluster Containers */}
            {CLUSTER_ZONES.map((zone) => {
              const hidden = !visibleCategories.has(zone.category);
              const sectorNodes = nodes.filter((n) => n.category === zone.category);
              const healthyCount = sectorNodes.filter((n) => {
                const st = tickNodeStates?.[n.id]?.status ?? n.status;
                return st === 'OPERATIONAL';
              }).length;

              return (
                <g
                  key={zone.category}
                  style={{ opacity: hidden ? 0.14 : 1, transition: 'opacity 160ms' }}
                >
                  <rect
                    x={zone.x}
                    y={zone.y}
                    width={zone.width}
                    height={zone.height}
                    rx={12}
                    fill="rgba(13, 21, 34, 0.64)"
                    stroke="rgba(148, 163, 184, 0.18)"
                    strokeWidth={1.3}
                  />
                  {/* Subtle Top Header Divider inside Cluster */}
                  <line
                    x1={zone.x + 12}
                    y1={zone.y + 32}
                    x2={zone.x + zone.width - 12}
                    y2={zone.y + 32}
                    stroke="rgba(148, 163, 184, 0.10)"
                    strokeWidth={1}
                  />
                  <circle
                    cx={zone.x + 18}
                    cy={zone.y + 18}
                    r={3.5}
                    fill={CLUSTER_ACCENT[zone.category]}
                  />
                  <text
                    x={zone.x + 28}
                    y={zone.y + 21.5}
                    fill={CLUSTER_ACCENT[zone.category]}
                    fontSize="11.5"
                    fontWeight="700"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                    letterSpacing="0.06em"
                  >
                    {zone.title}
                  </text>
                  <text
                    x={zone.x + zone.width - 14}
                    y={zone.y + 21}
                    textAnchor="end"
                    fill="#64748b"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                  >
                    {healthyCount}/{sectorNodes.length} NOMINAL
                  </text>
                </g>
              );
            })}

            {/* Routed Curved Dependency Edges (strictly behind node cards) */}
            <g>
              {renderedEdges.map(({ edge, vis }) => {
                const p1 = getNodePos(edge.sourceId);
                const p2 = getNodePos(edge.targetId);
                const pairKey =
                  edge.sourceId < edge.targetId
                    ? `${edge.sourceId}::${edge.targetId}`
                    : `${edge.targetId}::${edge.sourceId}`;
                const group = edgePairGroups.get(pairKey) ?? [edge.id];
                const pairIdx = Math.max(0, group.indexOf(edge.id));

                const { pathD } = computeRoutedEdgeCurve(
                  edge,
                  p1,
                  p2,
                  vis.src.category,
                  vis.dst.category,
                  allNodeBoxes,
                  pairIdx,
                  group.length
                );

                return (
                  <g key={edge.id}>
                    {vis.showCriticalUnderlay && (
                      <path
                        d={pathD}
                        fill="none"
                        stroke="#22d3ee"
                        strokeWidth={vis.strokeWidth + 2.8}
                        strokeOpacity={0.28}
                      />
                    )}
                    <path
                      d={pathD}
                      fill="none"
                      stroke={vis.stroke}
                      strokeWidth={vis.strokeWidth}
                      strokeOpacity={vis.opacity}
                      strokeDasharray={vis.dashArray}
                      className={vis.animatedFlow ? 'edge-flow-active' : undefined}
                      markerEnd={`url(#${vis.markerId})`}
                    />
                  </g>
                );
              })}
            </g>

            {/* Infrastructure Node Cards (Consistent 160x68 Geometry) */}
            <g>
              {nodes.map((node) => {
                if (!visibleCategories.has(node.category)) return null;

                const pos = getNodePos(node.id);
                const liveState = tickNodeStates?.[node.id];
                const status: NodeStatus = liveState?.status ?? node.status;
                const serviceLevel = liveState?.serviceLevel ?? node.serviceLevel;
                const palette = STATUS_COLORS[status];

                const critScore =
                  criticalityScores?.[node.id] ?? node.criticalityScore;
                const w = NODE_CARD_WIDTH;
                const h = NODE_CARD_HEIGHT;
                const x = pos.x - w / 2;
                const y = pos.y - h / 2;
                const pct = Math.round(serviceLevel * 100);

                const isSelected = selectedNodeId === node.id;
                const isOriginFault = originFaultNodeIds.includes(node.id);
                const isRepairing = repairingNodeIds.includes(node.id);
                const hasGen = activeGeneratorNodeIds.includes(node.id);
                const isPreviewAffected = previewAffectedSet.has(node.id);

                const utilisationPct = Math.round(
                  (node.currentDemand /
                    Math.max(1, node.capacity * Math.max(0.05, serviceLevel))) *
                    100
                );

                let overlayBadge = palette.shortLabel;
                let overlayMetricLabel = `${pct}%`;
                let barFill = palette.stroke;
                let cardStroke = palette.stroke;
                let cardFill = palette.fill;

                if (overlayMode === 'capacity') {
                  overlayBadge = `${utilisationPct}% LD`;
                  overlayMetricLabel = `${Math.round(node.capacity * serviceLevel)}${node.unit}`;
                  barFill =
                    utilisationPct > 100
                      ? '#ef4444'
                      : utilisationPct > 85
                      ? '#f59e0b'
                      : '#22d3ee';
                  cardStroke = barFill;
                } else if (overlayMode === 'criticality') {
                  overlayBadge = `C ${critScore.toFixed(0)}`;
                  overlayMetricLabel = `${critScore.toFixed(0)}/100`;
                  barFill =
                    critScore >= 85
                      ? '#ef4444'
                      : critScore >= 72
                      ? '#f59e0b'
                      : '#38bdf8';
                  cardStroke = barFill;
                } else if (overlayMode === 'stress') {
                  const pSat = Math.round((liveState?.powerSatisfaction ?? 1) * 100);
                  const wSat = Math.round((liveState?.waterSatisfaction ?? 1) * 100);
                  const minSat = Math.min(pSat, wSat);
                  overlayBadge = minSat < 80 ? 'STRESS' : 'NOM';
                  overlayMetricLabel = `IN ${minSat}%`;
                  barFill = minSat < 50 ? '#ef4444' : minSat < 80 ? '#f59e0b' : '#10b981';
                  cardStroke = barFill;
                } else if (overlayMode === 'impact') {
                  const impacted = status !== 'OPERATIONAL' || isPreviewAffected;
                  overlayBadge = isPreviewAffected
                    ? 'PREV'
                    : impacted
                    ? palette.shortLabel
                    : 'SAFE';
                  cardStroke = isPreviewAffected
                    ? '#f97316'
                    : impacted
                    ? '#ef4444'
                    : '#334155';
                  if (!impacted) cardFill = '#0f172a';
                } else if (overlayMode === 'availability') {
                  overlayBadge = `${Math.round(node.populationWeight / 1000)}k`;
                  overlayMetricLabel = `${pct}%`;
                }

                let opacity = 1;
                if (
                  dependencyFilter !== 'all' &&
                  focusNodeId &&
                  focusNodeId !== node.id
                ) {
                  if (dependencyFilter === 'upstream') {
                    opacity = traced.directUpstreamNodeIds.has(node.id) ? 1 : 0.36;
                  } else if (dependencyFilter === 'downstream') {
                    opacity =
                      traced.directDownstreamNodeIds.has(node.id) ||
                      traced.indirectDownstreamNodeIds.has(node.id)
                        ? 1
                        : 0.36;
                  } else if (dependencyFilter === 'critical') {
                    const isRel =
                      traced.directUpstreamNodeIds.has(node.id) ||
                      traced.directDownstreamNodeIds.has(node.id) ||
                      traced.indirectDownstreamNodeIds.has(node.id);
                    opacity = isRel ? 1 : 0.42;
                  }
                }

                if (
                  previewImpact &&
                  !isPreviewAffected &&
                  node.id !== previewImpact.targetNodeId
                ) {
                  opacity = Math.min(opacity, 0.35);
                }

                const isHovered = hoveredNodeId === node.id;
                const shortName = formatShortInfraName(node.name, 19);

                return (
                  <g
                    key={node.id}
                    transform={`translate(${x}, ${y})`}
                    onMouseDown={(e) => handleNodeMouseDown(e, node.id)}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    style={{ cursor: 'pointer', opacity, transition: 'opacity 150ms ease' }}
                  >
                    {isSelected && (
                      <rect
                        x={-5}
                        y={-5}
                        width={w + 10}
                        height={h + 10}
                        rx={11}
                        fill="none"
                        stroke="#22d3ee"
                        strokeWidth={2.2}
                      />
                    )}
                    {isHovered && !isSelected && (
                      <rect
                        x={-2.5}
                        y={-2.5}
                        width={w + 5}
                        height={h + 5}
                        rx={9.5}
                        fill="none"
                        stroke="rgba(148, 163, 184, 0.55)"
                        strokeWidth={1.3}
                      />
                    )}
                    {isPreviewAffected && !isSelected && (
                      <rect
                        x={-4}
                        y={-4}
                        width={w + 8}
                        height={h + 8}
                        rx={10}
                        fill="none"
                        stroke="#f97316"
                        strokeDasharray="4 3"
                        strokeWidth={1.8}
                      />
                    )}

                    {/* Main Node Card Surface */}
                    <rect
                      width={w}
                      height={h}
                      rx={8}
                      fill={cardFill}
                      stroke={cardStroke}
                      strokeWidth={isSelected ? 2 : isHovered ? 1.75 : 1.35}
                    />

                    {/* Top Row: Sector Icon + Node Code + Operational Status */}
                    <foreignObject x={8} y={6} width={w - 16} height={17}>
                      <div className="flex items-center justify-between text-[11px] leading-none text-slate-100">
                        <span className="flex items-center gap-1 font-mono font-semibold">
                          <span style={{ color: CLUSTER_ACCENT[node.category] }}>
                            <CategoryIcon category={node.category} />
                          </span>
                          <span>{node.code}</span>
                        </span>
                        <span
                          className="font-mono text-[10px] font-bold tracking-wide"
                          style={{ color: palette.text }}
                        >
                          {overlayBadge}
                        </span>
                      </div>
                    </foreignObject>

                    {/* Middle Row: Readable Intelligently Shortened Asset Name */}
                    {!isCompactZoom && (
                      <text
                        x={8}
                        y={35}
                        fill="#e2e8f0"
                        fontSize="10.2"
                        fontWeight="600"
                        fontFamily="Plus Jakarta Sans, sans-serif"
                      >
                        {shortName}
                      </text>
                    )}

                    {/* Detailed Zoom Micro-Telemetry */}
                    {isDetailedZoom && (
                      <text
                        x={8}
                        y={46}
                        fill="#94a3b8"
                        fontSize="8"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {node.capacity}
                        {node.unit} · Crit {critScore.toFixed(0)} · Bkp{' '}
                        {liveState?.backupRemaining ?? node.backupRemainingTicks}t
                      </text>
                    )}

                    {/* Bottom Health Bar + Small Capacity Indicator + Percentage Output */}
                    <rect
                      x={8}
                      y={h - 13}
                      width={w - 86}
                      height={4.5}
                      rx={2}
                      fill="rgba(15, 23, 42, 0.92)"
                    />
                    <rect
                      x={8}
                      y={h - 13}
                      width={Math.max(
                        3,
                        ((w - 86) *
                          Math.min(
                            100,
                            overlayMode === 'criticality' ? critScore : pct
                          )) /
                          100
                      )}
                      height={4.5}
                      rx={2}
                      fill={barFill}
                    />
                    <text
                      x={w - 40}
                      y={h - 8.5}
                      textAnchor="end"
                      fill="#94a3b8"
                      fontSize="8.2"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {node.capacity}
                      {node.unit}
                    </text>
                    <text
                      x={w - 8}
                      y={h - 8.5}
                      textAnchor="end"
                      fill="#f1f5f9"
                      fontSize="9.5"
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight="600"
                    >
                      {isCompactZoom ? `${pct}%` : overlayMetricLabel}
                    </text>

                    {/* Active Operational Intervention Tags (Fault / Crew / Gen) */}
                    {(isOriginFault || isRepairing || hasGen) &&
                      (() => {
                        const tags: Array<{ label: string; width: number; fill: string }> = [];
                        if (isOriginFault) tags.push({ label: 'FAULT', width: 44, fill: '#dc2626' });
                        if (isRepairing) tags.push({ label: 'CREW', width: 38, fill: '#0284c7' });
                        if (hasGen) tags.push({ label: 'GEN', width: 34, fill: '#0e7490' });
                        let cursorX = 8;
                        return tags.map((tag) => {
                          const x = cursorX;
                          cursorX += tag.width + 4;
                          return (
                            <g key={tag.label} transform={`translate(${x}, -9)`}>
                              <rect
                                width={tag.width}
                                height={15}
                                rx={3}
                                fill={tag.fill}
                              />
                              <text
                                x={tag.width / 2}
                                y={10.5}
                                textAnchor="middle"
                                fill="#ffffff"
                                fontSize="8.5"
                                fontFamily="JetBrains Mono, monospace"
                                fontWeight="700"
                              >
                                {tag.label}
                              </text>
                            </g>
                          );
                        });
                      })()}
                  </g>
                );
              })}
            </g>
          </g>
        </svg>

        {/* Bottom-Left Edge & Status Legend Overlay */}
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-10 rounded border border-slate-800/90 bg-[#080D15]/92 px-2.5 py-1.5 text-[10px] text-slate-300 backdrop-blur-sm">
          <div className="flex flex-wrap items-center gap-3 font-mono">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-3.5 bg-slate-500" />
              Normal
            </span>
            <span className="flex items-center gap-1.5 text-cyan-300">
              <span className="inline-block h-0.5 w-3.5 bg-cyan-400" />
              Critical Path
            </span>
            <span className="flex items-center gap-1.5 text-amber-400">
              <span className="inline-block h-0.5 w-3.5 border-t border-dashed border-amber-400" />
              Stressed
            </span>
            <span className="flex items-center gap-1.5 text-rose-400">
              <span className="inline-block h-0.5 w-3.5 bg-rose-500" />
              Failed / Severed
            </span>
            <span className="flex items-center gap-1.5 text-cyan-400">
              <span className="inline-block h-0.5 w-3.5 border-t border-dashed border-cyan-400" />
              Recovering
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2.5 text-[9.5px] text-slate-400">
            <span className="text-emerald-400">Green: Operational</span>
            <span className="text-amber-400">Amber: Degraded</span>
            <span className="text-orange-400">Orange: Critical</span>
            <span className="text-rose-400">Red: Failed</span>
            <span className="text-cyan-400">Cyan: Recovering</span>
          </div>
        </div>

        {/* Bottom-Right Compact Interactive Minimap */}
        {showMinimap && (
          <div className="absolute bottom-2.5 right-2.5 z-10 w-40 rounded border border-slate-700/90 bg-[#080D15]/95 p-1.5 shadow-lg backdrop-blur-sm">
            <div className="mb-1 flex items-center justify-between text-[9.5px] font-medium text-slate-400">
              <span className="flex items-center gap-1">
                <LayoutGrid className="h-2.5 w-2.5 text-cyan-400" />
                Overview
              </span>
              <span className="font-mono text-[8.5px] text-slate-500">Click pan</span>
            </div>
            <svg
              viewBox={`0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}`}
              onClick={handleMinimapNav}
              className="h-20 w-full cursor-pointer rounded border border-slate-800 bg-[#070C14]"
            >
              {CLUSTER_ZONES.map((z) => (
                <rect
                  key={z.category}
                  x={z.x}
                  y={z.y}
                  width={z.width}
                  height={z.height}
                  fill="rgba(30,41,59,0.28)"
                  stroke="rgba(148,163,184,0.22)"
                  strokeWidth={6}
                />
              ))}
              {nodes.map((n) => {
                if (!visibleCategories.has(n.category)) return null;
                const p = getNodePos(n.id);
                const st: NodeStatus =
                  tickNodeStates?.[n.id]?.status ?? n.status;
                const col = STATUS_COLORS[st].stroke;
                const sel = selectedNodeId === n.id;
                return (
                  <rect
                    key={n.id}
                    x={p.x - 28}
                    y={p.y - 16}
                    width={56}
                    height={32}
                    rx={6}
                    fill={col}
                    stroke={sel ? '#ffffff' : 'none'}
                    strokeWidth={sel ? 10 : 0}
                  />
                );
              })}
              <rect
                x={viewWorldX}
                y={viewWorldY}
                width={viewWorldW}
                height={viewWorldH}
                fill="rgba(34, 211, 238, 0.08)"
                stroke="#22d3ee"
                strokeWidth={10}
              />
            </svg>
          </div>
        )}
      </div>
    </div>
  );
};
