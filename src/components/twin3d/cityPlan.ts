import type { InfraCategory } from '../../engine/types.ts';

export type BuildingArchetype =
  | 'substation_primary'
  | 'substation'
  | 'substation_compact'
  | 'diesel_plant'
  | 'water_wtp'
  | 'water_pump'
  | 'water_reservoir'
  | 'hospital_main'
  | 'hospital_wing'
  | 'cold_chain'
  | 'bridge'
  | 'ring_road'
  | 'traffic_ctrl'
  | 'overpass'
  | 'fiber_exchange'
  | 'telecom_tower'
  | 'telecom_relay'
  | 'emergency_hq'
  | 'fire_station'
  | 'repair_depot'
  | 'civil_defence';

export interface CityParcel {
  nodeId: string;
  category: InfraCategory;
  x: number;
  z: number;
  lotWidth: number;
  lotDepth: number;
  rotationY: number;
  archetype: BuildingArchetype;
  district: string;
  anchorHeight: number;
}

export interface RoadSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  isArterial: boolean;
}

export interface ParkZone {
  x: number;
  z: number;
  width: number;
  depth: number;
}

export interface ContextualBlock {
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  rotationY: number;
  toneIndex: number;
}

export interface TreeSpot {
  x: number;
  z: number;
  scale: number;
  variant: number;
}

export const CITY_BOUNDS = {
  minX: -34,
  maxX: 34,
  minZ: -24,
  maxZ: 24,
} as const;

/**
 * Winding Narmada River centerline across south-west Navapur.
 * T-01 (Riverfront Arterial Bridge) sits directly across the river channel at (-4, 11.2).
 */
export const RIVER_CENTERLINE: ReadonlyArray<[number, number]> = [
  [-44, 15.8],
  [-32, 13.8],
  [-21, 13.6],
  [-11, 12.6],
  [-4, 11.2],
  [3, 13.8],
  [12, 15.2],
  [23, 15.6],
  [36, 16.4],
  [46, 17.0],
];

export const RIVER_HALF_WIDTH = 2.0;

/**
 * Deterministic spatial masterplan for all 24 real Navapur infrastructure nodes.
 * Every parcel aligns cleanly to the urban arterial street grid with generous non-overlapping clearance.
 */
