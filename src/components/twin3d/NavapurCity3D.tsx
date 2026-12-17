import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Crosshair,
  Layers,
  Maximize2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  traceNodeDependencies,
  type FailureImpactPreview,
} from '../../engine/graphLayout.ts';
import type {
  EdgeTickState,
  InfraCategory,
  InfraEdge,
  InfraNode,
  NodeStatus,
} from '../../engine/types.ts';
import {
  NetworkGraph,
  type DependencyFilterMode,
  type HealthOverlayMode,
} from '../NetworkGraph.tsx';
import {
  buildNodeBuilding,
  createBuildingPalette,
  disposeSceneResources,
  drawNodeBadgeCanvas,
  STATUS_VISUALS,
  type NodeBuildingRig,
} from './buildingFactory.ts';
import {
  generateContextualBlocks,
  generateTreeSpots,
  NAVAPUR_PARKS,
  NAVAPUR_ROADS,
  PARCEL_BY_NODE_ID,
  RIVER_CENTERLINE,
  RIVER_HALF_WIDTH,
} from './cityPlan.ts';

export type TwinDependencyDisplay =
  | 'focused'
  | 'all'
  | 'upstream'
  | 'downstream'
  | 'critical';

export interface NavapurCity3DProps {
  nodes: InfraNode[];
  edges: InfraEdge[];
  tickNodeStates: Record<
    string,
    {
      status: NodeStatus;
      serviceLevel: number;
      baseHealth: number;
      backupRemaining: number;
      powerSatisfaction: number;
      waterSatisfaction: number;
    }
  >;
  tickEdgeStates?: Record<string, EdgeTickState>;
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  activeGeneratorNodeIds?: string[];
  repairingNodeIds?: string[];
  originFaultNodeIds?: string[];
  visibleCategories?: Set<InfraCategory>;
  overlayMode?: HealthOverlayMode;
  dependencyFilter?: DependencyFilterMode;
  onChangeDependencyFilter?: (mode: DependencyFilterMode) => void;
  criticalityScores?: Record<string, number>;
  previewImpact?: FailureImpactPreview | null;
  focusRequest?: { nodeId: string; nonce: number } | null;
  isPlaying?: boolean;
}

interface EdgeRig {
  edge: InfraEdge;
  curve: THREE.QuadraticBezierCurve3;
  tubeMesh: THREE.Mesh;
  tubeMat: THREE.MeshStandardMaterial;
  beadMesh: THREE.Mesh;
  beadMat: THREE.MeshBasicMaterial;
  beadPhase: number;
  animateBead: boolean;
}

interface HoverTooltipState {
  nodeId: string;
  x: number;
  y: number;
}

const DEFAULT_CAMERA_POS = new THREE.Vector3(38, 33, 38);
const DEFAULT_TARGET = new THREE.Vector3(0, 0, 1.2);
const DEFAULT_ZOOM = 1.08;
const FRUSTUM_SIZE = 44;

function detectSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '');
    return /SwiftShader|llvmpipe|Software|ANGLE.*Microsoft Basic Render/i.test(renderer);
  } catch {
    return false;
  }
}

