import { runCascadeSimulation } from './simulator.ts';
import type {
  FaultInjection,
  InfraCategory,
  InfraEdge,
  InfraNode,
  SimulationResult,
} from './types.ts';

export interface ClusterZone {
  category: InfraCategory;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export const NODE_CARD_WIDTH = 148;
export const NODE_CARD_HEIGHT = 62;

export const WORLD_WIDTH = 1188;
export const WORLD_HEIGHT = 728;

export const CLUSTER_ZONES: ClusterZone[] = [
  {
    category: 'electricity',
    title: 'ELECTRICITY',
    x: 14,
    y: 16,
    width: 366,
    height: 332,
  },
  {
    category: 'water',
    title: 'WATER',
    x: 14,
    y: 384,
    width: 366,
    height: 328,
  },
  {
    category: 'communication',
    title: 'COMMUNICATION',
    x: 416,
    y: 16,
    width: 356,
    height: 332,
  },
  {
    category: 'transport',
    title: 'TRANSPORT',
    x: 416,
    y: 384,
    width: 356,
    height: 328,
  },
  {
    category: 'healthcare',
    title: 'HEALTHCARE',
    x: 808,
    y: 16,
    width: 366,
    height: 332,
  },
  {
    category: 'emergency',
    title: 'EMERGENCY RESPONSE',
    x: 808,
    y: 384,
    width: 366,
    height: 328,
  },
];

const ZONE_BY_CATEGORY = new Map<InfraCategory, ClusterZone>(
  CLUSTER_ZONES.map((z) => [z.category, z])
);

/**
 * Condenses long infrastructure names cleanly without awkward mid-word truncation.
 */
export function formatShortInfraName(name: string, maxChars = 22): string {
  const replacements: Array<[RegExp, string]> = [
    [/Water Treatment Plant/gi, 'WTP'],
    [/Water Pumping Station/gi, 'Pump Stn'],
    [/Distribution Hub/gi, 'Hub'],
    [/Industrial Feeder Station/gi, 'Ind. Feeder'],
    [/Diesel Backup Plant/gi, 'Diesel Backup'],
    [/Elevated Service Reservoir/gi, 'Elev. Reservoir'],
    [/Booster Station/gi, 'Booster'],
    [/Civil General Hospital/gi, 'Civil Hospital'],
    [/Emergency Medical Center/gi, 'Medical Ctr'],
    [/Dialysis & Maternity Wing/gi, 'Dialysis Wing'],
    [/Regional Blood & Vaccine Cold-Chain/gi, 'Blood & Cold-Chain'],
    [/Core Fiber & Telecom Exchange/gi, 'Core Fiber Exch.'],
    [/Telecom Relay Tower/gi, 'Relay Tower'],
    [/Emergency Radio & 5G Node/gi, 'Radio & 5G Node'],
    [/Riverfront Arterial Bridge/gi, 'Riverfront Bridge'],
    [/Ring Road Corridor/gi, 'Ring Road'],
    [/Smart Traffic Signal Control Center/gi, 'Traffic Signal Ctrl'],
    [/Freight & Ambulance Overpass/gi, 'East Overpass'],
    [/Integrated Emergency Response Center/gi, 'Emergency Resp. Ctr'],
    [/Fire & Rescue Station/gi, 'Fire & Rescue'],
    [/Rapid Repair Depot/gi, 'Repair Depot'],
    [/Civil Defence Staging/gi, 'Civil Defence'],
    [/Substation/gi, 'Sub.'],
  ];

  let condensed = name
    .replace(/^Navapur\s+/i, '')
    .replace(/^Municipal\s+/i, '')
    .replace(/^East\s+Freight\s+&\s+Ambulance\s+Overpass$/i, 'East Overpass')
    .trim();

  for (const [pattern, replacement] of replacements) {
    condensed = condensed.replace(pattern, replacement);
  }

  condensed = condensed.replace(/\s+/g, ' ').trim();
  if (condensed.length <= maxChars) return condensed;

  // Word-boundary trim so we don't slice mid-word when possible
  const words = condensed.split(' ');
  let acc = '';
  for (const word of words) {
    const next = acc ? `${acc} ${word}` : word;
    if (next.length > maxChars - 1) break;
    acc = next;
  }
  return acc ? `${acc}…` : `${condensed.slice(0, maxChars - 1)}…`;
}

/**
 * Computes a deterministic, non-overlapping 2D staggered constellation layout
 * inside each of the 6 sector clusters, keeping all nodes strictly within
 * their cluster bounds while avoiding straight-line rows or edges passing
 * through intermediate cards.
 */
export function computeLayeredClusterLayout(
  nodes: InfraNode[],
  edges: InfraEdge[]
): Record<string, { x: number; y: number }> {
  const positions: Record<string, { x: number; y: number }> = {};

  const inEdgesMap = new Map<string, InfraEdge[]>();
  const outEdgesMap = new Map<string, InfraEdge[]>();
  const nodeMap = new Map<string, InfraNode>(nodes.map((n) => [n.id, n]));

  for (const n of nodes) {
    inEdgesMap.set(n.id, []);
    outEdgesMap.set(n.id, []);
  }
  for (const e of edges) {
    inEdgesMap.get(e.targetId)?.push(e);
    outEdgesMap.get(e.sourceId)?.push(e);
  }

  const TOP_ROW_CATEGORIES = new Set<InfraCategory>([
    'electricity',
    'communication',
    'healthcare',
  ]);

  for (const zone of CLUSTER_ZONES) {
    const clusterNodes = nodes.filter((n) => n.category === zone.category);
    if (clusterNodes.length === 0) continue;

    const clusterIdSet = new Set(clusterNodes.map((n) => n.id));
    const depthMap = new Map<string, number>();

    for (const n of clusterNodes) {
      const intraParents = (inEdgesMap.get(n.id) ?? []).filter((e) =>
        clusterIdSet.has(e.sourceId)
      );
      depthMap.set(n.id, intraParents.length === 0 ? 0 : 1);
    }

    for (let pass = 0; pass < 3; pass++) {
      for (const n of clusterNodes) {
        const intraParents = (inEdgesMap.get(n.id) ?? []).filter((e) =>
          clusterIdSet.has(e.sourceId)
        );
        if (intraParents.length > 0) {
          const maxParentDepth = Math.max(
            ...intraParents.map((e) => depthMap.get(e.sourceId) ?? 0)
          );
          depthMap.set(n.id, Math.min(2, maxParentDepth + 1));
        }
      }
    }

    // Score each node's vertical affinity based on external neighbors (top row vs bottom row)
    // and original vertical coordinate so top-bound hubs naturally sit higher.
    const affinityScore = (node: InfraNode): number => {
      const neighbors = [
        ...(inEdgesMap.get(node.id) ?? []).map((e) => e.sourceId),
        ...(outEdgesMap.get(node.id) ?? []).map((e) => e.targetId),
      ];
      let bias = 0;
      for (const nbId of neighbors) {
        const nb = nodeMap.get(nbId);
        if (!nb || nb.category === node.category) continue;
        bias += TOP_ROW_CATEGORIES.has(nb.category) ? -1 : 1;
      }
      return bias * 100 + node.position.y * 0.2;
    };

    // Sort by topological depth first, then vertical affinity, then code
    const sorted = [...clusterNodes].sort((a, b) => {
      const da = depthMap.get(a.id) ?? 0;
      const db = depthMap.get(b.id) ?? 0;
      if (da !== db) return da - db;
      const va = affinityScore(a);
      const vb = affinityScore(b);
      if (Math.abs(va - vb) > 1e-3) return va - vb;
      return a.code.localeCompare(b.code);
    });

    // Safe center bounds inside cluster rectangle (keeps full card inside zone + clear of title)
    const halfW = NODE_CARD_WIDTH / 2;
    const halfH = NODE_CARD_HEIGHT / 2;
    const minX = zone.x + halfW + 12;
    const maxX = zone.x + zone.width - halfW - 12;
    const minY = zone.y + 42 + halfH;
    const maxY = zone.y + zone.height - halfH - 12;
    const spanX = maxX - minX;
    const spanY = maxY - minY;

    // Assign balanced 2D non-linear constellation coordinates tailored to cluster cardinality
    const nCount = sorted.length;
    if (nCount === 1) {
      positions[sorted[0].id] = {
        x: Math.round((minX + maxX) / 2),
        y: Math.round((minY + maxY) / 2),
      };
    } else if (nCount === 2) {
      positions[sorted[0].id] = {
        x: Math.round(minX + spanX * 0.22),
        y: Math.round(minY + spanY * 0.34),
      };
      positions[sorted[1].id] = {
        x: Math.round(minX + spanX * 0.78),
        y: Math.round(minY + spanY * 0.68),
      };
    } else if (nCount === 3) {
      // Triangular staggered constellation (left root -> upper-right & lower-mid-right)
      const [n0, n1, n2] = sorted;
      positions[n0.id] = {
        x: Math.round(minX + spanX * 0.08),
        y: Math.round(minY + spanY * 0.48),
      };
      positions[n1.id] = {
        x: Math.round(minX + spanX * 0.84),
        y: Math.round(minY + spanY * 0.12),
      };
      positions[n2.id] = {
        x: Math.round(minX + spanX * 0.74),
        y: Math.round(minY + spanY * 0.84),
      };
    } else if (nCount === 4) {
      // Non-linear 2D staggered diamond/constellation ordered by depth + affinity
      // Ensures no straight horizontal/vertical 3-node lines and clean internal pathways
      const [a, b, c, d] = sorted;
      const d1Count = sorted.filter((n) => (depthMap.get(n.id) ?? 0) >= 1).length;

      if (d1Count >= 2) {
        // Chain-like cluster (e.g. Water: W-01 -> W-02 -> W-03/W-04)
        positions[a.id] = {
          x: Math.round(minX + spanX * 0.05),
          y: Math.round(minY + spanY * 0.16),
        };
        positions[b.id] = {
          x: Math.round(minX + spanX * 0.52),
          y: Math.round(minY + spanY * 0.48),
        };
        positions[c.id] = {
          x: Math.round(minX + spanX * 0.94),
          y: Math.round(minY + spanY * 0.08),
        };
        positions[d.id] = {
          x: Math.round(minX + spanX * 0.24),
          y: Math.round(minY + spanY * 0.88),
        };
      } else {
        // Fan/hub cluster (e.g. Healthcare, Transport, Emergency: 3 depth-0 + 1 depth-1)
        const hubNode = sorted[nCount - 1];
        const peers = sorted.slice(0, 3);
        positions[peers[0].id] = {
          x: Math.round(minX + spanX * 0.08),
          y: Math.round(minY + spanY * 0.1),
        };
        positions[peers[1].id] = {
          x: Math.round(minX + spanX * 0.88),
          y: Math.round(minY + spanY * 0.22),
        };
        positions[peers[2].id] = {
          x: Math.round(minX + spanX * 0.12),
          y: Math.round(minY + spanY * 0.86),
        };
        positions[hubNode.id] = {
          x: Math.round(minX + spanX * 0.78),
          y: Math.round(minY + spanY * 0.74),
        };
      }
    } else if (nCount === 5) {
      // 5-node constellation (e.g. Electricity: 2 sources left, 1 central hub, 2 peripheral right)
      const [n0, n1, n2, n3, n4] = sorted;
      positions[n0.id] = {
        x: Math.round(minX + spanX * 0.04),
        y: Math.round(minY + spanY * 0.1),
      };
      positions[n1.id] = {
        x: Math.round(minX + spanX * 0.08),
        y: Math.round(minY + spanY * 0.86),
      };
      positions[n2.id] = {
        x: Math.round(minX + spanX * 0.94),
        y: Math.round(minY + spanY * 0.08),
      };
      positions[n3.id] = {
        x: Math.round(minX + spanX * 0.56),
        y: Math.round(minY + spanY * 0.48),
      };
      positions[n4.id] = {
        x: Math.round(minX + spanX * 0.9),
        y: Math.round(minY + spanY * 0.9),
      };
    } else {
      // General staggered 2D grid fallback for 6+ nodes in a cluster
      const cols = Math.ceil(Math.sqrt(nCount * 1.3));
      const rows = Math.ceil(nCount / cols);
      sorted.forEach((node, idx) => {
        const c = idx % cols;
        const r = Math.floor(idx / cols);
        const fx = cols === 1 ? 0.5 : c / (cols - 1);
        const fy = rows === 1 ? 0.5 : r / (rows - 1);
        const staggerY = c % 2 === 1 ? 16 : -14;
        positions[node.id] = {
          x: Math.round(Math.max(minX, Math.min(maxX, minX + fx * spanX))),
          y: Math.round(
            Math.max(minY, Math.min(maxY, minY + fy * spanY + staggerY))
          ),
        };
      });
    }

    // Final pairwise non-overlap enforcement strictly clamped within safe cluster bounds
    const minSepX = NODE_CARD_WIDTH + 18;
    const minSepY = NODE_CARD_HEIGHT + 18;
    for (let iter = 0; iter < 16; iter++) {
      let moved = false;
      for (let i = 0; i < clusterNodes.length; i++) {
        for (let j = i + 1; j < clusterNodes.length; j++) {
          const pA = positions[clusterNodes[i].id];
          const pB = positions[clusterNodes[j].id];
          const dx = pB.x - pA.x;
          const dy = pB.y - pA.y;
          const overlapX = minSepX - Math.abs(dx);
          const overlapY = minSepY - Math.abs(dy);
          if (overlapX > 0 && overlapY > 0) {
            moved = true;
            if (overlapX < overlapY) {
              const push = Math.ceil(overlapX / 2) + 1;
              const dir = dx >= 0 ? 1 : -1;
              pA.x = Math.max(minX, Math.min(maxX, pA.x - dir * push));
              pB.x = Math.max(minX, Math.min(maxX, pB.x + dir * push));
            } else {
              const push = Math.ceil(overlapY / 2) + 1;
              const dir = dy >= 0 ? 1 : -1;
              pA.y = Math.max(minY, Math.min(maxY, pA.y - dir * push));
              pB.y = Math.max(minY, Math.min(maxY, pB.y + dir * push));
            }
          }
        }
      }
      if (!moved) break;
    }
  }

  return positions;
}

export interface NodeBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Computes exact source and target anchor points on the rectangular card boundary.
 */
export function getEdgeAnchorPoints(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  width = NODE_CARD_WIDTH,
  height = NODE_CARD_HEIGHT,
  startPad = 2,
  endPad = 7
): { startX: number; startY: number; endX: number; endY: number } {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;

  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
    return { startX: p1.x, startY: p1.y, endX: p2.x, endY: p2.y };
  }