export const NAVAPUR_3D_PARCELS: ReadonlyArray<CityParcel> = [
  // Electricity Sector (West / North-West Power Corridor)
  {
    nodeId: 'E-01',
    category: 'electricity',
    x: -26,
    z: -17.5,
    lotWidth: 5.6,
    lotDepth: 4.2,
    rotationY: 0,
    archetype: 'substation_primary',
    district: 'North-West Grid',
    anchorHeight: 2.8,
  },
  {
    nodeId: 'E-02',
    category: 'electricity',
    x: -16,
    z: -17.5,
    lotWidth: 5.0,
    lotDepth: 3.8,
    rotationY: 0,
    archetype: 'substation',
    district: 'North Grid',
    anchorHeight: 2.5,
  },
  {
    nodeId: 'E-05',
    category: 'electricity',
    x: -26,
    z: -9.0,
    lotWidth: 5.0,
    lotDepth: 3.8,
    rotationY: 0,
    archetype: 'diesel_plant',
    district: 'Industrial West',
    anchorHeight: 2.6,
  },
  {
    nodeId: 'E-04',
    category: 'electricity',
    x: -16,
    z: -9.0,
    lotWidth: 4.4,
    lotDepth: 3.6,
    rotationY: 0,
    archetype: 'substation_compact',
    district: 'Central Commercial',
    anchorHeight: 2.2,
  },
  {
    nodeId: 'E-03',
    category: 'electricity',
    x: -26,
    z: 1.0,
    lotWidth: 5.0,
    lotDepth: 3.8,
    rotationY: 0,
    archetype: 'substation',
    district: 'South Industrial',
    anchorHeight: 2.5,
  },

  // Water Sector (Riverfront & Central Hydro Spine)
  {
    nodeId: 'W-01',
    category: 'water',
    x: -16,
    z: 8.6,
    lotWidth: 5.4,
    lotDepth: 4.0,
    rotationY: 0,
    archetype: 'water_wtp',
    district: 'Narmada Intake',
    anchorHeight: 2.3,
  },
  {
    nodeId: 'W-02',
    category: 'water',
    x: -16,
    z: 1.0,
    lotWidth: 4.6,
    lotDepth: 3.8,
    rotationY: 0,
    archetype: 'water_pump',
    district: 'Central Utilities',
    anchorHeight: 2.3,
  },
  {
    nodeId: 'W-03',
    category: 'water',
    x: -4,
    z: 1.0,
    lotWidth: 4.4,
    lotDepth: 4.0,
    rotationY: 0,
    archetype: 'water_reservoir',
    district: 'Zone-B Uplands',
    anchorHeight: 4.0,
  },
  {
    nodeId: 'W-04',
    category: 'water',
    x: -25,
    z: 18.2,
    lotWidth: 4.4,
    lotDepth: 3.6,
    rotationY: 0,
    archetype: 'water_pump',
    district: 'South Bank',
    anchorHeight: 2.2,
  },

  // Transport Sector (Bridge, Ring Hub, Signal Core & East Overpass)
  {
    nodeId: 'T-01',
    category: 'transport',
    x: -4,
    z: 11.2,
    lotWidth: 5.6,
    lotDepth: 4.4,
    rotationY: 0,
    archetype: 'bridge',
    district: 'River Crossing',
    anchorHeight: 2.6,
  },
  {
    nodeId: 'T-02',
    category: 'transport',
    x: -4,
    z: -9.0,
    lotWidth: 5.2,
    lotDepth: 4.2,
    rotationY: 0,
    archetype: 'ring_road',
    district: 'Central Ring',
    anchorHeight: 2.0,
  },
  {
    nodeId: 'T-03',
    category: 'transport',
    x: 8,
    z: -9.0,
    lotWidth: 4.4,
    lotDepth: 3.6,
    rotationY: 0,
    archetype: 'traffic_ctrl',
    district: 'Civic Transit Hub',
    anchorHeight: 2.7,
  },
  {
    nodeId: 'T-04',
    category: 'transport',
    x: 20,
    z: -9.0,
    lotWidth: 5.4,
    lotDepth: 3.6,
    rotationY: 0,
    archetype: 'overpass',
    district: 'East Freight Corridor',
    anchorHeight: 2.4,
  },

  // Telecommunications Sector (North-Central Civic Spine)
  {
    nodeId: 'C-01',
    category: 'communication',
    x: -4,
    z: -17.5,
    lotWidth: 5.0,
    lotDepth: 3.8,
    rotationY: 0,
    archetype: 'fiber_exchange',
    district: 'Data Core',
    anchorHeight: 3.1,
  },
  {
    nodeId: 'C-02',
    category: 'communication',
    x: 8,
    z: -17.5,
    lotWidth: 4.2,
    lotDepth: 4.2,
    rotationY: 0,
    archetype: 'telecom_tower',
    district: 'Central Relay',
    anchorHeight: 5.4,
  },
  {
    nodeId: 'C-03',
    category: 'communication',
    x: 8,
    z: 1.0,
    lotWidth: 4.0,
    lotDepth: 4.0,
    rotationY: 0,
    archetype: 'telecom_relay',
    district: 'Civic Square',
    anchorHeight: 4.6,
  },

  // Healthcare Sector (East Civic Medical Campus)
  {
    nodeId: 'H-01',
    category: 'healthcare',
    x: 19,
    z: 1.0,
    lotWidth: 6.2,
    lotDepth: 4.6,
    rotationY: 0,
    archetype: 'hospital_main',
    district: 'Medical Campus',
    anchorHeight: 3.9,
  },
  {
    nodeId: 'H-02',
    category: 'healthcare',
    x: 8,
    z: 9.8,
    lotWidth: 5.0,
    lotDepth: 3.8,
    rotationY: 0,
    archetype: 'hospital_wing',
    district: 'Riverfront Trauma',
    anchorHeight: 3.0,
  },
  {
    nodeId: 'H-03',
    category: 'healthcare',
    x: 28,
    z: -1.0,
    lotWidth: 4.8,
    lotDepth: 3.8,
    rotationY: 0,
    archetype: 'hospital_wing',
    district: 'East Wing',
    anchorHeight: 2.9,
  },
  {
    nodeId: 'H-04',
    category: 'healthcare',
    x: 19,
    z: -17.5,
    lotWidth: 4.6,
    lotDepth: 3.6,
    rotationY: 0,
    archetype: 'cold_chain',
    district: 'North Logistics',
    anchorHeight: 2.5,
  },

  // Emergency Response Sector (South & East Civic Ops)
  {
    nodeId: 'R-01',
    category: 'emergency',
    x: 19,
    z: 9.8,
    lotWidth: 5.0,
    lotDepth: 3.8,
    rotationY: 0,
    archetype: 'emergency_hq',
    district: '112 Command',
    anchorHeight: 3.1,
  },
  {
    nodeId: 'R-02',
    category: 'emergency',
    x: -14,
    z: 18.6,
    lotWidth: 4.8,
    lotDepth: 3.8,
    rotationY: 0,
    archetype: 'fire_station',
    district: 'South Riverfront',
    anchorHeight: 2.8,
  },
  {
    nodeId: 'R-03',
    category: 'emergency',
    x: 28,
    z: 9.4,
    lotWidth: 4.8,
    lotDepth: 3.8,
    rotationY: 0,
    archetype: 'repair_depot',
    district: 'East Utilities',
    anchorHeight: 2.4,
  },
  {
    nodeId: 'R-04',
    category: 'emergency',
    x: 8,
    z: 19.6,
    lotWidth: 4.6,
    lotDepth: 3.6,
    rotationY: 0,
    archetype: 'civil_defence',
    district: 'South Staging',
    anchorHeight: 2.4,
  },
];