function buildRiverGeometry(): { waterGeo: THREE.BufferGeometry; bankGeo: THREE.BufferGeometry } {
  const pts = RIVER_CENTERLINE.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(pts);
  const segs = 64;

  const makeRibbon = (halfW: number, y: number): THREE.BufferGeometry => {
    const positions: number[] = [];
    const indices: number[] = [];
    const normals: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = curve.getPoint(t);
      const tan = curve.getTangent(t).normalize();
      const perpX = -tan.z;
      const perpZ = tan.x;

      positions.push(p.x - perpX * halfW, y, p.z - perpZ * halfW);
      positions.push(p.x + perpX * halfW, y, p.z + perpZ * halfW);
      normals.push(0, 1, 0, 0, 1, 0);

      if (i < segs) {
        const base = i * 2;
        indices.push(base, base + 2, base + 1);
        indices.push(base + 1, base + 2, base + 3);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setIndex(indices);
    return geo;
  };

  return {
    bankGeo: makeRibbon(RIVER_HALF_WIDTH + 0.48, 0.012),
    waterGeo: makeRibbon(RIVER_HALF_WIDTH, 0.022),
  };
}

export const NavapurCity3D: React.FC<NavapurCity3DProps> = ({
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
  overlayMode = 'status',
  dependencyFilter = 'all',
  onChangeDependencyFilter,
  criticalityScores = {},
  previewImpact = null,
  focusRequest = null,
  isPlaying = false,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);
  const [edgeMode, setEdgeMode] = useState<TwinDependencyDisplay>('focused');
  const [hovered, setHovered] = useState<HoverTooltipState | null>(null);

  // Refs to share latest React state with the imperative Three.js scene without rebuilding it
  const sceneStateRef = useRef({
    nodes,
    edges,
    tickNodeStates,
    tickEdgeStates,
    selectedNodeId,
    activeGeneratorNodeIds,
    repairingNodeIds,
    originFaultNodeIds,
    visibleCategories,
    overlayMode,
    criticalityScores,
    previewImpact,
    edgeMode,
    isPlaying,
  });

  sceneStateRef.current = {
    nodes,
    edges,
    tickNodeStates,
    tickEdgeStates,
    selectedNodeId,
    activeGeneratorNodeIds,
    repairingNodeIds,
    originFaultNodeIds,
    visibleCategories,
    overlayMode,
    criticalityScores,
    previewImpact,
    edgeMode,
    isPlaying,
  };

  const onSelectNodeRef = useRef(onSelectNode);
  onSelectNodeRef.current = onSelectNode;

  // Imperative camera/render helpers exposed to React HUD buttons
  const controlsApiRef = useRef<{
    zoomBy: (factor: number) => void;
    resetCamera: () => void;
    focusNode: (nodeId: string) => void;
    syncVisuals: () => void;
  } | null>(null);

  const nodeMap = useMemo(
    () => new Map<string, InfraNode>(nodes.map((n) => [n.id, n])),
    [nodes]
  );

  // Sync external focus requests (e.g. search or clicking an upstream/downstream link in inspector)
  useEffect(() => {
    if (!focusRequest || viewMode !== '3d') return;
    controlsApiRef.current?.focusNode(focusRequest.nodeId);
  }, [focusRequest, viewMode]);

  // Sync live simulation / selection / filter changes directly into the existing 3D scene
  useEffect(() => {
    if (viewMode !== '3d') return;
    controlsApiRef.current?.syncVisuals();
  }, [
    viewMode,
    tickNodeStates,
    tickEdgeStates,
    selectedNodeId,
    activeGeneratorNodeIds,
    repairingNodeIds,
    originFaultNodeIds,
    visibleCategories,
    overlayMode,
    previewImpact,
    edgeMode,
    isPlaying,
  ]);

  // Build Three.js scene ONCE when mounted in 3D mode
  useEffect(() => {
    if (viewMode !== '3d') return;
    const container = mountRef.current;
    if (!container || typeof window === 'undefined') return;

    let renderer: THREE.WebGLRenderer;
    try {
      // Quick software probe via temp context-safe renderer setup
      const probeCanvas = document.createElement('canvas');
      const probeGl =
        probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (!probeGl) {
        setWebglUnavailable(true);
        return;
      }
      const isSoftwareGl = detectSoftwareWebGL(probeGl);

      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: isSoftwareGl ? 'default' : 'high-performance',
      });
      renderer.setPixelRatio(
        isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
      );
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.02;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setClearColor(0xf5f3eb, 1);

      const width = Math.max(container.clientWidth, 320);
      const height = Math.max(container.clientHeight, 320);
      renderer.setSize(width, height);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.touchAction = 'none';
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0xf5f3eb);
      scene.fog = new THREE.Fog(0xf5f3eb, 76, 152);

      // PMREM neutral studio environment for crisp architectural limestone & brushed steel shading
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.38;
      pmrem.dispose();

      // Orthographic Isometric Camera
      const aspect = width / height;
      const camera = new THREE.OrthographicCamera(
        (-FRUSTUM_SIZE * aspect) / 2,
        (FRUSTUM_SIZE * aspect) / 2,
        FRUSTUM_SIZE / 2,
        -FRUSTUM_SIZE / 2,
        -120,
        260
      );
      camera.position.copy(DEFAULT_CAMERA_POS);
      camera.zoom = DEFAULT_ZOOM;
      camera.lookAt(DEFAULT_TARGET);
      camera.updateProjectionMatrix();

      // Smooth OrbitControls (zoom, rotate, pan across ground plane)
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.copy(DEFAULT_TARGET);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.screenSpacePanning = false;
      controls.minPolarAngle = 0.34;
      controls.maxPolarAngle = 1.18;
      controls.minZoom = 0.62;
      controls.maxZoom = 2.8;
      controls.rotateSpeed = 0.72;
      controls.panSpeed = 0.85;
      controls.zoomSpeed = 0.9;
      controls.update();

      // Architectural Lighting: Warm sun key + cool sky/stone hemisphere + gentle counter-fill
      const hemi = new THREE.HemisphereLight(0xf2f6f8, 0xd8d2c2, 0.78);
      hemi.position.set(0, 50, 0);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.5);
      keyLight.position.set(34, 48, 22);
      keyLight.castShadow = !isSoftwareGl;
      if (!isSoftwareGl) {
        keyLight.shadow.mapSize.width = 2048;
        keyLight.shadow.mapSize.height = 2048;
        keyLight.shadow.camera.near = 5;
        keyLight.shadow.camera.far = 140;
        keyLight.shadow.camera.left = -42;
        keyLight.shadow.camera.right = 42;
        keyLight.shadow.camera.top = 34;
        keyLight.shadow.camera.bottom = -34;
        keyLight.shadow.bias = -0.0004;
        keyLight.shadow.normalBias = 0.025;
        keyLight.shadow.radius = 2.5;
      }
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0xe4eaed, 0.38);
      fillLight.position.set(-28, 20, -24);
      scene.add(fillLight);

      const maxAniso = isSoftwareGl
        ? 1
        : Math.min(8, renderer.capabilities.getMaxAnisotropy());
      const palette = createBuildingPalette(maxAniso);

      // 1. Extended warm-ivory natural terrain ground (dissolves cleanly into horizon fog)
      const outerGround = new THREE.Mesh(
        new THREE.PlaneGeometry(280, 280),
        new THREE.MeshStandardMaterial({
          color: 0xf1efe5,
          roughness: 0.96,
          metalness: 0.0,
        })
      );
      outerGround.rotation.x = -Math.PI / 2;
      outerGround.position.y = -0.03;
      outerGround.receiveShadow = true;
      scene.add(outerGround);

      // Subtle raised Navapur urban district base table
      const cityPad = new THREE.Mesh(
        new THREE.BoxGeometry(72, 0.06, 51),
        new THREE.MeshStandardMaterial({
          color: 0xeae6d9,
          roughness: 0.94,
          metalness: 0.01,
        })
      );
      cityPad.position.set(0, -0.03, 0.5);
      cityPad.receiveShadow = true;
      scene.add(cityPad);

      // 2. Winding Narmada River Channel & Limestone Embankments
      const { waterGeo, bankGeo } = buildRiverGeometry();
      const riverBank = new THREE.Mesh(
        bankGeo,
        new THREE.MeshStandardMaterial({
          color: 0xd4cebe,
          roughness: 0.9,
          metalness: 0.02,
        })
      );
      riverBank.receiveShadow = true;
      scene.add(riverBank);

      const riverWater = new THREE.Mesh(
        waterGeo,
        new THREE.MeshStandardMaterial({
          color: 0x7b959e,
          roughness: 0.26,
          metalness: 0.14,
        })
      );
      riverWater.receiveShadow = true;
      scene.add(riverWater);

      // 3. Muted Olive Civic Parks & Greenways
      const parkMat = new THREE.MeshStandardMaterial({
        color: 0x8e9574,
        roughness: 0.92,
        metalness: 0.0,
      });
      const parkCurbMat = new THREE.MeshStandardMaterial({
        color: 0xd9d3c3,
        roughness: 0.88,
        metalness: 0.02,
      });
      for (const pk of NAVAPUR_PARKS) {
        const curb = new THREE.Mesh(
          new THREE.BoxGeometry(pk.width + 0.22, 0.05, pk.depth + 0.22),
          parkCurbMat
        );
        curb.position.set(pk.x, 0.025, pk.z);
        curb.receiveShadow = true;
        scene.add(curb);

        const turf = new THREE.Mesh(
          new THREE.BoxGeometry(pk.width, 0.06, pk.depth),
          parkMat
        );
        turf.position.set(pk.x, 0.035, pk.z);
        turf.receiveShadow = true;
        scene.add(turf);
      }

      // 4. Charcoal Road Network
      for (const road of NAVAPUR_ROADS) {
        const dx = road.x2 - road.x1;
        const dz = road.z2 - road.z1;
        const length = Math.hypot(dx, dz);
        const angle = Math.atan2(dx, dz);
        const tex = palette.asphaltTex.clone();
        tex.needsUpdate = true;
        tex.repeat.set(1, Math.max(1, length / 3.4));
        const roadMat = new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.9,
          metalness: 0.04,
        });
        const roadMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(road.width, length),
          roadMat
        );
        roadMesh.rotation.order = 'YXZ';
        roadMesh.rotation.x = -Math.PI / 2;
        roadMesh.rotation.z = -angle;
        roadMesh.position.set(
          (road.x1 + road.x2) / 2,
          road.isArterial ? 0.036 : 0.03,
          (road.z1 + road.z2) / 2
        );
        roadMesh.receiveShadow = true;
        scene.add(roadMesh);
      }

      // 5. Instanced Contextual Urban Fabric Blocks (Warm Limestone & Concrete)
      const ctxBlocks = generateContextualBlocks();
      if (ctxBlocks.length > 0) {
        const blockGeo = new THREE.BoxGeometry(1, 1, 1);
        const blockMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.88,
          metalness: 0.03,
        });
        const blockInst = new THREE.InstancedMesh(
          blockGeo,
          blockMat,
          ctxBlocks.length
        );
        blockInst.castShadow = !isSoftwareGl;
        blockInst.receiveShadow = true;

        const blockTones = [
          new THREE.Color(0xe5e0d2),
          new THREE.Color(0xdcd6c6),
          new THREE.Color(0xd3cdbd),
        ];
        const dummy = new THREE.Object3D();
        ctxBlocks.forEach((b, idx) => {
          dummy.position.set(b.x, b.height / 2, b.z);
          dummy.rotation.set(0, b.rotationY, 0);
          dummy.scale.set(b.width, b.height, b.depth);
          dummy.updateMatrix();
          blockInst.setMatrixAt(idx, dummy.matrix);
          blockInst.setColorAt(idx, blockTones[b.toneIndex % blockTones.length]);
        });
        blockInst.instanceMatrix.needsUpdate = true;
        if (blockInst.instanceColor) blockInst.instanceColor.needsUpdate = true;
        blockInst.computeBoundingSphere();
        scene.add(blockInst);
      }

      // 6. Instanced Muted Olive Trees (Trunks + Architectural Foliage Canopies)
      const treeSpots = generateTreeSpots();
      if (treeSpots.length > 0) {
        const trunkGeo = new THREE.CylinderGeometry(0.055, 0.08, 0.42, 6);
        const trunkMat = new THREE.MeshStandardMaterial({
          color: 0x6b6052,
          roughness: 0.92,
          metalness: 0.0,
        });
        const canopyGeo = new THREE.DodecahedronGeometry(0.36, 1);
        const canopyMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.86,
          metalness: 0.02,
        });

        const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
        const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeSpots.length);
        canopies.castShadow = !isSoftwareGl;
        canopies.receiveShadow = true;

        const oliveTones = [
          new THREE.Color(0x737b56),
          new THREE.Color(0x646c4b),
          new THREE.Color(0x828865),
        ];
        const dummy = new THREE.Object3D();
        treeSpots.forEach((t, idx) => {
          dummy.position.set(t.x, 0.21 * t.scale, t.z);
          dummy.rotation.set(0, idx * 0.7, 0);
          dummy.scale.setScalar(t.scale);
          dummy.updateMatrix();
          trunks.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(t.x, 0.62 * t.scale, t.z);
          dummy.scale.set(t.scale, t.scale * 1.12, t.scale);
          dummy.updateMatrix();
          canopies.setMatrixAt(idx, dummy.matrix);
          canopies.setColorAt(idx, oliveTones[t.variant % oliveTones.length]);
        });
        trunks.instanceMatrix.needsUpdate = true;
        canopies.instanceMatrix.needsUpdate = true;
        if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
        trunks.computeBoundingSphere();
        canopies.computeBoundingSphere();
        scene.add(trunks);
        scene.add(canopies);
      }

      // 7. Build all 24 Real Navapur Infrastructure Assets
      const buildingRigs = new Map<string, NodeBuildingRig>();
      const hitMeshes: THREE.Mesh[] = [];
      for (const node of sceneStateRef.current.nodes) {
        const parcel = PARCEL_BY_NODE_ID[node.id];
        if (!parcel) continue;
        const rig = buildNodeBuilding(node, parcel, palette, !isSoftwareGl);
        buildingRigs.set(node.id, rig);
        hitMeshes.push(rig.hitMesh);
        scene.add(rig.rootGroup);
      }

      // 8. Build all 52 Real Dependency Curves (EDGE-01..EDGE-52)
      const edgeRigs: EdgeRig[] = [];
      const beadGeo = new THREE.SphereGeometry(0.14, 10, 10);
      for (let i = 0; i < sceneStateRef.current.edges.length; i++) {
        const edge = sceneStateRef.current.edges[i];
        const srcRig = buildingRigs.get(edge.sourceId);
        const dstRig = buildingRigs.get(edge.targetId);
        if (!srcRig || !dstRig) continue;

        const p0 = srcRig.anchorWorld.clone();
        const p2 = dstRig.anchorWorld.clone();
        const dist = p0.distanceTo(p2);
        const arcLift = Math.min(6.4, 1.55 + dist * 0.14);
        const mid = new THREE.Vector3(
          (p0.x + p2.x) * 0.5,
          Math.max(p0.y, p2.y) + arcLift,
          (p0.z + p2.z) * 0.5
        );

        const curve = new THREE.QuadraticBezierCurve3(p0, mid, p2);
        const tubeGeo = new THREE.TubeGeometry(curve, 22, 0.068, 6, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: 0x8d8b7e,
          emissive: 0x000000,
          emissiveIntensity: 0.0,
          transparent: true,
          opacity: 0.55,
          roughness: 0.5,
          metalness: 0.1,
          depthWrite: false,
        });
        const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
        tubeMesh.visible = false;
        tubeMesh.renderOrder = 5;
        scene.add(tubeMesh);

        const beadMat = new THREE.MeshBasicMaterial({
          color: 0xb66d50,
          transparent: true,
          opacity: 0.9,
        });
        const beadMesh = new THREE.Mesh(beadGeo, beadMat);
        beadMesh.visible = false;
        beadMesh.renderOrder = 8;
        scene.add(beadMesh);

        edgeRigs.push({
          edge,
          curve,
          tubeMesh,
          tubeMat,
          beadMesh,
          beadMat,
          beadPhase: (i * 0.17) % 1,
          animateBead: false,
        });
      }

      // Smooth camera transition targets (cancelled immediately when user drags/zooms)
      let camAnimActive = false;
      const goalTarget = DEFAULT_TARGET.clone();
      const goalPos = DEFAULT_CAMERA_POS.clone();
      let goalZoom = DEFAULT_ZOOM;

      const cancelCamAnim = () => {
        camAnimActive = false;
      };
      controls.addEventListener('start', cancelCamAnim);

      // Software-WebGL-safe frame pacing
      let rafId = 0;
      let disposed = false;
      let needsRender = true;
      let hasAnimatedBeads = false;
      let hoveredNodeId: string | null = null;
      const clock = new THREE.Clock();
      const tmpColor = new THREE.Color();
      const tmpVec = new THREE.Vector3();

      const requestRender = () => {
        needsRender = true;
      };
      controls.addEventListener('change', requestRender);

      const afterDraw = () => {
        if (!isSoftwareGl) return;
        const gl = renderer.getContext();
        if (gl instanceof WebGL2RenderingContext) {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          if (sync) {
            gl.flush();
            gl.deleteSync(sync);
          }
        }
      };

      // In-place visual state sync driven 100% by CASCADE simulation snapshot
      const syncVisuals = () => {
        const st = sceneStateRef.current;
        const originSet = new Set(st.originFaultNodeIds);
        const genSet = new Set(st.activeGeneratorNodeIds);
        const visCats = st.visibleCategories;

        // Precompute critical edge set & selected node dependency sets
        const criticalEdgeIds = new Set<string>();
        for (const e of st.edges) {
          const est = st.tickEdgeStates?.[e.id];
          if (est ? est.isCriticalPath : e.critical) {
            criticalEdgeIds.add(e.id);
          }
        }
        const traced = traceNodeDependencies(
          st.selectedNodeId,
          st.edges,
          criticalEdgeIds
        );

        const previewDirectSet = new Set(
          (st.previewImpact?.directlyAffectedNodes ?? []).map((n) => n.id)
        );
        const previewIndirectSet = new Set(
          (st.previewImpact?.indirectlyAffectedNodes ?? []).map((n) => n.id)
        );

        // Update all 24 building rigs in-place
        for (const node of st.nodes) {
          const rig = buildingRigs.get(node.id);
          if (!rig) continue;

          const live = st.tickNodeStates[node.id];
          const status: NodeStatus = live?.status ?? node.status;
          const isSelected = node.id === st.selectedNodeId;
          const isHovered = node.id === hoveredNodeId;
          const isOrigin = originSet.has(node.id);
          const hasGen = genSet.has(node.id);
          const isVisibleCat = !visCats || visCats.has(node.category);

          const isPreviewTarget = st.previewImpact?.targetNodeId === node.id;
          const isPreviewDirect = previewDirectSet.has(node.id);
          const isPreviewIndirect = previewIndirectSet.has(node.id);

          // Category dim/visibility
          rig.rootGroup.visible = isVisibleCat;

          // Determine visual style based on real simulation status (and preview impact if active)
          let visual = STATUS_VISUALS[status];
          if (isPreviewTarget) {
            visual = STATUS_VISUALS.FAILED;
          } else if (isPreviewDirect) {
            visual = STATUS_VISUALS.CRITICAL;
          } else if (isPreviewIndirect) {
            visual = STATUS_VISUALS.DEGRADED;
          }

          rig.plinthBorderMat.color.setHex(visual.accentHex);
          rig.plinthBorderMat.emissive.setHex(visual.emissiveHex);
          rig.plinthBorderMat.emissiveIntensity = isSelected
            ? Math.max(0.32, visual.emissiveIntensity + 0.14)
            : visual.emissiveIntensity;

          rig.statusBeaconMat.color.setHex(visual.accentHex);
          rig.statusBeaconMat.emissive.setHex(visual.emissiveHex);
          rig.statusBeaconMat.emissiveIntensity = visual.emissiveIntensity + 0.12;
          rig.statusBeaconMesh.scale.setScalar(
            isSelected ? visual.beaconScale * 1.18 : visual.beaconScale
          );

          // Subtle architectural facade tone shift (de-illuminated on FAILED, subtle warmth on CRITICAL)
          tmpColor.setHex(visual.facadeTintHex);
          for (const mat of rig.facadeMaterials) {
            mat.color.copy(tmpColor);
            if (status === 'FAILED') {
              mat.emissive.setHex(0x2a1413);
              mat.emissiveIntensity = 0.08;
            } else if (status === 'RECOVERING') {
              mat.emissive.setHex(0x1b3747);
              mat.emissiveIntensity = 0.12;
            } else if (isSelected) {
              mat.emissive.setHex(0x2b2f21);
              mat.emissiveIntensity = 0.08;
            } else {
              mat.emissive.setHex(0x000000);
              mat.emissiveIntensity = 0;
            }
          }

          // Selection ring & hover ring
          rig.selectionRingMesh.visible = isSelected;
          const selMat = rig.selectionRingMesh.material as THREE.MeshBasicMaterial;
          selMat.color.setHex(
            status === 'FAILED'
              ? 0xa83e3b
              : status === 'CRITICAL'
              ? 0xb66d50
              : 0x777b59
          );
          rig.hoverRingMesh.visible = isHovered && !isSelected;

          // Portable generator unit beside the building
          rig.generatorGroup.visible = hasGen;

          // Redraw crisp node code badge only if state actually changed
          const labelKey = `${node.code}:${status}:${hasGen ? 1 : 0}:${isSelected ? 1 : 0}:${isOrigin ? 1 : 0}`;
          if (rig.lastLabelKey !== labelKey) {
            drawNodeBadgeCanvas(
              rig.labelCanvas,
              node.code,
              status,
              hasGen,
              isSelected,
              isOrigin
            );
            rig.labelTexture.needsUpdate = true;
            rig.lastLabelKey = labelKey;
          }
          rig.labelSprite.scale.set(
            hasGen ? 3.2 : isSelected ? 2.85 : 2.5,
            isSelected ? 1.08 : 0.94,
            1
          );
        }

        // Update all 52 dependency curves in-place
        let anyAnimated = false;
        for (const er of edgeRigs) {
          const e = er.edge;
          const srcNode = st.nodes.find((n) => n.id === e.sourceId);
          const dstNode = st.nodes.find((n) => n.id === e.targetId);
          const catVisible =
            !visCats ||
            ((srcNode ? visCats.has(srcNode.category) : true) &&
              (dstNode ? visCats.has(dstNode.category) : true));

          const eState = st.tickEdgeStates?.[e.id];
          const opState = eState?.operationalState ?? 'NORMAL';
          const isCritical = eState ? eState.isCriticalPath : e.critical;

          const isDirectUp = e.targetId === st.selectedNodeId;
          const isDirectDown = e.sourceId === st.selectedNodeId;
          const isUpstreamTree = traced.upstreamEdgeIds.has(e.id);
          const isDownstreamTree =
            traced.directDownstreamEdgeIds.has(e.id) ||
            traced.indirectDownstreamEdgeIds.has(e.id);
          const isActiveCascade =
            opState === 'FAILED' ||
            opState === 'STRESSED' ||
            opState === 'RECOVERING';

          let show = false;
          if (catVisible) {
            if (st.edgeMode === 'all') {
              show = true;
            } else if (st.edgeMode === 'upstream') {
              show = isUpstreamTree;
            } else if (st.edgeMode === 'downstream') {
              show = isDownstreamTree;
            } else if (st.edgeMode === 'critical') {
              show = isCritical || isActiveCascade;
            } else {
              // 'focused': restrained default — selected node direct/tree connections + active propagation edges
              show = isDirectUp || isDirectDown || isActiveCascade;
            }
          }

          er.tubeMesh.visible = show;
          if (!show) {
            er.beadMesh.visible = false;
            er.animateBead = false;
            continue;
          }

          let colorHex = 0x999587;
          let emissiveHex = 0x000000;
          let opacity = 0.28;
          let animateBead = false;

          if (opState === 'FAILED') {
            colorHex = 0xa83e3b;
            emissiveHex = 0x5c1816;
            opacity = 0.92;
            animateBead = true;
          } else if (opState === 'STRESSED') {
            colorHex = 0xb66d50;
            emissiveHex = 0x6b351e;
            opacity = 0.84;
            animateBead = true;
          } else if (opState === 'RECOVERING') {
            colorHex = 0x3b6e8c;
            emissiveHex = 0x1d4359;
            opacity = 0.88;
            animateBead = true;
          } else if (isDirectUp) {
            colorHex = 0x66734d;
            emissiveHex = 0x2a331d;
            opacity = 0.82;
          } else if (isDirectDown) {
            colorHex = 0x9c6d4e;
            emissiveHex = 0x452b1b;
            opacity = 0.82;
          } else if (st.edgeMode === 'critical' && isCritical) {
            colorHex = 0x777b59;
            opacity = 0.58;
          } else if (isUpstreamTree || isDownstreamTree) {
            colorHex = 0x7f8272;
            opacity = 0.48;
          } else {
            colorHex = 0x9c998b;
            opacity = 0.24;
          }

          er.tubeMat.color.setHex(colorHex);
          er.tubeMat.emissive.setHex(emissiveHex);
          er.tubeMat.emissiveIntensity = emissiveHex ? 0.25 : 0;
          er.tubeMat.opacity = opacity;

          er.animateBead = animateBead && !isSoftwareGl;
          er.beadMesh.visible = er.animateBead;
          if (er.animateBead) {
            er.beadMat.color.setHex(colorHex);
            anyAnimated = true;
          }
        }

        hasAnimatedBeads = anyAnimated;
        requestRender();
      };

      // Expose imperative camera controls
      controlsApiRef.current = {
        zoomBy: (factor: number) => {
          goalTarget.copy(controls.target);
          goalPos.copy(camera.position);
          goalZoom = THREE.MathUtils.clamp(camera.zoom * factor, 0.62, 2.8);
          camAnimActive = true;
          requestRender();
        },
        resetCamera: () => {
          goalTarget.copy(DEFAULT_TARGET);
          goalPos.copy(DEFAULT_CAMERA_POS);
          goalZoom = DEFAULT_ZOOM;
          camAnimActive = true;
          requestRender();
        },
        focusNode: (nodeId: string) => {
          const parcel = PARCEL_BY_NODE_ID[nodeId];
          if (!parcel) return;
          const offset = camera.position.clone().sub(controls.target);
          goalTarget.set(parcel.x, 0.4, parcel.z);
          goalPos.copy(goalTarget).add(offset);
          goalZoom = Math.max(camera.zoom, 1.55);
          camAnimActive = true;
          requestRender();
        },
        syncVisuals,
      };

      // Initial visual sync
      syncVisuals();

      // Raycasting for pointer hover & click (distinguishing orbit drag vs click)
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      let pointerDownX = 0;
      let pointerDownY = 0;
      let lastHoverCheck = 0;

      const pickNodeAtEvent = (e: PointerEvent): string | null => {
        const rect = renderer.domElement.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(hitMeshes, false);
        for (const h of hits) {
          const nid = h.object.userData.nodeId as string | undefined;
          if (!nid) continue;
          const rig = buildingRigs.get(nid);
          if (rig && rig.rootGroup.visible) return nid;
        }
        return null;
      };

      const onPointerDown = (e: PointerEvent) => {
        pointerDownX = e.clientX;
        pointerDownY = e.clientY;
      };

      const onPointerUp = (e: PointerEvent) => {
        const moved = Math.hypot(
          e.clientX - pointerDownX,
          e.clientY - pointerDownY
        );
        if (moved > 5) return; // User dragged camera
        const picked = pickNodeAtEvent(e);
        if (picked) {
          onSelectNodeRef.current(picked);
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        const now = performance.now();
        if (now - lastHoverCheck < 32) return;
        lastHoverCheck = now;

        const picked = pickNodeAtEvent(e);
        if (picked !== hoveredNodeId) {
          hoveredNodeId = picked;
          renderer.domElement.style.cursor = picked ? 'pointer' : 'grab';
          syncVisuals();
        }
        if (picked && wrapperRef.current) {
          const wRect = wrapperRef.current.getBoundingClientRect();
          setHovered({
            nodeId: picked,
            x: e.clientX - wRect.left,
            y: e.clientY - wRect.top,
          });
        } else {
          setHovered(null);
        }
      };

      const onPointerLeave = () => {
        if (hoveredNodeId !== null) {
          hoveredNodeId = null;
          syncVisuals();
        }
        setHovered(null);
      };

      const onContextLost = (e: Event) => {
        e.preventDefault();
        setWebglUnavailable(true);
      };

      renderer.domElement.style.cursor = 'grab';
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('pointerleave', onPointerLeave);
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);

      // ResizeObserver keeps isometric aspect crisp on sidebar toggle or window resize
      const resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const rw = Math.max(Math.floor(entry.contentRect.width), 320);
          const rh = Math.max(Math.floor(entry.contentRect.height), 320);
          const nextAspect = rw / rh;
          camera.left = (-FRUSTUM_SIZE * nextAspect) / 2;
          camera.right = (FRUSTUM_SIZE * nextAspect) / 2;
          camera.top = FRUSTUM_SIZE / 2;
          camera.bottom = -FRUSTUM_SIZE / 2;
          camera.updateProjectionMatrix();
          renderer.setSize(rw, rh);
          requestRender();
        }
      });
      resizeObserver.observe(container);

      // Main animation loop (zero allocations per frame, software-WebGL paced)
      const animate = () => {
        if (disposed) return;
        rafId = window.requestAnimationFrame(animate);

        const dt = Math.min(clock.getDelta(), 0.05);
        let dirty = needsRender;

        if (camAnimActive) {
          controls.target.x = THREE.MathUtils.damp(controls.target.x, goalTarget.x, 7, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, goalTarget.y, 7, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, goalTarget.z, 7, dt);
          camera.position.x = THREE.MathUtils.damp(camera.position.x, goalPos.x, 7, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, goalPos.y, 7, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, goalPos.z, 7, dt);
          camera.zoom = THREE.MathUtils.damp(camera.zoom, goalZoom, 7, dt);
          camera.updateProjectionMatrix();
          dirty = true;

          if (
            controls.target.distanceTo(goalTarget) < 0.04 &&
            camera.position.distanceTo(goalPos) < 0.06 &&
            Math.abs(camera.zoom - goalZoom) < 0.008
          ) {
            controls.target.copy(goalTarget);
            camera.position.copy(goalPos);
            camera.zoom = goalZoom;
            camera.updateProjectionMatrix();
            camAnimActive = false;
          }
        }

        const prevAz = controls.getAzimuthalAngle();
        const prevPol = controls.getPolarAngle();
        controls.update();
        if (
          Math.abs(controls.getAzimuthalAngle() - prevAz) > 1e-5 ||
          Math.abs(controls.getPolarAngle() - prevPol) > 1e-5
        ) {
          dirty = true;
        }

        // Restrained directional propagation bead flow along active cascade/recovery links
        if (hasAnimatedBeads) {
          for (const er of edgeRigs) {
            if (!er.animateBead) continue;
            er.beadPhase = (er.beadPhase + dt * 0.34) % 1;
            er.curve.getPoint(er.beadPhase, tmpVec);
            er.beadMesh.position.copy(tmpVec);
          }
          dirty = true;
        }

        if (dirty) {
          renderer.render(scene, camera);
          afterDraw();
          needsRender = false;
        }
      };

      animate();

      return () => {
        disposed = true;
        window.cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        controls.removeEventListener('start', cancelCamAnim);
        controls.removeEventListener('change', requestRender);
        controls.dispose();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        envRT.dispose();
        disposeSceneResources(scene);
        renderer.dispose();
        controlsApiRef.current = null;
      };
    } catch {
      setWebglUnavailable(true);
    }
  }, [viewMode]);

  // Automatic WebGL fallback or explicit 2D Schematic comparison mode
  if (webglUnavailable || viewMode === '2d') {
    return (
      <div className="relative h-full w-full min-h-[500px]">
        {!webglUnavailable && (
          <div className="absolute right-3 top-3 z-20 flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#FFFEFA] p-0.5 text-[11px] shadow-xs">
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className="rounded px-2 py-0.5 font-medium text-[#77796E] hover:text-[#292D25]"
            >
              3D City
            </button>
            <button
              type="button"
              className="rounded bg-[#777B59] px-2 py-0.5 font-medium text-[#FFFEFA]"
            >
              2D Schematic
            </button>
          </div>
        )}
        <NetworkGraph
          nodes={nodes}
          edges={edges}
          tickNodeStates={tickNodeStates}
          tickEdgeStates={tickEdgeStates}
          selectedNodeId={selectedNodeId}
          onSelectNode={onSelectNode}
          activeGeneratorNodeIds={activeGeneratorNodeIds}
          repairingNodeIds={repairingNodeIds}
          originFaultNodeIds={originFaultNodeIds}
          visibleCategories={
            visibleCategories ??
            new Set<InfraCategory>([
              'electricity',
              'water',
              'healthcare',
              'transport',
              'communication',
              'emergency',
            ])
          }
          overlayMode={overlayMode}
          dependencyFilter={dependencyFilter}
          onChangeDependencyFilter={onChangeDependencyFilter ?? (() => {})}
          criticalityScores={criticalityScores}
          previewImpact={previewImpact}
          focusRequest={focusRequest}
        />
      </div>
    );
  }

  const hoveredNode = hovered ? nodeMap.get(hovered.nodeId) : undefined;
  const hoveredLive = hovered ? tickNodeStates[hovered.nodeId] : undefined;
  const selectedNode = nodeMap.get(selectedNodeId);
  const selectedLive = tickNodeStates[selectedNodeId];
  const hasAnyActiveGenerator = activeGeneratorNodeIds.length > 0;

  return (
    <div
      ref={wrapperRef}
      className="relative flex h-full w-full min-h-[520px] flex-col overflow-hidden rounded-md border border-[#DCD9CE] bg-[#F5F3EB] select-none"
    >
      {/* Dedicated WebGL Mount Container */}
      <div
        ref={mountRef}
        className="h-full w-full flex-1"
        aria-label="Navapur 3D Interactive Digital Twin"
      />

      {/* Quiet Top-Left Active Asset Tag */}
      {selectedNode && selectedLive && (
        <div className="pointer-events-auto absolute left-3 top-3 z-10 flex items-center gap-2 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1.5 text-xs shadow-xs">
          <span className="font-mono font-semibold text-[#777B59]">
            {selectedNode.code}
          </span>
          <span className="font-medium text-[#292D25] max-w-[200px] truncate">
            {selectedNode.name}
          </span>
          <span className="font-mono text-[11px] tabular-nums text-[#77796E]">
            {Math.round(selectedLive.serviceLevel * 100)}%
          </span>
          {activeGeneratorNodeIds.includes(selectedNode.id) && (
            <span className="rounded bg-[#ECEEE4] border border-[#777B59]/40 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#575C3E]">
              GEN
            </span>
          )}
          <button
            type="button"
            onClick={() => controlsApiRef.current?.focusNode(selectedNode.id)}
            title="Center camera on selected building"
            className="ml-0.5 rounded p-0.5 text-[#77796E] hover:bg-[#F5F3EB] hover:text-[#292D25]"
          >
            <Crosshair className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Discreet Top-Right 3D / 2D Switch + Edge Count */}
      <div className="pointer-events-auto absolute right-3 top-3 z-10 flex items-center gap-2">
        <div className="rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2 py-1 font-mono text-[11px] text-[#77796E] shadow-xs tabular-nums">
          {nodes.length} assets · {edges.length} edges
        </div>
        <div className="flex items-center gap-0.5 rounded border border-[#DCD9CE] bg-[#FFFEFA] p-0.5 text-[11px] shadow-xs">
          <button
            type="button"
            className="rounded bg-[#777B59] px-2 py-0.5 font-medium text-[#FFFEFA]"
          >
            3D City
          </button>
          <button
            type="button"
            onClick={() => setViewMode('2d')}
            className="rounded px-2 py-0.5 font-medium text-[#77796E] hover:text-[#292D25]"
          >
            2D Schematic
          </button>
        </div>
      </div>

      {/* Hover Tooltip (anchored cleanly near cursor, never obscures center) */}
      {hovered && hoveredNode && hoveredLive && (
        <div
          className="pointer-events-none absolute z-20 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1.5 text-xs shadow-sm"
          style={{
            left: Math.min(hovered.x + 14, (wrapperRef.current?.clientWidth ?? 600) - 220),
            top: Math.max(hovered.y - 52, 12),
          }}
        >
          <div className="flex items-center gap-1.5">
            <span className="font-mono font-semibold text-[#777B59]">
              {hoveredNode.code}
            </span>
            <span className="font-medium text-[#292D25] truncate max-w-[170px]">
              {hoveredNode.name}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-2 font-mono text-[10px] text-[#77796E] tabular-nums">
            <span
              className={
                hoveredLive.status === 'FAILED'
                  ? 'text-[#A83E3B] font-semibold'
                  : hoveredLive.status === 'CRITICAL'
                  ? 'text-[#B66D50] font-semibold'
                  : hoveredLive.status === 'DEGRADED'
                  ? 'text-[#966424] font-semibold'
                  : hoveredLive.status === 'RECOVERING'
                  ? 'text-[#3B6E8C] font-semibold'
                  : 'text-[#3F6E4F] font-semibold'
              }
            >
              {hoveredLive.status}
            </span>
            <span>{Math.round(hoveredLive.serviceLevel * 100)}% service</span>
            <span className="capitalize">{hoveredNode.category}</span>
          </div>
        </div>
      )}

      {/* Bottom Floating Control Strip (Clean Architectural Toolbar, Zero Blur) */}
      <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex flex-wrap items-center justify-between gap-2">
        {/* Quiet Static Status Legend */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2.5 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1 text-[11px] text-[#5C5F54] shadow-xs">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-[#5C7356]" />
            Operational
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-[#C2863A]" />
            Degraded
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-[#B66D50]" />
            Critical
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-[#A83E3B]" />
            Failed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-[#437491]" />
            Recovering
          </span>
          {hasAnyActiveGenerator && (
            <span className="inline-flex items-center gap-1 border-l border-[#DCD9CE] pl-2 font-mono text-[10px] font-semibold text-[#575C3E]">
              GEN Active
            </span>
          )}
        </div>

        {/* Dependency Link Display + Camera Controls */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-0.5 rounded border border-[#DCD9CE] bg-[#FFFEFA] p-0.5 text-[11px] shadow-xs">
            <span className="inline-flex items-center gap-1 px-1.5 text-[#77796E]">
              <Layers className="h-3 w-3" />
              Links
            </span>
            {(
              [
                { id: 'focused', label: 'Focused' },
                { id: 'all', label: `All ${edges.length}` },
                { id: 'upstream', label: 'Upstream' },
                { id: 'downstream', label: 'Downstream' },
                { id: 'critical', label: 'Critical' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setEdgeMode(opt.id)}
                className={`rounded px-2 py-0.5 font-medium transition-colors whitespace-nowrap ${
                  edgeMode === opt.id
                    ? 'bg-[#777B59] text-[#FFFEFA]'
                    : 'text-[#77796E] hover:text-[#292D25]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-0.5 rounded border border-[#DCD9CE] bg-[#FFFEFA] p-0.5 shadow-xs">
            <button
              type="button"
              onClick={() => controlsApiRef.current?.zoomBy(1.22)}
              title="Zoom in"
              aria-label="Zoom in"
              className="rounded p-1 text-[#5C5F54] hover:bg-[#F5F3EB] hover:text-[#292D25]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => controlsApiRef.current?.zoomBy(0.82)}
              title="Zoom out"
              aria-label="Zoom out"
              className="rounded p-1 text-[#5C5F54] hover:bg-[#F5F3EB] hover:text-[#292D25]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => controlsApiRef.current?.resetCamera()}
              title="Reset isometric camera"
              aria-label="Reset camera"
              className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-[#5C5F54] hover:bg-[#F5F3EB] hover:text-[#292D25]"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
            <button
              type="button"
              onClick={() =>
                selectedNode && controlsApiRef.current?.focusNode(selectedNode.id)
              }
              title="Focus selected asset"
              aria-label="Focus selected asset"
              className="rounded p-1 text-[#5C5F54] hover:bg-[#F5F3EB] hover:text-[#292D25]"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