  const hw1 = width / 2 + startPad;
  const hh1 = height / 2 + startPad;
  const scale1 = 1 / Math.max(Math.abs(dx) / hw1, Math.abs(dy) / hh1);

  const hw2 = width / 2 + endPad;
  const hh2 = height / 2 + endPad;
  const scale2 = 1 / Math.max(Math.abs(dx) / hw2, Math.abs(dy) / hh2);

  return {
    startX: p1.x + dx * scale1,
    startY: p1.y + dy * scale1,
    endX: p2.x - dx * scale2,
    endY: p2.y - dy * scale2,
  };
}

function pointHitsRect(
  px: number,
  py: number,
  rect: NodeBox,
  pad = 10
): boolean {
  const left = rect.x - rect.width / 2 - pad;
  const right = rect.x + rect.width / 2 + pad;
  const top = rect.y - rect.height / 2 - pad;
  const bottom = rect.y + rect.height / 2 + pad;
  return px >= left && px <= right && py >= top && py <= bottom;
}

function countCurveObstructions(
  sx: number,
  sy: number,
  cx: number,
  cy: number,
  ex: number,
  ey: number,
  otherBoxes: NodeBox[]
): number {
  let hits = 0;
  const samples = 14;
  for (const box of otherBoxes) {
    let hitBox = false;
    for (let i = 1; i < samples; i++) {
      const t = i / samples;
      const omt = 1 - t;
      const x = omt * omt * sx + 2 * omt * t * cx + t * t * ex;
      const y = omt * omt * sy + 2 * omt * t * cy + t * t * ey;
      if (pointHitsRect(x, y, box, 12)) {
        hitBox = true;
        break;
      }
    }
    if (hitBox) hits++;
  }
  return hits;
}