export const PARCEL_BY_NODE_ID: Record<string, CityParcel> = Object.fromEntries(
  NAVAPUR_3D_PARCELS.map((p) => [p.nodeId, p])
);

/**
 * Charcoal road network connecting every Navapur district and parcel cleanly.
 */
export const NAVAPUR_ROADS: ReadonlyArray<RoadSegment> = [
  // East-West Arterial Avenues
  { x1: -34, z1: -13.4, x2: 34, z2: -13.4, width: 1.55, isArterial: true },
  { x1: -34, z1: -4.2, x2: 34, z2: -4.2, width: 1.75, isArterial: true },
  { x1: -34, z1: 5.4, x2: 34, z2: 5.4, width: 1.65, isArterial: true },
  { x1: -32, z1: 22.4, x2: 24, z2: 22.4, width: 1.25, isArterial: false },
  { x1: -32, z1: -21.8, x2: 26, z2: -21.8, width: 1.15, isArterial: false },

  // North-South Boulevards
  { x1: -21.0, z1: -22.0, x2: -21.0, z2: 11.4, width: 1.35, isArterial: false },
  { x1: -10.2, z1: -22.0, x2: -10.2, z2: 11.4, width: 1.45, isArterial: true },
  // Main Riverfront Arterial Boulevard passing right through T-01 bridge at X = -4
  { x1: -4.0, z1: -22.0, x2: -4.0, z2: 23.0, width: 1.65, isArterial: true },
  { x1: 2.2, z1: -22.0, x2: 2.2, z2: 12.2, width: 1.35, isArterial: false },
  { x1: 13.6, z1: -22.0, x2: 13.6, z2: 13.4, width: 1.5, isArterial: true },
  { x1: 23.6, z1: -13.4, x2: 23.6, z2: 13.8, width: 1.35, isArterial: false },
  { x1: 32.2, z1: -13.4, x2: 32.2, z2: 14.0, width: 1.15, isArterial: false },

  // South-bank connector road
  { x1: -29.0, z1: 15.8, x2: -4.0, z2: 15.8, width: 1.2, isArterial: false },
  { x1: -4.0, z1: 17.8, x2: 14.0, z2: 17.8, width: 1.25, isArterial: false },
];

