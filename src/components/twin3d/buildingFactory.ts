import * as THREE from 'three';
import type { InfraNode, NodeStatus } from '../../engine/types.ts';
import type { CityParcel } from './cityPlan.ts';

export interface BuildingPalette {
  limestone: THREE.MeshStandardMaterial;
  travertine: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  concreteDark: THREE.MeshStandardMaterial;
  roofStone: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  steelLight: THREE.MeshStandardMaterial;
  charcoal: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  waterBasin: THREE.MeshStandardMaterial;
  oliveAccent: THREE.MeshStandardMaterial;
  terracotta: THREE.MeshStandardMaterial;
  generatorBody: THREE.MeshStandardMaterial;
  facadeWindowTex: THREE.CanvasTexture;
  helipadTex: THREE.CanvasTexture;
  asphaltTex: THREE.CanvasTexture;
  shadowBlobTex: THREE.CanvasTexture;
}

export interface NodeBuildingRig {
  nodeId: string;
  code: string;
  parcel: CityParcel;
  rootGroup: THREE.Group;
  bodyGroup: THREE.Group;
  hitMesh: THREE.Mesh;
  plinthBorderMat: THREE.MeshStandardMaterial;
  statusBeaconMat: THREE.MeshStandardMaterial;
  statusBeaconMesh: THREE.Mesh;
  facadeMaterials: THREE.MeshStandardMaterial[];
  selectionRingMesh: THREE.Mesh;
  hoverRingMesh: THREE.Mesh;
  generatorGroup: THREE.Group;
  labelSprite: THREE.Sprite;
  labelTexture: THREE.CanvasTexture;
  labelCanvas: HTMLCanvasElement;
  lastLabelKey: string;
  anchorWorld: THREE.Vector3;
}

export interface StatusVisualStyle {
  accentHex: number;
  emissiveHex: number;
  emissiveIntensity: number;
  facadeTintHex: number;
  beaconScale: number;
}

export const STATUS_VISUALS: Record<NodeStatus, StatusVisualStyle> = {
  OPERATIONAL: {
    accentHex: 0x5c7356, // Muted architectural olive-sage
    emissiveHex: 0x243322,
    emissiveIntensity: 0.08,
    facadeTintHex: 0xffffff,
    beaconScale: 0.72,
  },
  DEGRADED: {
    accentHex: 0xc2863a, // Warm architectural ochre/amber
    emissiveHex: 0x8f5b1e,
    emissiveIntensity: 0.28,
    facadeTintHex: 0xf7eee0,
    beaconScale: 1.0,
  },
  CRITICAL: {
    accentHex: 0xb66d50, // CASCADE terracotta warning
    emissiveHex: 0x99492d,
    emissiveIntensity: 0.42,
    facadeTintHex: 0xebd9d0,
    beaconScale: 1.15,
  },
  FAILED: {
    accentHex: 0xa83e3b, // Muted architectural crimson
    emissiveHex: 0x7d2321,
    emissiveIntensity: 0.55,
    facadeTintHex: 0xc8c0b8, // De-illuminated concrete facade
    beaconScale: 1.25,
  },
  RECOVERING: {
    accentHex: 0x437491, // Calm architectural steel-blue
    emissiveHex: 0x295670,
    emissiveIntensity: 0.36,
    facadeTintHex: 0xedf2f4,
    beaconScale: 1.08,
  },
};

function createFacadeWindowTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Warm natural limestone wall base
  ctx.fillStyle = '#E6E1D3';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle horizontal stone coursework joints
  ctx.strokeStyle = 'rgba(130, 126, 112, 0.20)';
  ctx.lineWidth = 1;
  for (let y = 0; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(256, y + 0.5);
    ctx.stroke();
  }

  // Architectural recessed window bands
  for (let row = 0; row < 4; row++) {
    const wy = 24 + row * 60;
    for (let col = 0; col < 4; col++) {
      const wx = 18 + col * 60;
      ctx.fillStyle = '#5F665D';
      ctx.fillRect(wx, wy, 36, 26);
      ctx.fillStyle = 'rgba(218, 224, 214, 0.24)';
      ctx.fillRect(wx + 2, wy + 2, 14, 22);
      ctx.strokeStyle = '#C9C4B4';
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, wy, 36, 26);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createHelipadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#D5D0C2';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#777B59';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 92, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#B66D50';
  ctx.fillRect(88, 72, 18, 112);
  ctx.fillRect(150, 72, 18, 112);
  ctx.fillRect(88, 119, 80, 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#4B4E47';
  ctx.fillRect(0, 0, 128, 256);

  // Subtle asphalt grain
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 420; i++) {
    const gx = (i * 53) % 128;
    const gy = (i * 97) % 256;
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Subtle warm curb edges
  ctx.fillStyle = '#7A7C72';
  ctx.fillRect(0, 0, 5, 256);
  ctx.fillRect(123, 0, 5, 256);

  // Subtle dashed centerline
  ctx.fillStyle = 'rgba(229, 224, 210, 0.36)';
  for (let y = 12; y < 256; y += 44) {
    ctx.fillRect(62, y, 4, 22);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createShadowBlobTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
  grad.addColorStop(0, 'rgba(41, 45, 37, 0.24)');
  grad.addColorStop(0.65, 'rgba(41, 45, 37, 0.09)');
  grad.addColorStop(1, 'rgba(41, 45, 37, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBuildingPalette(maxAnisotropy = 4): BuildingPalette {
  const facadeWindowTex = createFacadeWindowTexture(maxAnisotropy);
  const helipadTex = createHelipadTexture(maxAnisotropy);
  const asphaltTex = createAsphaltTexture(maxAnisotropy);
  const shadowBlobTex = createShadowBlobTexture();

  return {
    limestone: new THREE.MeshStandardMaterial({
      color: 0xe6e1d3,
      roughness: 0.84,
      metalness: 0.04,
    }),
    travertine: new THREE.MeshStandardMaterial({
      color: 0xd9d3c3,
      roughness: 0.86,
      metalness: 0.04,
    }),
    concrete: new THREE.MeshStandardMaterial({
      color: 0xcbc6b6,
      roughness: 0.88,
      metalness: 0.05,
    }),
    concreteDark: new THREE.MeshStandardMaterial({
      color: 0x9e9b8f,
      roughness: 0.84,
      metalness: 0.08,
    }),
    roofStone: new THREE.MeshStandardMaterial({
      color: 0xd4cfc0,
      roughness: 0.9,
      metalness: 0.03,
    }),
    steel: new THREE.MeshStandardMaterial({
      color: 0x5c6057,
      roughness: 0.45,
      metalness: 0.58,
    }),
    steelLight: new THREE.MeshStandardMaterial({
      color: 0x8d9187,
      roughness: 0.42,
      metalness: 0.52,
    }),
    charcoal: new THREE.MeshStandardMaterial({
      color: 0x454841,
      roughness: 0.88,
      metalness: 0.06,
    }),
    glass: new THREE.MeshStandardMaterial({
      color: 0x62706b,
      roughness: 0.22,
      metalness: 0.35,
    }),
    waterBasin: new THREE.MeshStandardMaterial({
      color: 0x6c8691,
      roughness: 0.24,
      metalness: 0.14,
    }),
    oliveAccent: new THREE.MeshStandardMaterial({
      color: 0x777b59,
      roughness: 0.72,
      metalness: 0.08,
    }),
    terracotta: new THREE.MeshStandardMaterial({
      color: 0xb66d50,
      roughness: 0.7,
      metalness: 0.06,
    }),
    generatorBody: new THREE.MeshStandardMaterial({
      color: 0x636b48,
      roughness: 0.55,
      metalness: 0.28,
    }),
    facadeWindowTex,
    helipadTex,
    asphaltTex,
    shadowBlobTex,
  };
}

export function drawNodeBadgeCanvas(
  canvas: HTMLCanvasElement,
  code: string,
  status: NodeStatus,
  hasGen: boolean,
  isSelected: boolean,
  isOriginFault: boolean
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const badgeW = hasGen ? 176 : 114;
  const badgeH = 54;
  const x = (w - badgeW) / 2;
  const y = (h - badgeH) / 2;

  const bg =
    status === 'FAILED'
      ? '#A83E3B'
      : status === 'CRITICAL'
      ? '#B66D50'
      : status === 'DEGRADED'
      ? '#9A6B29'
      : status === 'RECOVERING'
      ? '#3B6E8C'
      : isSelected
      ? '#292D25'
      : '#FFFEFA';

  const textCol =
    status === 'OPERATIONAL' && !isSelected ? '#292D25' : '#FFFEFA';
  const borderCol = isSelected
    ? '#777B59'
    : isOriginFault
    ? '#A83E3B'
    : status === 'OPERATIONAL'
    ? '#C9C5B7'
    : bg;

  // Rounded pill-rect architectural tag
  const r = 10;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + badgeW - r, y);
  ctx.quadraticCurveTo(x + badgeW, y, x + badgeW, y + r);
  ctx.lineTo(x + badgeW, y + badgeH - r);
  ctx.quadraticCurveTo(x + badgeW, y + badgeH, x + badgeW - r, y + badgeH);
  ctx.lineTo(x + r, y + badgeH);
  ctx.quadraticCurveTo(x, y + badgeH, x, y + badgeH - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();

  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = isSelected ? 5 : 3;
  ctx.strokeStyle = borderCol;
  ctx.stroke();

  ctx.font = '700 28px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = textCol;
  ctx.fillText(hasGen ? `${code} GEN` : code, w / 2, h / 2 + 1);
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow: boolean
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addCylinder(
  parent: THREE.Object3D,
  rTop: number,
  rBot: number,
  h: number,
  segs: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow: boolean
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/**
 * Build a distinct 3-to-12 part architectural 3D miniature for a real Navapur infrastructure node.
 * Every building sits cleanly at y = 0 on its lot plinth with accurate architectural proportions.
 */
export function buildNodeBuilding(
  node: InfraNode,
  parcel: CityParcel,
  palette: BuildingPalette,
  enableShadows: boolean
): NodeBuildingRig {
  const rootGroup = new THREE.Group();
  rootGroup.position.set(parcel.x, 0, parcel.z);
  rootGroup.rotation.y = parcel.rotationY;
  rootGroup.userData.nodeId = node.id;

  // Per-node cloneable facade materials so simulation states can tint/darken individual buildings
  const mainFacadeMat = new THREE.MeshStandardMaterial({
    color: 0xe8e3d5,
    map: palette.facadeWindowTex,
    roughness: 0.8,
    metalness: 0.05,
  });
  const solidWallMat = new THREE.MeshStandardMaterial({
    color: 0xddd7c8,
    roughness: 0.85,
    metalness: 0.04,
  });
  const facadeMaterials = [mainFacadeMat, solidWallMat];

  const plinthBorderMat = new THREE.MeshStandardMaterial({
    color: STATUS_VISUALS.OPERATIONAL.accentHex,
    emissive: STATUS_VISUALS.OPERATIONAL.emissiveHex,
    emissiveIntensity: 0.1,
    roughness: 0.65,
    metalness: 0.08,
  });

  const statusBeaconMat = new THREE.MeshStandardMaterial({
    color: STATUS_VISUALS.OPERATIONAL.accentHex,
    emissive: STATUS_VISUALS.OPERATIONAL.emissiveHex,
    emissiveIntensity: 0.15,
    roughness: 0.42,
    metalness: 0.15,
  });

  // Ground contact shadow + architectural stone lot plinth (skip solid apron under Riverfront Bridge T-01)
  const isBridge = parcel.archetype === 'bridge';
  if (!isBridge) {
    const blob = new THREE.Mesh(
      new THREE.PlaneGeometry(parcel.lotWidth * 1.16, parcel.lotDepth * 1.16),
      new THREE.MeshBasicMaterial({
        map: palette.shadowBlobTex,
        transparent: true,
        depthWrite: false,
      })
    );
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.015;
    rootGroup.add(blob);

    // Recessed architectural plinth slab
    addBox(
      rootGroup,
      parcel.lotWidth,
      0.16,
      parcel.lotDepth,
      0,
      0.08,
      0,
      palette.travertine,
      false
    );

    // Subtle status indicator edge trim along the plinth perimeter
    const borderThickness = 0.12;
    const hw = parcel.lotWidth / 2;
    const hd = parcel.lotDepth / 2;
    addBox(rootGroup, parcel.lotWidth + 0.06, 0.07, borderThickness, 0, 0.17, hd, plinthBorderMat, false);
    addBox(rootGroup, parcel.lotWidth + 0.06, 0.07, borderThickness, 0, 0.17, -hd, plinthBorderMat, false);
    addBox(rootGroup, borderThickness, 0.07, parcel.lotDepth, hw, 0.17, 0, plinthBorderMat, false);
    addBox(rootGroup, borderThickness, 0.07, parcel.lotDepth, -hw, 0.17, 0, plinthBorderMat, false);
  }

  // Selection ring & hover ring (flush above plinth)
  const ringRadius = Math.max(parcel.lotWidth, parcel.lotDepth) * 0.62;
  const selectionRingMesh = new THREE.Mesh(
    new THREE.RingGeometry(ringRadius * 0.92, ringRadius * 1.03, 40),
    new THREE.MeshBasicMaterial({
      color: 0x777b59,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    })
  );
  selectionRingMesh.rotation.x = -Math.PI / 2;
  selectionRingMesh.position.y = 0.21;
  selectionRingMesh.visible = false;
  rootGroup.add(selectionRingMesh);

  const hoverRingMesh = new THREE.Mesh(
    new THREE.RingGeometry(ringRadius * 0.96, ringRadius * 1.01, 40),
    new THREE.MeshBasicMaterial({
      color: 0x292d25,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );
  hoverRingMesh.rotation.x = -Math.PI / 2;
  hoverRingMesh.position.y = 0.205;
  hoverRingMesh.visible = false;
  rootGroup.add(hoverRingMesh);

  // Main architectural superstructure container
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = isBridge ? 0 : 0.16;
  rootGroup.add(bodyGroup);

  let topY = parcel.anchorHeight;

  switch (parcel.archetype) {
    case 'substation_primary':
    case 'substation':
    case 'substation_compact': {
      const isPrimary = parcel.archetype === 'substation_primary';
      const isCompact = parcel.archetype === 'substation_compact';
      const bayCount = isPrimary ? 3 : isCompact ? 1 : 2;

      // Switchgear control building on west edge
      const ctrlW = isCompact ? 1.55 : 1.75;
      const ctrlH = isPrimary ? 1.45 : 1.2;
      addBox(bodyGroup, ctrlW, ctrlH, 2.3, -parcel.lotWidth * 0.25, ctrlH / 2, 0, mainFacadeMat, enableShadows);
      addBox(bodyGroup, ctrlW + 0.14, 0.12, 2.44, -parcel.lotWidth * 0.25, ctrlH + 0.06, 0, palette.concreteDark, enableShadows);

      // Transformer units + ribbed radiators + ceramic bushings
      for (let i = 0; i < bayCount; i++) {
        const tz = bayCount === 1 ? 0 : -1.05 + (i / (bayCount - 1)) * 2.1;
        const tx = isCompact ? 0.85 : 0.72 + (i % 2) * 0.2;
        addBox(bodyGroup, 0.95, 0.88, 0.72, tx, 0.44, tz, palette.steel, enableShadows);
        addBox(bodyGroup, 1.08, 0.56, 0.58, tx, 0.44, tz, palette.steelLight, enableShadows);
        // Insulator bushings
        addCylinder(bodyGroup, 0.06, 0.08, 0.52, 8, tx - 0.2, 1.12, tz, palette.terracotta, enableShadows);
        addCylinder(bodyGroup, 0.06, 0.08, 0.52, 8, tx + 0.2, 1.12, tz, palette.terracotta, enableShadows);
      }

      // Steel H-frame busbar gantry
      const gx = parcel.lotWidth * 0.34;
      const gh = isPrimary ? 2.2 : 1.85;
      addBox(bodyGroup, 0.12, gh, 0.12, gx, gh / 2, -1.25, palette.steel, enableShadows);
      addBox(bodyGroup, 0.12, gh, 0.12, gx, gh / 2, 1.25, palette.steel, enableShadows);
      addBox(bodyGroup, 0.14, 0.14, 2.75, gx, gh - 0.12, 0, palette.steelLight, enableShadows);
      addBox(bodyGroup, 0.1, 0.08, 2.6, gx, gh - 0.65, 0, palette.steelLight, false);

      topY = gh + 0.5;
      break;
    }

    case 'diesel_plant': {
      // Industrial turbine/generator hall
      addBox(bodyGroup, 2.9, 1.45, 2.3, -0.45, 0.725, 0, solidWallMat, enableShadows);
      addBox(bodyGroup, 3.05, 0.14, 2.45, -0.45, 1.52, 0, palette.concreteDark, enableShadows);
      // Louvered intake vents
      addBox(bodyGroup, 2.4, 0.42, 2.36, -0.45, 0.95, 0, palette.steel, false);
      // Twin cylindrical exhaust stacks
      addCylinder(bodyGroup, 0.18, 0.22, 2.35, 12, -1.1, 1.18, -0.7, palette.steel, enableShadows);
      addCylinder(bodyGroup, 0.18, 0.22, 2.35, 12, -0.35, 1.18, -0.7, palette.steel, enableShadows);
      // Horizontal cylindrical diesel reserve tank
      const tank = addCylinder(bodyGroup, 0.44, 0.44, 1.75, 16, 1.55, 0.56, 0.2, palette.steelLight, enableShadows);
      tank.rotation.x = Math.PI / 2;
      addBox(bodyGroup, 0.5, 0.22, 1.35, 1.55, 0.11, 0.2, palette.concreteDark, false);
      topY = 2.65;
      break;
    }

    case 'water_wtp': {
      // Twin circular clarifier treatment basins
      for (const bz of [-0.95, 0.95]) {
        addCylinder(bodyGroup, 0.92, 0.96, 0.46, 24, -1.15, 0.23, bz, solidWallMat, enableShadows);
        addCylinder(bodyGroup, 0.8, 0.8, 0.08, 24, -1.15, 0.44, bz, palette.waterBasin, false);
        // Radial skimmer walkway
        addBox(bodyGroup, 1.65, 0.08, 0.18, -1.15, 0.52, bz, palette.steelLight, false);
      }
      // Filtration & chemical dosing plant house
      addBox(bodyGroup, 2.0, 1.35, 2.55, 1.1, 0.675, 0, mainFacadeMat, enableShadows);
      addBox(bodyGroup, 2.12, 0.12, 2.68, 1.1, 1.4, 0, palette.roofStone, enableShadows);
      // Connecting header pipe
      const pipe = addCylinder(bodyGroup, 0.12, 0.12, 1.3, 10, -0.1, 0.45, 0, palette.steel, enableShadows);
      pipe.rotation.z = Math.PI / 2;
      topY = 2.15;
      break;
    }

    case 'water_pump': {
      // Pump house building with clerestory monitor roof
      addBox(bodyGroup, 2.35, 1.25, 2.1, -0.45, 0.625, 0, mainFacadeMat, enableShadows);
      addBox(bodyGroup, 1.8, 0.36, 1.1, -0.45, 1.42, 0, solidWallMat, enableShadows);
      addBox(bodyGroup, 2.48, 0.1, 2.22, -0.45, 1.28, 0, palette.concreteDark, enableShadows);
      // External pressurized manifold cylinders
      for (const mz of [-0.55, 0.55]) {
        const cyl = addCylinder(bodyGroup, 0.28, 0.28, 1.2, 14, 1.25, 0.42, mz, palette.steelLight, enableShadows);
        cyl.rotation.z = Math.PI / 2;
      }
      // Vertical surge standpipe
      addCylinder(bodyGroup, 0.24, 0.26, 1.75, 14, 1.35, 0.875, 0, palette.waterBasin, enableShadows);
      topY = 2.2;
      break;
    }

    case 'water_reservoir': {
      // Architectural elevated civic water tower on 4 sturdy piers + central shaft
      addCylinder(bodyGroup, 0.34, 0.4, 2.15, 16, 0, 1.075, 0, palette.concreteDark, enableShadows);
      for (const [px, pz] of [
        [-0.78, -0.78],
        [0.78, -0.78],
        [-0.78, 0.78],
        [0.78, 0.78],
      ]) {
        addCylinder(bodyGroup, 0.15, 0.18, 2.15, 10, px, 1.075, pz, palette.concrete, enableShadows);
      }
      // Ring beam
      addCylinder(bodyGroup, 1.15, 1.15, 0.18, 24, 0, 1.2, 0, palette.concreteDark, false);
      // Elevated tapered bowl + cylindrical reservoir tank
      addCylinder(bodyGroup, 1.42, 0.96, 0.55, 24, 0, 2.35, 0, solidWallMat, enableShadows);
      addCylinder(bodyGroup, 1.44, 1.42, 0.95, 24, 0, 3.08, 0, mainFacadeMat, enableShadows);
      // Domed/ribbed parapet roof cap
      addCylinder(bodyGroup, 1.2, 1.46, 0.26, 24, 0, 3.68, 0, palette.roofStone, enableShadows);
      // Water level accent ring
      addCylinder(bodyGroup, 1.47, 1.47, 0.14, 24, 0, 3.3, 0, palette.waterBasin, false);
      topY = 4.05;
      break;
    }

    case 'hospital_main': {
      // Flagship terraced Navapur Civil General Hospital
      // Wide clinical podium
      addBox(bodyGroup, 5.1, 0.95, 3.4, 0, 0.475, 0.1, mainFacadeMat, enableShadows);
      // Main North-West & East surgical towers
      addBox(bodyGroup, 2.25, 2.55, 1.85, -1.15, 1.275, -0.45, mainFacadeMat, enableShadows);
      addBox(bodyGroup, 2.15, 1.95, 1.9, 1.25, 0.975, -0.3, mainFacadeMat, enableShadows);
      // Connecting skybridge atrium
      addBox(bodyGroup, 1.2, 0.85, 1.1, 0.05, 1.45, -0.4, palette.glass, enableShadows);
      // Roof parapets
      addBox(bodyGroup, 2.36, 0.12, 1.96, -1.15, 2.6, -0.45, palette.roofStone, false);
      addBox(bodyGroup, 2.26, 0.12, 2.02, 1.25, 2.0, -0.3, palette.roofStone, false);
      // Rooftop helipad on East tower
      const heli = new THREE.Mesh(
        new THREE.PlaneGeometry(1.45, 1.45),
        new THREE.MeshStandardMaterial({
          map: palette.helipadTex,
          roughness: 0.82,
          metalness: 0.04,
        })
      );
      heli.rotation.x = -Math.PI / 2;
      heli.position.set(1.25, 2.08, -0.3);
      bodyGroup.add(heli);
      // Ambulance arrival portico canopy
      addBox(bodyGroup, 1.8, 0.14, 0.9, 0, 0.85, 1.85, palette.concreteDark, enableShadows);
      addBox(bodyGroup, 0.12, 0.85, 0.12, -0.78, 0.425, 2.15, palette.concrete, false);
      addBox(bodyGroup, 0.12, 0.85, 0.12, 0.78, 0.425, 2.15, palette.concrete, false);
      // Architectural terracotta medical cross emblem on main roof
      addBox(bodyGroup, 0.68, 0.1, 0.22, -1.15, 2.71, -0.45, palette.terracotta, false);
      addBox(bodyGroup, 0.22, 0.1, 0.68, -1.15, 2.71, -0.45, palette.terracotta, false);
      topY = 3.2;
      break;
    }

    case 'hospital_wing': {
      // 2-tier clean architectural trauma / specialty wing
      addBox(bodyGroup, 3.6, 0.9, 2.5, 0, 0.45, 0, mainFacadeMat, enableShadows);
      addBox(bodyGroup, 2.45, 1.75, 1.65, -0.35, 0.875, -0.2, mainFacadeMat, enableShadows);
      addBox(bodyGroup, 2.58, 0.12, 1.78, -0.35, 1.8, -0.2, palette.roofStone, false);
      // Glass entrance lobby bay
      addBox(bodyGroup, 1.25, 0.78, 0.5, 0.9, 0.39, 1.22, palette.glass, false);
      // Terracotta medical cross emblem
      addBox(bodyGroup, 0.56, 0.08, 0.18, -0.35, 1.9, -0.2, palette.terracotta, false);
      addBox(bodyGroup, 0.18, 0.08, 0.56, -0.35, 1.9, -0.2, palette.terracotta, false);
      topY = 2.45;
      break;
    }

    case 'cold_chain': {
      // Insulated pharmaceutical & vaccine depot with twin rooftop chillers
      addBox(bodyGroup, 3.4, 1.35, 2.35, 0, 0.675, 0, solidWallMat, enableShadows);
      addBox(bodyGroup, 3.52, 0.12, 2.48, 0, 1.4, 0, palette.roofStone, enableShadows);
      // Twin HVAC thermal chiller boxes
      addBox(bodyGroup, 0.75, 0.42, 0.65, -0.75, 1.66, 0, palette.steelLight, enableShadows);
      addBox(bodyGroup, 0.75, 0.42, 0.65, 0.45, 1.66, 0, palette.steelLight, enableShadows);
      // Loading bay dock apron
      addBox(bodyGroup, 1.6, 0.58, 0.45, 0, 0.29, 1.3, palette.concreteDark, false);
      topY = 2.35;
      break;
    }

    case 'bridge': {
      // Architectural Riverfront Arterial Bridge spanning the Narmada River along Z axis!
      const deckW = 2.5;
      const deckL = 5.4;
      // Stone bank abutments
      addBox(bodyGroup, deckW + 0.5, 0.75, 1.0, 0, 0.375, -2.25, palette.concreteDark, enableShadows);
      addBox(bodyGroup, deckW + 0.5, 0.75, 1.0, 0, 0.375, 2.25, palette.concreteDark, enableShadows);
      // Twin river piers
      addBox(bodyGroup, 2.2, 0.78, 0.38, 0, 0.39, -0.95, palette.concrete, enableShadows);
      addBox(bodyGroup, 2.2, 0.78, 0.38, 0, 0.39, 0.95, palette.concrete, enableShadows);
      // Elevated asphalt road deck
      addBox(bodyGroup, deckW, 0.24, deckL, 0, 0.86, 0, palette.charcoal, enableShadows);
      // Clean limestone side parapets
      addBox(bodyGroup, 0.18, 0.34, deckL, -deckW / 2 + 0.08, 1.05, 0, solidWallMat, enableShadows);
      addBox(bodyGroup, 0.18, 0.34, deckL, deckW / 2 - 0.08, 1.05, 0, solidWallMat, enableShadows);
      // Status indicator edge ribbons along bridge parapets
      addBox(bodyGroup, 0.08, 0.14, deckL - 0.4, -deckW / 2 - 0.02, 1.06, 0, plinthBorderMat, false);
      addBox(bodyGroup, 0.08, 0.14, deckL - 0.4, deckW / 2 + 0.02, 1.06, 0, plinthBorderMat, false);
      // Twin signature cable-stayed architectural pylons
      for (const sx of [-deckW / 2 + 0.08, deckW / 2 - 0.08]) {
        addBox(bodyGroup, 0.22, 2.1, 0.26, sx, 1.85, 0, solidWallMat, enableShadows);
      }
      addBox(bodyGroup, deckW + 0.1, 0.18, 0.22, 0, 2.72, 0, palette.steelLight, enableShadows);
      topY = 3.1;
      break;
    }

    case 'ring_road': {
      // Sculpted Ring Road Interchange Hub with elevated circular viaduct + olive center island
      const ringGeo = new THREE.TorusGeometry(1.55, 0.34, 10, 32);
      const ringMesh = new THREE.Mesh(ringGeo, palette.charcoal);
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.scale.set(1, 1, 0.42);
      ringMesh.position.y = 0.56;
      ringMesh.castShadow = enableShadows;
      ringMesh.receiveShadow = true;
      bodyGroup.add(ringMesh);
      // Center landscaped olive island & stone civic column
      addCylinder(bodyGroup, 1.05, 1.12, 0.22, 24, 0, 0.11, 0, palette.oliveAccent, false);
      addCylinder(bodyGroup, 0.24, 0.32, 0.95, 16, 0, 0.52, 0, solidWallMat, enableShadows);
      // 4 approach piers
      for (const [rx, rz] of [
        [0, -1.75],
        [0, 1.75],
        [-1.95, 0],
        [1.95, 0],
      ]) {
        addBox(bodyGroup, rx === 0 ? 0.85 : 0.7, 0.48, rz === 0 ? 0.85 : 0.7, rx, 0.24, rz, palette.concrete, enableShadows);
      }
      topY = 1.9;
      break;
    }

    case 'traffic_ctrl': {
      // Smart Traffic Signal Control Center with glazed observation deck
      addBox(bodyGroup, 2.6, 1.15, 2.1, 0, 0.575, 0, mainFacadeMat, enableShadows);
      addBox(bodyGroup, 2.1, 0.65, 1.65, 0, 1.48, 0, palette.glass, enableShadows);
      addBox(bodyGroup, 2.35, 0.14, 1.9, 0, 1.88, 0, palette.roofStone, enableShadows);
      // Rooftop telemetry mast
      addCylinder(bodyGroup, 0.05, 0.09, 0.95, 8, 0.5, 2.38, -0.35, palette.steel, enableShadows);
      topY = 2.85;
      break;
    }

    case 'overpass': {
      // Elevated East Freight & Ambulance Viaduct Overpass
      const spanW = 4.6;
      addBox(bodyGroup, spanW, 0.24, 1.75, 0, 1.15, 0, palette.charcoal, enableShadows);
      addBox(bodyGroup, spanW, 0.24, 0.16, 0, 1.32, -0.82, solidWallMat, enableShadows);
      addBox(bodyGroup, spanW, 0.24, 0.16, 0, 1.32, 0.82, solidWallMat, enableShadows);
      // 3 concrete viaduct piers
      for (const px of [-1.6, 0, 1.6]) {
        addBox(bodyGroup, 0.36, 1.05, 1.35, px, 0.525, 0, palette.concreteDark, enableShadows);
      }
      // Subtle lower ramp shoulders
      addBox(bodyGroup, 0.8, 0.58, 1.65, -2.1, 0.29, 0, palette.concrete, false);
      addBox(bodyGroup, 0.8, 0.58, 1.65, 2.1, 0.29, 0, palette.concrete, false);
      topY = 2.05;
      break;
    }

    case 'fiber_exchange': {
      // Fortified Core Fiber Exchange & Data Center
      addBox(bodyGroup, 3.6, 1.85, 2.45, 0, 0.925, 0, solidWallMat, enableShadows);
      // Vertical architectural concrete fins along front facade
      for (let i = -3; i <= 3; i++) {
        addBox(bodyGroup, 0.14, 1.75, 0.18, i * 0.48, 0.9, 1.26, palette.concreteDark, false);
      }
      // Rooftop cooling penthouse + microwave dish drums
      addBox(bodyGroup, 1.8, 0.44, 1.25, -0.55, 2.07, 0, palette.steel, enableShadows);
      addCylinder(bodyGroup, 0.36, 0.36, 0.18, 16, 1.05, 2.28, -0.3, palette.steelLight, enableShadows);
      addCylinder(bodyGroup, 0.08, 0.1, 0.5, 8, 1.05, 2.02, -0.3, palette.steel, false);
      topY = 2.95;
      break;
    }

    case 'telecom_tower':
    case 'telecom_relay': {
      const isTall = parcel.archetype === 'telecom_tower';
      const towerH = isTall ? 4.4 : 3.5;
      // Base equipment shelter
      addBox(bodyGroup, 1.65, 0.88, 1.45, -0.75, 0.44, 0.45, solidWallMat, enableShadows);
      addBox(bodyGroup, 1.75, 0.1, 1.55, -0.75, 0.92, 0.45, palette.concreteDark, false);
      // Tapered architectural communications mast
      addCylinder(bodyGroup, 0.12, 0.36, towerH, 8, 0.45, towerH / 2, -0.15, palette.steelLight, enableShadows);
      // Dual circular antenna gallery decks
      addCylinder(bodyGroup, 0.62, 0.56, 0.14, 16, 0.45, towerH * 0.64, -0.15, palette.steel, enableShadows);
      addCylinder(bodyGroup, 0.46, 0.42, 0.14, 16, 0.45, towerH * 0.84, -0.15, palette.steel, enableShadows);
      // 3 directional 5G / radio panel sectors around upper gallery
      for (let a = 0; a < 3; a++) {
        const ang = (a / 3) * Math.PI * 2;
        const px = 0.45 + Math.cos(ang) * 0.48;
        const pz = -0.15 + Math.sin(ang) * 0.48;
        const panel = addBox(bodyGroup, 0.14, 0.48, 0.24, px, towerH * 0.84, pz, solidWallMat, false);
        panel.rotation.y = -ang;
      }
      // Top spire needle
      addCylinder(bodyGroup, 0.02, 0.06, 0.8, 8, 0.45, towerH + 0.4, -0.15, palette.terracotta, false);
      topY = towerH + 0.9;
      break;
    }

    case 'emergency_hq': {
      // Integrated 112 Emergency Command Center
      addBox(bodyGroup, 3.6, 1.25, 2.45, 0, 0.625, 0, mainFacadeMat, enableShadows);
      addBox(bodyGroup, 2.3, 0.95, 1.7, -0.35, 1.72, -0.15, mainFacadeMat, enableShadows);
      // Terracotta civic command cornice
      addBox(bodyGroup, 3.72, 0.12, 2.56, 0, 1.28, 0, palette.terracotta, false);
      addBox(bodyGroup, 2.42, 0.1, 1.82, -0.35, 2.24, -0.15, palette.roofStone, false);
      // Comms radome / dispatch antenna
      addCylinder(bodyGroup, 0.28, 0.34, 0.45, 14, 0.75, 2.46, -0.15, solidWallMat, enableShadows);
      addCylinder(bodyGroup, 0.04, 0.07, 0.75, 8, -0.85, 2.65, -0.15, palette.steel, false);
      topY = 3.05;
      break;
    }

    case 'fire_station': {
      // Central Fire & Rescue Station with 3 vehicle bays + vertical hose tower
      addBox(bodyGroup, 3.2, 1.35, 2.25, -0.4, 0.675, 0, mainFacadeMat, enableShadows);
      addBox(bodyGroup, 3.3, 0.12, 2.38, -0.4, 1.4, 0, palette.roofStone, false);
      // 3 apparatus bay doors with terracotta civic headers
      for (const bx of [-1.25, -0.4, 0.45]) {
        addBox(bodyGroup, 0.62, 0.76, 0.12, bx, 0.38, 1.14, palette.charcoal, false);
        addBox(bodyGroup, 0.68, 0.12, 0.16, bx, 0.82, 1.15, palette.terracotta, false);
      }
      // Signature vertical fire hose-drying tower
      addBox(bodyGroup, 0.88, 2.55, 0.88, 1.55, 1.275, -0.45, solidWallMat, enableShadows);
      addBox(bodyGroup, 0.98, 0.14, 0.98, 1.55, 2.6, -0.45, palette.terracotta, enableShadows);
      topY = 2.85;
      break;
    }

    case 'repair_depot':
    case 'civil_defence': {
      // Utility Rapid Repair Depot / Civil Defence Staging Complex
      addBox(bodyGroup, 2.95, 1.35, 2.15, -0.55, 0.675, -0.15, solidWallMat, enableShadows);
      addBox(bodyGroup, 3.08, 0.12, 2.28, -0.55, 1.4, -0.15, palette.steelLight, enableShadows);
      // Clerestory roof ridge
      addBox(bodyGroup, 2.4, 0.32, 0.85, -0.55, 1.6, -0.15, palette.concreteDark, enableShadows);
      // Side vehicle service bay canopy + staged supply modules
      addBox(bodyGroup, 1.1, 0.1, 2.0, 1.55, 0.92, -0.15, palette.steel, enableShadows);
      addBox(bodyGroup, 0.1, 0.92, 0.1, 2.02, 0.46, -1.02, palette.steel, false);
      addBox(bodyGroup, 0.1, 0.92, 0.1, 2.02, 0.46, 0.72, palette.steel, false);
      addBox(bodyGroup, 0.72, 0.48, 0.55, 1.45, 0.24, -0.35, palette.oliveAccent, enableShadows);
      addBox(bodyGroup, 0.62, 0.42, 0.55, 1.45, 0.21, 0.35, palette.terracotta, enableShadows);
      topY = 2.25;
      break;
    }
  }

  // Restrained rooftop architectural status beacon (small faceted marker pin)
  const statusBeaconMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24, 0),
    statusBeaconMat
  );
  statusBeaconMesh.position.set(0, topY + 0.35, 0);
  statusBeaconMesh.castShadow = false;
  rootGroup.add(statusBeaconMesh);

  // Compact portable generator 3D unit positioned neatly on lot corner apron (toggled when active)
  const generatorGroup = new THREE.Group();
  generatorGroup.position.set(parcel.lotWidth * 0.38, 0.16, parcel.lotDepth * 0.36);
  addBox(generatorGroup, 0.82, 0.46, 0.48, 0, 0.23, 0, palette.generatorBody, enableShadows);
  addBox(generatorGroup, 0.68, 0.1, 0.36, 0, 0.5, 0, palette.steel, false);
  addCylinder(generatorGroup, 0.04, 0.04, 0.32, 6, 0.26, 0.62, -0.1, palette.charcoal, false);
  generatorGroup.visible = false;
  rootGroup.add(generatorGroup);

  // Crisp architectural micro-label sprite positioned cleanly above building crown
  const labelCanvas = document.createElement('canvas');
  labelCanvas.width = 256;
  labelCanvas.height = 96;
  drawNodeBadgeCanvas(labelCanvas, node.code, 'OPERATIONAL', false, false, false);
  const labelTexture = new THREE.CanvasTexture(labelCanvas);
  labelTexture.colorSpace = THREE.SRGBColorSpace;
  const labelSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: labelTexture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    })
  );
  labelSprite.scale.set(2.55, 0.96, 1);
  labelSprite.position.set(0, topY + 1.02, 0);
  labelSprite.renderOrder = 20;
  rootGroup.add(labelSprite);

  // Dedicated simplified raycast hitbox covering entire parcel volume
  const hitHeight = Math.max(2.4, topY + 0.75);
  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(parcel.lotWidth * 1.04, hitHeight, parcel.lotDepth * 1.04),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.set(0, hitHeight / 2, 0);
  hitMesh.userData.nodeId = node.id;
  rootGroup.add(hitMesh);

  return {
    nodeId: node.id,
    code: node.code,
    parcel,
    rootGroup,
    bodyGroup,
    hitMesh,
    plinthBorderMat,
    statusBeaconMat,
    statusBeaconMesh,
    facadeMaterials,
    selectionRingMesh,
    hoverRingMesh,
    generatorGroup,
    labelSprite,
    labelTexture,
    labelCanvas,
    lastLabelKey: `${node.code}:OPERATIONAL:0:0:0`,
    anchorWorld: new THREE.Vector3(parcel.x, topY + 0.18, parcel.z),
  };
}

/**
 * Recursively dispose all GPU resources inside a Three.js scene/group on unmount.
 */
export function disposeSceneResources(root: THREE.Object3D): void {
  const disposedGeometries = new Set<THREE.BufferGeometry>();
  const disposedMaterials = new Set<THREE.Material>();
  const disposedTextures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const anyObj = obj as unknown as {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };
    if (anyObj.geometry && !disposedGeometries.has(anyObj.geometry)) {
      anyObj.geometry.dispose();
      disposedGeometries.add(anyObj.geometry);
    }
    if (anyObj.material) {
      const mats = Array.isArray(anyObj.material)
        ? anyObj.material
        : [anyObj.material];
      for (const m of mats) {
        if (disposedMaterials.has(m)) continue;
        const std = m as unknown as Record<string, unknown>;
        for (const key of [
          'map',
          'alphaMap',
          'roughnessMap',
          'metalnessMap',
          'normalMap',
          'emissiveMap',
          'aoMap',
        ]) {
          const tex = std[key];
          if (tex && tex instanceof THREE.Texture && !disposedTextures.has(tex)) {
            tex.dispose();
            disposedTextures.add(tex);
          }
        }
        m.dispose();
        disposedMaterials.add(m);
      }
    }
  });
}