export interface RoutedEdgeCurve {
  pathD: string;
  labelX: number;
  labelY: number;
}

/**
 * Routes a directed dependency edge cleanly behind nodes, anchored to exact card boundaries,
 * separating parallel/bidirectional edges and curving around intermediate node cards through
 * inter-cluster corridors when needed.
 */
export function computeRoutedEdgeCurve(
  edge: InfraEdge,
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  srcCategory: InfraCategory,
  dstCategory: InfraCategory,
  allBoxes: NodeBox[],
  pairIndex = 0,
  pairTotal = 1
): RoutedEdgeCurve {
  const { startX, startY, endX, endY } = getEdgeAnchorPoints(p1, p2);
  const dx = endX - startX;
  const dy = endY - startY;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  // Normal perpendicular vector
  const nx = -uy;
  const ny = ux;

  const edgeNum = Number.parseInt(edge.id.replace(/\D+/g, ''), 10) || 0;
  const pairOffset =
    pairTotal > 1 ? (pairIndex - (pairTotal - 1) / 2) * 24 : 0;

  const midX = (startX + endX) / 2;
  const midY = (startY + endY) / 2;

  const srcZone = ZONE_BY_CATEGORY.get(srcCategory);
  const dstZone = ZONE_BY_CATEGORY.get(dstCategory);
  const sameCluster = srcCategory === dstCategory;
  const crossHorizontalSpan =
    srcZone && dstZone
      ? Math.abs(srcZone.x - dstZone.x) > 500
      : Math.abs(p2.x - p1.x) > 600;

  const centerCorridorY = WORLD_HEIGHT / 2; // 364 (cleanly inside 348..384 corridor)

  // Cross-column highway routing: route top->top over top gutter, bottom->bottom under bottom gutter,
  // and diagonal cross-column edges along parallel lanes inside the center corridor.
  if (crossHorizontalSpan && pairTotal === 1) {
    const srcTop = srcZone ? srcZone.y < 300 : p1.y < centerCorridorY;
    const dstTop = dstZone ? dstZone.y < 300 : p2.y < centerCorridorY;

    let laneY: number;
    if (srcTop && dstTop) {
      laneY = 5 + (edgeNum % 3) * 3.5;
    } else if (!srcTop && !dstTop) {
      laneY = WORLD_HEIGHT - 6 - (edgeNum % 3) * 3.5;
    } else {
      laneY = 366 + ((edgeNum % 5) - 2) * 4.5;
    }

    const c1x = startX + (endX - startX) * 0.28;
    const c2x = startX + (endX - startX) * 0.72;
    const labelX = 0.125 * startX + 0.375 * c1x + 0.375 * c2x + 0.125 * endX;
    const labelY = 0.125 * startY + 0.75 * laneY + 0.125 * endY;

    return {
      pathD: `M ${startX.toFixed(1)} ${startY.toFixed(1)} C ${c1x.toFixed(1)} ${laneY.toFixed(1)}, ${c2x.toFixed(1)} ${laneY.toFixed(1)}, ${endX.toFixed(1)} ${endY.toFixed(1)}`,
      labelX,
      labelY,
    };
  }

  const otherBoxes = allBoxes.filter(
    (b) => b.id !== edge.sourceId && b.id !== edge.targetId
  );

  const candidates: Array<{ cx: number; cy: number; penalty: number }> = [];

  if (pairTotal > 1) {
    const dirSign = edge.sourceId < edge.targetId ? 1 : -1;
    const mag = 28 + Math.abs(pairOffset);
    candidates.push({
      cx: midX + nx * mag * dirSign,
      cy: midY + ny * mag * dirSign,
      penalty: 0,
    });
  } else if (sameCluster) {
    const sign = edgeNum % 2 === 0 ? 1 : -1;
    candidates.push(
      { cx: midX + nx * 14 * sign, cy: midY + ny * 14 * sign, penalty: 0 },
      { cx: midX - nx * 20 * sign, cy: midY - ny * 20 * sign, penalty: 0.4 },
      { cx: midX + nx * 36 * sign, cy: midY + ny * 36 * sign, penalty: 0.8 }
    );
  } else {
    const baseBow = Math.min(36, Math.max(16, len * 0.08));
    const sign = edgeNum % 2 === 0 ? 1 : -1;
    candidates.push(
      { cx: midX + nx * baseBow * sign, cy: midY + ny * baseBow * sign, penalty: 0 },
      { cx: midX - nx * baseBow * sign, cy: midY - ny * baseBow * sign, penalty: 0.2 },
      { cx: midX + nx * (baseBow * 2.1) * sign, cy: midY + ny * (baseBow * 2.1) * sign, penalty: 0.7 },
      { cx: midX - nx * (baseBow * 2.1) * sign, cy: midY - ny * (baseBow * 2.1) * sign, penalty: 0.7 },
      { cx: midX, cy: 366, penalty: 1.1 }
    );
  }

  let best = candidates[0];
  let bestScore = Infinity;

  for (const cand of candidates) {
    const hits = countCurveObstructions(
      startX,
      startY,
      cand.cx,
      cand.cy,
      endX,
      endY,
      otherBoxes
    );
    const score = hits * 10 + cand.penalty;
    if (score < bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  const labelX = 0.25 * startX + 0.5 * best.cx + 0.25 * endX;
  const labelY = 0.25 * startY + 0.5 * best.cy + 0.25 * endY;

  return {
    pathD: `M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${best.cx.toFixed(1)} ${best.cy.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`,
    labelX,
    labelY,
  };
}

export interface TracedDependencies {
  directUpstreamNodeIds: Set<string>;
  directDownstreamNodeIds: Set<string>;
  indirectDownstreamNodeIds: Set<string>;
  upstreamEdgeIds: Set<string>;
  directDownstreamEdgeIds: Set<string>;
  indirectDownstreamEdgeIds: Set<string>;
  criticalPathEdgeIds: Set<string>;
}

/**
 * Traces exact direct upstream, direct downstream, indirect downstream,
 * and critical paths from the real dependency graph.
 */
export function traceNodeDependencies(
  selectedNodeId: string | null,
  edges: InfraEdge[],
  criticalEdgeIdSet?: Set<string>
): TracedDependencies {
  const directUpstreamNodeIds = new Set<string>();
  const directDownstreamNodeIds = new Set<string>();
  const indirectDownstreamNodeIds = new Set<string>();
  const upstreamEdgeIds = new Set<string>();
  const directDownstreamEdgeIds = new Set<string>();
  const indirectDownstreamEdgeIds = new Set<string>();
  const criticalPathEdgeIds = new Set<string>();

  if (!selectedNodeId) {
    return {
      directUpstreamNodeIds,
      directDownstreamNodeIds,
      indirectDownstreamNodeIds,
      upstreamEdgeIds,
      directDownstreamEdgeIds,
      indirectDownstreamEdgeIds,
      criticalPathEdgeIds,
    };
  }

  const isCrit = (e: InfraEdge) =>
    criticalEdgeIdSet ? criticalEdgeIdSet.has(e.id) : e.critical;

  // 1. Direct upstream
  for (const e of edges) {
    if (e.targetId === selectedNodeId) {
      directUpstreamNodeIds.add(e.sourceId);
      upstreamEdgeIds.add(e.id);
      if (isCrit(e)) criticalPathEdgeIds.add(e.id);
    }
  }

  // 2. Direct downstream
  const bfsQueue: Array<{ nodeId: string; depth: number }> = [];
  const visitedDown = new Set<string>([selectedNodeId]);

  for (const e of edges) {
    if (e.sourceId === selectedNodeId) {
      directDownstreamNodeIds.add(e.targetId);
      directDownstreamEdgeIds.add(e.id);
      if (isCrit(e)) criticalPathEdgeIds.add(e.id);
      if (!visitedDown.has(e.targetId)) {
        visitedDown.add(e.targetId);
        bfsQueue.push({ nodeId: e.targetId, depth: 1 });
      }
    }
  }

  // 3. Indirect downstream via BFS
  while (bfsQueue.length > 0) {
    const { nodeId, depth } = bfsQueue.shift()!;
    for (const e of edges) {
      if (e.sourceId === nodeId && e.targetId !== selectedNodeId) {
        if (depth >= 1) {
          indirectDownstreamEdgeIds.add(e.id);
          if (isCrit(e)) criticalPathEdgeIds.add(e.id);
        }
        if (!visitedDown.has(e.targetId)) {
          visitedDown.add(e.targetId);
          if (!directDownstreamNodeIds.has(e.targetId)) {
            indirectDownstreamNodeIds.add(e.targetId);
          }
          bfsQueue.push({ nodeId: e.targetId, depth: depth + 1 });
        }
      }
    }
  }

  return {
    directUpstreamNodeIds,
    directDownstreamNodeIds,
    indirectDownstreamNodeIds,
    upstreamEdgeIds,
    directDownstreamEdgeIds,
    indirectDownstreamEdgeIds,
    criticalPathEdgeIds,
  };
}

export interface NodeCriticalChain {
  direction: 'upstream' | 'downstream';
  nodeIds: string[];
  label: string;
}

/**
 * Extracts real critical dependency chains passing into or cascading out of a given node.
 */
export function traceCriticalChainsForNode(
  nodeId: string,
  nodes: InfraNode[],
  edges: InfraEdge[],
  maxChains = 5,
  criticalEdgeIdSet?: Set<string>
): NodeCriticalChain[] {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const chains: NodeCriticalChain[] = [];
  const criticalEdges = edges.filter((e) =>
    criticalEdgeIdSet ? criticalEdgeIdSet.has(e.id) : e.critical
  );

  // Downstream critical paths from nodeId (up to depth 3)
  const outCrit = criticalEdges.filter((e) => e.sourceId === nodeId);
  for (const e1 of outCrit) {
    if (chains.length >= maxChains) break;
    const e2List = criticalEdges.filter(
      (e) => e.sourceId === e1.targetId && e.targetId !== nodeId
    );
    if (e2List.length === 0) {
      const n0 = nodeMap.get(nodeId)?.code ?? nodeId;
      const n1 = nodeMap.get(e1.targetId)?.code ?? e1.targetId;
      chains.push({
        direction: 'downstream',
        nodeIds: [nodeId, e1.targetId],
        label: `${n0} → ${n1}`,
      });
    } else {
      for (const e2 of e2List.slice(0, 2)) {
        if (chains.length >= maxChains) break;
        const e3 = criticalEdges.find(
          (e) =>
            e.sourceId === e2.targetId &&
            e.targetId !== nodeId &&
            e.targetId !== e1.targetId
        );
        const ids = e3
          ? [nodeId, e1.targetId, e2.targetId, e3.targetId]
          : [nodeId, e1.targetId, e2.targetId];
        chains.push({
          direction: 'downstream',
          nodeIds: ids,
          label: ids.map((id) => nodeMap.get(id)?.code ?? id).join(' → '),
        });
      }
    }
  }

  // Upstream critical paths feeding into nodeId
  const inCrit = criticalEdges.filter((e) => e.targetId === nodeId);
  for (const eIn of inCrit) {
    if (chains.length >= maxChains + 2) break;
    const parentIn = criticalEdges.find(
      (e) => e.targetId === eIn.sourceId && e.sourceId !== nodeId
    );
    const ids = parentIn
      ? [parentIn.sourceId, eIn.sourceId, nodeId]
      : [eIn.sourceId, nodeId];
    chains.push({
      direction: 'upstream',
      nodeIds: ids,
      label: ids.map((id) => nodeMap.get(id)?.code ?? id).join(' → '),
    });
  }

  return chains;
}

export interface FailureImpactPreview {
  targetNodeId: string;
  targetNodeCode: string;
  targetNodeName: string;
  severity: number;
  durationTicks: number;
  directlyAffectedNodes: Array<{ id: string; code: string; name: string; minLevel: number }>;
  indirectlyAffectedNodes: Array<{ id: string; code: string; name: string; minLevel: number }>;
  essentialServicesAtRisk: Array<{ id: string; code: string; name: string; category: string; minLevel: number }>;
  estimatedServiceDisruptionPct: number;
  baselineAvailabilityPct: number;
  previewMinAvailabilityPct: number;
  capacityReductionPct: number;
  criticalPaths: string[];
  previewSim: SimulationResult;
}

/**
 * Runs a completely isolated hypothetical simulation snapshot to preview failure impact
 * without mutating the live simulation state.
 */
export function computePreFailureImpactPreview(
  baseNodes: InfraNode[],
  baseEdges: InfraEdge[],
  currentFaults: FaultInjection[],
  targetNodeId: string,
  severity: number,
  horizonTicks = 18,
  durationTicks = 0
): FailureImpactPreview | null {
  const targetNode = baseNodes.find((n) => n.id === targetNodeId);
  if (!targetNode) return null;

  const baselineSim = runCascadeSimulation(baseNodes, baseEdges, {
    horizonTicks,
    faults: currentFaults,
  });

  const mergedFaults: FaultInjection[] = [
    ...currentFaults.filter((f) => f.nodeId !== targetNodeId),
    {
      nodeId: targetNodeId,
      severity,
      startTick: 0,
      durationTicks,
      label: `Preview Fault (${targetNode.code})`,
    },
  ];

  const previewSim = runCascadeSimulation(baseNodes, baseEdges, {
    horizonTicks,
    faults: mergedFaults,
  });

  const traced = traceNodeDependencies(targetNodeId, baseEdges);

  const minLevelByNode = new Map<string, number>();
  for (const n of baseNodes) minLevelByNode.set(n.id, 1);
  for (const snap of previewSim.ticks) {
    for (const [nid, st] of Object.entries(snap.nodeStates)) {
      const cur = minLevelByNode.get(nid) ?? 1;
      if (st.serviceLevel < cur) minLevelByNode.set(nid, st.serviceLevel);
    }
  }

  const baseMinByNode = new Map<string, number>();
  for (const n of baseNodes) baseMinByNode.set(n.id, 1);
  for (const snap of baselineSim.ticks) {
    for (const [nid, st] of Object.entries(snap.nodeStates)) {
      const cur = baseMinByNode.get(nid) ?? 1;
      if (st.serviceLevel < cur) baseMinByNode.set(nid, st.serviceLevel);
    }
  }

  const directlyAffectedNodes: FailureImpactPreview['directlyAffectedNodes'] = [];
  const indirectlyAffectedNodes: FailureImpactPreview['indirectlyAffectedNodes'] = [];
  const essentialServicesAtRisk: FailureImpactPreview['essentialServicesAtRisk'] = [];

  for (const n of baseNodes) {
    if (n.id === targetNodeId) continue;
    const minLvl = minLevelByNode.get(n.id) ?? 1;
    const baseMin = baseMinByNode.get(n.id) ?? 1;
    if (minLvl < n.degradedThreshold && (baseMin - minLvl > 0.03 || minLvl < 0.8)) {
      if (traced.directDownstreamNodeIds.has(n.id)) {
        directlyAffectedNodes.push({
          id: n.id,
          code: n.code,
          name: n.name,
          minLevel: Math.round(minLvl * 100),
        });
      } else if (traced.indirectDownstreamNodeIds.has(n.id)) {
        indirectlyAffectedNodes.push({
          id: n.id,
          code: n.code,
          name: n.name,
          minLevel: Math.round(minLvl * 100),
        });
      }

      if (
        (n.category === 'healthcare' ||
          n.category === 'water' ||
          n.category === 'emergency') &&
        minLvl < 0.78
      ) {
        essentialServicesAtRisk.push({
          id: n.id,
          code: n.code,
          name: n.name,
          category: n.category,
          minLevel: Math.round(minLvl * 100),
        });
      }
    }
  }

  const totalCap = baseNodes.reduce((s, n) => s + n.capacity, 0);
  const lastSnap = previewSim.ticks[previewSim.ticks.length - 1];
  const remainingCap = baseNodes.reduce(
    (s, n) => s + n.capacity * (lastSnap.nodeStates[n.id]?.serviceLevel ?? 1),
    0
  );
  const capacityReductionPct = Number(
    (((totalCap - remainingCap) / Math.max(1, totalCap)) * 100).toFixed(1)
  );

  const nodeMap = new Map(baseNodes.map((n) => [n.id, n]));
  const criticalPaths: string[] = [];
  for (const dirId of Array.from(traced.directDownstreamNodeIds).slice(0, 4)) {
    const dirNode = nodeMap.get(dirId);
    if (!dirNode) continue;
    const secondHop = baseEdges.find(
      (e) => e.sourceId === dirId && (minLevelByNode.get(e.targetId) ?? 1) < 0.85
    );
    if (secondHop) {
      const endNode = nodeMap.get(secondHop.targetId);
      criticalPaths.push(
        `${targetNode.code} → ${dirNode.code} → ${endNode?.code ?? secondHop.targetId}`
      );
    } else {
      criticalPaths.push(`${targetNode.code} → ${dirNode.code}`);
    }
  }

  return {
    targetNodeId,
    targetNodeCode: targetNode.code,
    targetNodeName: targetNode.name,
    severity,
    durationTicks,
    directlyAffectedNodes,
    indirectlyAffectedNodes,
    essentialServicesAtRisk,
    estimatedServiceDisruptionPct: Number(
      (100 - previewSim.metrics.minAvailability).toFixed(1)
    ),
    baselineAvailabilityPct: baselineSim.metrics.minAvailability,
    previewMinAvailabilityPct: previewSim.metrics.minAvailability,
    capacityReductionPct,
    criticalPaths: criticalPaths.slice(0, 4),
    previewSim,
  };
}