/**
 * Muted olive-green civic parks and landscaped greenways.
 */
export const NAVAPUR_PARKS: ReadonlyArray<ParkZone> = [
  { x: 2.2, z: 9.2, width: 5.2, depth: 4.8 },
  { x: 13.8, z: -17.5, width: 4.0, depth: 5.4 },
  { x: -10.2, z: -17.5, width: 4.2, depth: 5.0 },
  { x: 27.6, z: -17.5, width: 7.4, depth: 5.2 },
  { x: 26.0, z: -9.0, width: 4.4, depth: 5.2 },
  { x: -4.0, z: 18.8, width: 6.4, depth: 3.4 },
  { x: 20.0, z: 20.0, width: 9.5, depth: 4.2 },
  { x: -26.5, z: 8.6, width: 7.4, depth: 4.8 },
];

/**
 * Evaluate approximate Y-distance to the Narmada River centerline for clearance checks.
 */
export function distanceToRiver(x: number, z: number): number {
  let minD = Infinity;
  for (let i = 0; i < RIVER_CENTERLINE.length - 1; i++) {
    const [x1, z1] = RIVER_CENTERLINE[i];
    const [x2, z2] = RIVER_CENTERLINE[i + 1];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const lenSq = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / lenSq));
    const px = x1 + t * dx;
    const pz = z1 + t * dz;
    const d = Math.hypot(x - px, z - pz);
    if (d < minD) minD = d;
  }
  return minD;
}

function isNearRoad(x: number, z: number, margin: number): boolean {
  for (const r of NAVAPUR_ROADS) {
    const dx = r.x2 - r.x1;
    const dz = r.z2 - r.z1;
    const lenSq = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - r.x1) * dx + (z - r.z1) * dz) / lenSq));
    const px = r.x1 + t * dx;
    const pz = r.z1 + t * dz;
    if (Math.hypot(x - px, z - pz) < r.width * 0.5 + margin) {
      return true;
    }
  }
  return false;
}

function overlapsParcel(x: number, z: number, halfW: number, halfD: number, pad: number): boolean {
  for (const p of NAVAPUR_3D_PARCELS) {
    const pw = p.lotWidth * 0.5 + halfW + pad;
    const pd = p.lotDepth * 0.5 + halfD + pad;
    if (Math.abs(x - p.x) < pw && Math.abs(z - p.z) < pd) {
      return true;
    }
  }
  return false;
}

function insidePark(x: number, z: number, margin = 0.2): boolean {
  for (const pk of NAVAPUR_PARKS) {
    if (
      Math.abs(x - pk.x) < pk.width * 0.5 + margin &&
      Math.abs(z - pk.z) < pk.depth * 0.5 + margin
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Deterministic low-profile warm limestone urban fabric blocks surrounding the 24 hero assets
 * so Navapur reads as a cohesive urban planning model rather than isolated buildings.
 */
export function generateContextualBlocks(): ContextualBlock[] {
  const blocks: ContextualBlock[] = [];
  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let gx = -37; gx <= 37; gx += 1.9) {
    for (let gz = -25.5; gz <= 25.5; gz += 1.9) {
      const jx = (rand() - 0.5) * 0.4;
      const jz = (rand() - 0.5) * 0.4;
      const x = gx + jx;
      const z = gz + jz;

      const width = 0.85 + rand() * 0.85;
      const depth = 0.82 + rand() * 0.8;

      // Skip river, roads, parks, and all 24 hero infrastructure parcels
      if (distanceToRiver(x, z) < RIVER_HALF_WIDTH + 0.8) continue;
      if (isNearRoad(x, z, Math.max(width, depth) * 0.5 + 0.16)) continue;
      if (overlapsParcel(x, z, width * 0.5, depth * 0.5, 0.35)) continue;
      if (insidePark(x, z, 0.16)) continue;

      // Natural urban density: slightly sparser on outer fringe
      const radial = Math.hypot(x / 38, z / 27);
      if (radial > 1.08 || (radial > 0.9 && rand() > 0.58)) continue;
      if (rand() < 0.28) continue;

      const height = 0.38 + rand() * 0.86;
      const rotationY = rand() > 0.5 ? 0 : Math.PI / 2;
      const toneIndex = Math.floor(rand() * 3);

      blocks.push({ x, z, width, depth, height, rotationY, toneIndex });
    }
  }

  return blocks;
}

/**
 * Deterministic olive tree placement across parks, riverbanks, and civic avenues.
 */
export function generateTreeSpots(): TreeSpot[] {
  const trees: TreeSpot[] = [];
  let seed = 9187;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Populate parks with loose groves of olive trees
  for (const pk of NAVAPUR_PARKS) {
    const cols = Math.max(2, Math.floor(pk.width / 1.8));
    const rows = Math.max(2, Math.floor(pk.depth / 1.8));
    for (let cx = 0; cx < cols; cx++) {
      for (let rz = 0; rz < rows; rz++) {
        if (rand() < 0.25) continue;
        const x =
          pk.x - pk.width * 0.42 + (cx + 0.5) * ((pk.width * 0.84) / cols) + (rand() - 0.5) * 0.45;
        const z =
          pk.z - pk.depth * 0.42 + (rz + 0.5) * ((pk.depth * 0.84) / rows) + (rand() - 0.5) * 0.45;
        if (distanceToRiver(x, z) < RIVER_HALF_WIDTH + 0.9) continue;
        if (overlapsParcel(x, z, 0.5, 0.5, 0.55)) continue;
        if (isNearRoad(x, z, 0.65)) continue;
        trees.push({
          x,
          z,
          scale: 0.78 + rand() * 0.44,
          variant: Math.floor(rand() * 3),
        });
      }
    }
  }

  // Soft riverfront greenbelt trees along both embankments
  for (let i = 0; i < RIVER_CENTERLINE.length - 1; i++) {
    const [x1, z1] = RIVER_CENTERLINE[i];
    const [x2, z2] = RIVER_CENTERLINE[i + 1];
    const steps = 4;
    for (let s = 0; s < steps; s++) {
      const t = (s + 0.35) / steps;
      const bx = x1 + (x2 - x1) * t;
      const bz = z1 + (z2 - z1) * t;
      for (const side of [-1, 1]) {
        const tx = bx + (rand() - 0.5) * 0.7;
        const tz = bz + side * (RIVER_HALF_WIDTH + 0.95 + rand() * 0.65);
        if (tx < -33 || tx > 33 || tz < -22 || tz > 22) continue;
        if (overlapsParcel(tx, tz, 0.5, 0.5, 0.6)) continue;
        if (isNearRoad(tx, tz, 0.8)) continue;
        if (rand() < 0.35) continue;
        trees.push({
          x: tx,
          z: tz,
          scale: 0.72 + rand() * 0.4,
          variant: Math.floor(rand() * 3),
        });
      }
    }
  }

  return trees;
}

/**
 * Pure geometry check helper used by unit tests to guarantee zero parcel overlap.
 */
export function verifyParcelNonOverlap(
  parcels: ReadonlyArray<CityParcel> = NAVAPUR_3D_PARCELS
): { valid: boolean; overlaps: Array<[string, string]> } {
  const overlaps: Array<[string, string]> = [];
  for (let i = 0; i < parcels.length; i++) {
    for (let j = i + 1; j < parcels.length; j++) {
      const a = parcels[i];
      const b = parcels[j];
      const dx = Math.abs(a.x - b.x);
      const dz = Math.abs(a.z - b.z);
      const minX = (a.lotWidth + b.lotWidth) * 0.5 + 0.25;
      const minZ = (a.lotDepth + b.lotDepth) * 0.5 + 0.25;
      if (dx < minX && dz < minZ) {
        overlaps.push([a.nodeId, b.nodeId]);
      }
    }
  }
  return { valid: overlaps.length === 0, overlaps };
}
