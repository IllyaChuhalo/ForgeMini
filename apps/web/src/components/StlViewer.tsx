import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import * as THREE from "three";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import type { PrintScale, Theme } from "@forgemini/shared";

declare const __STL_ASSETS_HASH__: string;

const STL_ASSET_VERSION = typeof __STL_ASSETS_HASH__ === "string" ? __STL_ASSETS_HASH__ : "v1";

function withAssetVersion(url: string): string {
  if (url.startsWith("/models/") && !url.includes("?")) {
    return `${url}?v=${STL_ASSET_VERSION}`;
  }
  return url;
}

export interface StlMetrics {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  volumeCm3: number;
  triangles: number;
}

export interface ProceduralLightConfig {
  x: number;
  y: number;
  z: number;
  intensityScale: number;
  flicker?: boolean;
}

export type StudioMaterialMode = "grey_8k" | "abs_like" | "bronze";
export type CameraPreset = "default" | "front" | "side" | "top";
export type StudioDragMode = "orbit" | "move";

export interface AnvilStudioOptions {
  showGrid: boolean;
  wireframe: boolean;
  showRuler: boolean;
  materialMode: StudioMaterialMode;
  baseShape: "round" | "square" | "hex" | "none";
  baseDiameterMm: 25 | 32 | 50 | 75;
  scaleFactor: number;
  yawOffsetDeg: number;
  offsetX: number;
  offsetZ: number;
  cubeX: number;
  cubeZ: number;
  dragMode: StudioDragMode;
  cameraPreset: CameraPreset;
  cameraPresetSeq: number;
  onMoveMiniature?: (x: number, z: number) => void;
  onMoveCube?: (x: number, z: number) => void;
}

interface StlViewerProps {
  stlUrl?: string;
  customBuffer?: ArrayBuffer;
  theme: Theme;
  autoSpin?: boolean;
  frontYawDeg?: number;
  targetScaleMm?: PrintScale;
  allowPageScroll?: boolean;
  lightConfig?: ProceduralLightConfig;
  studioOptions?: AnvilStudioOptions;
  onMetrics?: (m: StlMetrics) => void;
  className?: string;
}

interface CachedNormalizedModel {
  normalizedGeom: THREE.BufferGeometry;
  normHeight: number;
  rawSize: { x: number; y: number; z: number };
  triangles: number;
}

// Shared WebGLRenderer & normalized STL cache prevent WebGL context loss and enable instant 0-ms tab switching
let sharedRenderer: THREE.WebGLRenderer | null = null;
let lastRendererW = 0;
let lastRendererH = 0;
let sharedShadowTex: THREE.CanvasTexture | null = null;
const stlLoader = new STLLoader();
const resolvedModelCache = new Map<string, CachedNormalizedModel>();
const pendingModelCache = new Map<string, Promise<CachedNormalizedModel>>();
const snapshotCache = new Map<string, string>();
let snapshotQueue: Promise<void> = Promise.resolve();

/** Renders a static 2D preview snapshot once using the shared WebGLRenderer (cached in memory). */
export function renderStlSnapshot(stlUrl: string, frontYawDeg = 0, theme: Theme = "night"): Promise<string> {
  const key = `${stlUrl}|${frontYawDeg}|${theme}`;
  const hit = snapshotCache.get(key);
  if (hit) return Promise.resolve(hit);

  return new Promise((resolve, reject) => {
    snapshotQueue = snapshotQueue
      .then(async () => {
        const cachedAgain = snapshotCache.get(key);
        if (cachedAgain) {
          resolve(cachedAgain);
          return;
        }
        const model = await loadModelFromUrl(stlUrl);
        const size = 168;
        const renderer = getSharedRenderer(size, size);

        const scene = new THREE.Scene();
        const pivotY = Math.max(0.35, model.normHeight * 0.5);
        const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50);
        camera.position.set(0, Math.max(0.85, pivotY + 0.45), 4.15);
        camera.lookAt(0, pivotY - 0.04, 0);

        const hemi = new THREE.HemisphereLight(theme === "night" ? 0xd8cfc2 : 0xfffcf6, theme === "night" ? 0x2e2a26 : 0x7c756c, theme === "night" ? 0.68 : 0.96);
        const keyLight = new THREE.DirectionalLight(theme === "night" ? 0xffe9c8 : 0xfff8ec, 1.7);
        keyLight.position.set(3.2, 4.8, 3.6);
        const rim = new THREE.DirectionalLight(theme === "night" ? 0xd2c6b4 : 0xf5efe6, 0.55);
        rim.position.set(-3.2, 2.8, -2.6);
        scene.add(hemi, keyLight, rim);

        const mat = new THREE.MeshStandardMaterial({
          color: theme === "night" ? 0xc6bfb4 : 0xb8b2a8,
          roughness: 0.46,
          metalness: 0.06,
        });
        const mesh = new THREE.Mesh(model.normalizedGeom, mat);
        mesh.rotation.y = ((frontYawDeg + 18) * Math.PI) / 180;
        scene.add(mesh);

        renderer.render(scene, camera);
        const dataUrl = renderer.domElement.toDataURL("image/webp", 0.82);
        mat.dispose();

        snapshotCache.set(key, dataUrl);
        resolve(dataUrl);
      })
      .catch(reject);
  });
}

function getSharedRenderer(w: number, h: number): THREE.WebGLRenderer {
  if (!sharedRenderer) {
    const isCoarse = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
    sharedRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    sharedRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isCoarse ? 1.5 : 2));
    sharedRenderer.outputColorSpace = THREE.SRGBColorSpace;
    sharedRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    sharedRenderer.toneMappingExposure = 1.02;
  }
  if (w !== lastRendererW || h !== lastRendererH) {
    sharedRenderer.setSize(w, h, false);
    lastRendererW = w;
    lastRendererH = h;
  }
  return sharedRenderer;
}

function getContactShadowTexture(): THREE.CanvasTexture {
  if (sharedShadowTex) return sharedShadowTex;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, "rgba(0, 0, 0, 0.5)");
  grad.addColorStop(0.55, "rgba(0, 0, 0, 0.2)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  sharedShadowTex = new THREE.CanvasTexture(canvas);
  return sharedShadowTex;
}

function normalizeStlGeometry(rawGeom: THREE.BufferGeometry): CachedNormalizedModel {
  rawGeom.computeBoundingBox();
  const rawBox = rawGeom.boundingBox!;
  const rawVec = new THREE.Vector3();
  rawBox.getSize(rawVec);
  const rawSize = { x: rawVec.x, y: rawVec.y, z: rawVec.z };
  const triangles = Math.floor(rawGeom.getAttribute("position").count / 3);

  rawGeom.rotateX(-Math.PI / 2); // Z-up STL -> Y-up Three.js
  rawGeom.computeBoundingBox();
  const box = rawGeom.boundingBox!;
  const size = new THREE.Vector3();
  box.getSize(size);
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const normScale = 2.0 / maxDim;
  const center = new THREE.Vector3();
  box.getCenter(center);

  // Detect bottom pedestal/base footprint so asymmetric weapons/wings don't shift turntable origin
  const posAttr = rawGeom.getAttribute("position");
  const sliceTopY = box.min.y + Math.max(size.y * 0.05, 0.4);
  let bMinX = Infinity;
  let bMaxX = -Infinity;
  let bMinZ = Infinity;
  let bMaxZ = -Infinity;
  for (let i = 0; i < posAttr.count; i++) {
    if (posAttr.getY(i) <= sliceTopY) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      if (vx < bMinX) bMinX = vx;
      if (vx > bMaxX) bMaxX = vx;
      if (vz < bMinZ) bMinZ = vz;
      if (vz > bMaxZ) bMaxZ = vz;
    }
  }
  const bw = bMaxX - bMinX;
  const bd = bMaxZ - bMinZ;
  const baseRatio = Math.min(bw, bd) / Math.max(bw, bd, 1e-6);
  const hasBase = Number.isFinite(bw) && baseRatio >= 0.85 && Math.min(bw, bd) >= maxDim * 0.25;
  const originX = hasBase ? (bMinX + bMaxX) * 0.5 : center.x;
  const originZ = hasBase ? (bMinZ + bMaxZ) * 0.5 : center.z;

  rawGeom.translate(-originX, -box.min.y, -originZ);
  rawGeom.scale(normScale, normScale, normScale);
  rawGeom.computeVertexNormals();

  return {
    normalizedGeom: rawGeom,
    normHeight: size.y * normScale,
    rawSize,
    triangles,
  };
}

function loadModelFromUrl(url: string): Promise<CachedNormalizedModel> {
  const hit = resolvedModelCache.get(url);
  if (hit) return Promise.resolve(hit);

  let pending = pendingModelCache.get(url);
  if (!pending) {
    pending = fetch(withAssetVersion(url), { cache: "force-cache" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((buf) => normalizeStlGeometry(stlLoader.parse(buf)))
      .then((model) => {
        resolvedModelCache.set(url, model);
        pendingModelCache.delete(url);
        return model;
      })
      .catch((err) => {
        pendingModelCache.delete(url);
        throw err;
      });
    pendingModelCache.set(url, pending);
  }
  return pending;
}

function computeStlMetrics(rawSize: { x: number; y: number; z: number }, triangles: number, targetHeightMm: number): StlMetrics {
  const rawHeight = Math.max(rawSize.z, 0.001);
  const ratio = targetHeightMm / rawHeight;
  const w = rawSize.x * ratio;
  const d = rawSize.y * ratio;
  const h = rawSize.z * ratio;
  const volumeCm3 = Number(((w * d * h * 0.24) / 1000).toFixed(2));
  return {
    widthMm: Number(w.toFixed(1)),
    depthMm: Number(d.toFixed(1)),
    heightMm: Number(h.toFixed(1)),
    volumeCm3,
    triangles,
  };
}

export const StlViewer: React.FC<StlViewerProps> = ({
  stlUrl,
  customBuffer,
  theme,
  autoSpin = false,
  frontYawDeg = 0,
  targetScaleMm = 32,
  allowPageScroll = false,
  lightConfig,
  studioOptions,
  onMetrics,
  className = "",
}) => {
  const syncCached = !customBuffer && stlUrl ? resolvedModelCache.get(stlUrl) : undefined;

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [inView, setInView] = useState(() => Boolean(customBuffer || syncCached));
  const [loading, setLoading] = useState(() => !syncCached);
  const [geomVersion, setGeomVersion] = useState(0);

  const isVisibleRef = useRef(true);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const tiltGroupRef = useRef<THREE.Group | null>(null);
  const spinGroupRef = useRef<THREE.Group | null>(null);
  const studioGroupRef = useRef<THREE.Group | null>(null);
  const baseMeshRef = useRef<THREE.Mesh | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const rulerGroupRef = useRef<THREE.Group | null>(null);
  const cubeMeshRef = useRef<THREE.Mesh | null>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);
  const raycasterRef = useRef(new THREE.Raycaster());
  const studioCallbacksRef = useRef({
    onMoveMiniature: studioOptions?.onMoveMiniature,
    onMoveCube: studioOptions?.onMoveCube,
  });
  studioCallbacksRef.current = {
    onMoveMiniature: studioOptions?.onMoveMiniature,
    onMoveCube: studioOptions?.onMoveCube,
  };
  const meshIsOwnedRef = useRef(false);
  const shadowRef = useRef<THREE.Mesh | null>(null);
  const lightsRef = useRef<{
    hemi: THREE.HemisphereLight;
    key: THREE.DirectionalLight;
    fill: THREE.DirectionalLight;
    rim: THREE.DirectionalLight;
  } | null>(null);

  const lightPropsRef = useRef({
    theme,
    x: lightConfig?.x ?? 3.2,
    y: lightConfig?.y ?? 5.0,
    z: lightConfig?.z ?? 3.8,
    intensityScale: lightConfig?.intensityScale ?? 1.0,
    flicker: Boolean(lightConfig?.flicker),
  });

  // Pure 2-axis physics + touchscreen pinch-zoom, inertia & double-tap reset in Anvil Studio
  const rotState = useRef({
    yaw: 0.2,
    tiltX: 0,
    targetTiltX: 0,
    velYaw: 0,
    velTiltX: 0,
    zoom: 1,
    baseCamZ: 4.35,
    baseCamY: 1.5,
    pivotY: 0.92,
    dragging: false,
    dragTarget: "orbit" as "orbit" | "miniature" | "cube",
    dragOffsetX: 0,
    dragOffsetZ: 0,
    touchPending: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    pinchDist: 0,
    lastTapMs: 0,
    needsDraw: true,
  });
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());

  const renderNow = useCallback(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const tiltGroup = tiltGroupRef.current;
    const spinGroup = spinGroupRef.current;
    if (!wrap || !canvas || !scene || !camera || !tiltGroup || !spinGroup) return;

    const w = Math.max(96, Math.floor(wrap.clientWidth));
    const h = Math.max(96, Math.floor(wrap.clientHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }

    camera.aspect = w / h;
    camera.updateProjectionMatrix();

    const st = rotState.current;
    tiltGroup.rotation.x = st.tiltX;
    tiltGroup.rotation.z = 0;
    spinGroup.rotation.y = st.yaw;
    if (studioOptions) {
      camera.position.z = st.baseCamZ / st.zoom;
      camera.position.y = st.baseCamY / Math.pow(st.zoom, 0.35);
      camera.lookAt(0, st.pivotY - 0.22, 0);
    }

    const renderer = getSharedRenderer(w, h);
    renderer.render(scene, camera);

    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(renderer.domElement, 0, 0, canvas.width, canvas.height);
    }
  }, []);

  useEffect(() => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 1.5, 4.35);
    camera.lookAt(0, 0.92, 0);

    const hemi = new THREE.HemisphereLight(0xfffcf6, 0x7c756c, 0.94);
    const key = new THREE.DirectionalLight(0xfff8ec, 1.62);
    key.position.set(3.2, 5.0, 3.8);
    const fill = new THREE.DirectionalLight(0xf0ede6, 0.42);
    fill.position.set(-3.2, 2.0, 2.6);
    const rim = new THREE.DirectionalLight(0xf5efe6, 0.55);
    rim.position.set(-3.6, 3.2, -2.8);
    scene.add(hemi, key, fill, rim);

    const tiltGroup = new THREE.Group();
    tiltGroup.position.set(0, 0.95, 0);
    tiltGroup.rotation.order = "XYZ";
    scene.add(tiltGroup);

    const spinGroup = new THREE.Group();
    spinGroup.position.set(0, -0.95, 0);
    tiltGroup.add(spinGroup);

    const studioGroup = new THREE.Group();
    studioGroup.position.set(0, -0.95, 0);
    tiltGroup.add(studioGroup);

    const shadowGeom = new THREE.PlaneGeometry(2.05, 2.05);
    shadowGeom.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(shadowGeom, shadowMat);
    shadow.position.y = 0.005;
    spinGroup.add(shadow);

    sceneRef.current = scene;
    cameraRef.current = camera;
    tiltGroupRef.current = tiltGroup;
    spinGroupRef.current = spinGroup;
    studioGroupRef.current = studioGroup;
    shadowRef.current = shadow;
    lightsRef.current = { hemi, key, fill, rim };

    return () => {
      shadowGeom.dispose();
      shadowMat.dispose();
      if (baseMeshRef.current) {
        baseMeshRef.current.geometry.dispose();
        (baseMeshRef.current.material as THREE.Material).dispose();
        baseMeshRef.current = null;
      }
      if (gridRef.current) {
        gridRef.current.geometry.dispose();
        const gm = gridRef.current.material;
        if (Array.isArray(gm)) gm.forEach((m) => m.dispose());
        else gm.dispose();
        gridRef.current = null;
      }
      if (rulerGroupRef.current) {
        rulerGroupRef.current.traverse((obj) => {
          if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
          const m = (obj as THREE.Mesh).material;
          if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
          else if (m) m.dispose();
        });
        rulerGroupRef.current = null;
      }
      if (meshRef.current) {
        if (meshIsOwnedRef.current) {
          meshRef.current.geometry.dispose();
        }
        (meshRef.current.material as THREE.Material).dispose();
        meshRef.current = null;
      }
    };
  }, []);

  // Track both lazy-load activation and active screen visibility (for candle flicker throttling)
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInView(true);
      isVisibleRef.current = true;
      return;
    }
    if (customBuffer || (stlUrl && resolvedModelCache.has(stlUrl))) {
      setInView(true);
    }
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting);
        isVisibleRef.current = visible;
        if (visible) {
          setInView(true);
          rotState.current.needsDraw = true;
        }
      },
      { rootMargin: "250px" }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [stlUrl, customBuffer]);

  // Attach cached or freshly parsed normalized STL geometry
  useEffect(() => {
    if (!inView && !customBuffer) return;
    let active = true;

    const attachModel = (model: CachedNormalizedModel, owned: boolean) => {
      if (!active || !spinGroupRef.current || !tiltGroupRef.current || !cameraRef.current) return;
      if (onMetrics) {
        onMetrics(computeStlMetrics(model.rawSize, model.triangles, targetScaleMm));
      }

      const pivotY = Math.max(0.35, model.normHeight * 0.5);
      tiltGroupRef.current.position.set(0, pivotY, 0);
      spinGroupRef.current.position.set(0, -pivotY, 0);
      if (studioGroupRef.current) {
        studioGroupRef.current.position.set(0, -pivotY, 0);
      }
      if (studioOptions) {
        const camY = Math.max(1.25, pivotY + 0.98);
        const camZ = 4.95;
        rotState.current.baseCamY = camY;
        rotState.current.baseCamZ = camZ;
        rotState.current.pivotY = pivotY;
        cameraRef.current.position.set(0, camY / Math.pow(rotState.current.zoom, 0.35), camZ / rotState.current.zoom);
        cameraRef.current.lookAt(0, pivotY - 0.22, 0);
      } else {
        cameraRef.current.position.set(0, Math.max(0.85, pivotY + 0.52), 4.3);
        cameraRef.current.lookAt(0, pivotY - 0.04, 0);
      }

      if (meshRef.current) {
        spinGroupRef.current.remove(meshRef.current);
        if (meshIsOwnedRef.current) {
          meshRef.current.geometry.dispose();
        }
        (meshRef.current.material as THREE.Material).dispose();
      }

      const isNight = lightPropsRef.current.theme === "night";
      const mat = new THREE.MeshStandardMaterial({
        color: isNight ? 0xc2bcb3 : 0xbcb7ae,
        roughness: isNight ? 0.46 : 0.48,
        metalness: isNight ? 0.05 : 0.04,
      });
      const mesh = new THREE.Mesh(model.normalizedGeom, mat);
      mesh.rotation.y = (frontYawDeg * Math.PI) / 180;
      spinGroupRef.current.add(mesh);
      meshRef.current = mesh;
      meshIsOwnedRef.current = owned;

      setLoading(false);
      rotState.current.needsDraw = true;
      setGeomVersion((v) => v + 1);
    };

    if (!customBuffer && stlUrl) {
      const immediate = resolvedModelCache.get(stlUrl);
      if (immediate) {
        attachModel(immediate, false);
        return () => {
          active = false;
        };
      }
    }

    setLoading(true);
    const loadPromise = customBuffer
      ? Promise.resolve(normalizeStlGeometry(stlLoader.parse(customBuffer.slice(0)))).then((m) => ({
          model: m,
          owned: true,
        }))
      : stlUrl
      ? loadModelFromUrl(stlUrl).then((m) => ({ model: m, owned: false }))
      : Promise.reject(new Error("No STL source"));

    loadPromise
      .then(({ model, owned }) => attachModel(model, owned))
      .catch((err) => {
        if (active) {
          setLoading(false);
          console.error("STL load error:", err);
        }
      });

    return () => {
      active = false;
    };
  }, [stlUrl, customBuffer, targetScaleMm, inView]);

  // Apply front orientation, scale, pose offset, material preview, and wireframe live
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const yawDeg = frontYawDeg + (studioOptions?.yawOffsetDeg ?? 0);
    mesh.rotation.y = (yawDeg * Math.PI) / 180;

    if (studioOptions) {
      const s = studioOptions.scaleFactor || 1;
      const baseLift = studioOptions.baseShape === "none" ? 0 : 0.12;
      mesh.scale.set(s, s, s);
      mesh.position.set(studioOptions.offsetX, baseLift, studioOptions.offsetZ);

      const mat = mesh.material as THREE.MeshStandardMaterial;
      mat.wireframe = Boolean(studioOptions.wireframe);
      if (studioOptions.materialMode === "abs_like") {
        mat.color.setHex(0x565c67);
        mat.roughness = 0.35;
        mat.metalness = 0.16;
      } else if (studioOptions.materialMode === "bronze") {
        mat.color.setHex(0xc29254);
        mat.roughness = 0.28;
        mat.metalness = 0.72;
      } else {
        mat.color.setHex(theme === "night" ? 0xc2bcb3 : 0xbcb7ae);
        mat.roughness = theme === "night" ? 0.46 : 0.48;
        mat.metalness = theme === "night" ? 0.05 : 0.04;
      }
      mat.needsUpdate = true;
    } else {
      mesh.scale.set(1, 1, 1);
      mesh.position.set(0, 0, 0);
    }
    rotState.current.needsDraw = true;
  }, [
    frontYawDeg,
    geomVersion,
    theme,
    studioOptions?.yawOffsetDeg,
    studioOptions?.scaleFactor,
    studioOptions?.offsetX,
    studioOptions?.offsetZ,
    studioOptions?.baseShape,
    studioOptions?.wireframe,
    studioOptions?.materialMode,
  ]);

  // Build/update 3D Anvil Studio Grid, Custom Base, and Scale Ruler + D20 reference
  useEffect(() => {
    const studioGroup = studioGroupRef.current;
    const spinGroup = spinGroupRef.current;
    if (!studioGroup || !spinGroup) return;

    // 1) Perspective Grid on the Anvil surface
    if (gridRef.current) {
      studioGroup.remove(gridRef.current);
      gridRef.current.geometry.dispose();
      const gm = gridRef.current.material;
      if (Array.isArray(gm)) gm.forEach((m) => m.dispose());
      else gm.dispose();
      gridRef.current = null;
    }
    if (studioOptions?.showGrid) {
      const centerColor = theme === "night" ? 0xd4a056 : 0x9b6d32;
      const lineColor = theme === "night" ? 0x6f685f : 0x7c7469;
      const grid = new THREE.GridHelper(3.4, 12, centerColor, lineColor);
      grid.position.y = 0.002;
      grid.rotation.y = Math.PI / 6;
      const mats = Array.isArray(grid.material) ? grid.material : [grid.material];
      mats.forEach((m) => {
        m.transparent = true;
        m.opacity = theme === "night" ? 0.48 : 0.42;
      });
      studioGroup.add(grid);
      gridRef.current = grid;
    }

    // 2) Custom 3D Base Builder inside spinGroup
    if (baseMeshRef.current) {
      spinGroup.remove(baseMeshRef.current);
      baseMeshRef.current.geometry.dispose();
      (baseMeshRef.current.material as THREE.Material).dispose();
      baseMeshRef.current = null;
    }
    if (studioOptions && studioOptions.baseShape !== "none") {
      const radMap: Record<25 | 32 | 50 | 75, number> = { 25: 0.56, 32: 0.72, 50: 0.98, 75: 1.25 };
      const r = radMap[studioOptions.baseDiameterMm] ?? 0.72;
      const h = 0.14;
      let geom: THREE.BufferGeometry;
      if (studioOptions.baseShape === "square") {
        geom = new THREE.CylinderGeometry(r * 0.92, r, h, 4);
        geom.rotateY(Math.PI / 4);
      } else if (studioOptions.baseShape === "hex") {
        geom = new THREE.CylinderGeometry(r * 0.93, r, h, 6);
      } else {
        geom = new THREE.CylinderGeometry(r * 0.92, r, h, 40);
      }
      const mat = new THREE.MeshStandardMaterial({
        color: theme === "night" ? 0x343944 : 0x464a52,
        roughness: 0.52,
        metalness: 0.24,
        wireframe: Boolean(studioOptions.wireframe),
      });
      const baseMesh = new THREE.Mesh(geom, mat);
      baseMesh.position.set(studioOptions.offsetX, h * 0.5, studioOptions.offsetZ);
      spinGroup.add(baseMesh);
      baseMeshRef.current = baseMesh;
    }

    // 3) True-scale 1×1×1 cm (10 mm) calibration cube next to the miniature
    if (rulerGroupRef.current) {
      studioGroup.remove(rulerGroupRef.current);
      rulerGroupRef.current.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const m = (obj as THREE.Mesh).material;
        const disposeMat = (mat: THREE.Material) => {
          const std = mat as THREE.MeshStandardMaterial;
          if (std.map) std.map.dispose();
          mat.dispose();
        };
        if (Array.isArray(m)) m.forEach(disposeMat);
        else if (m) disposeMat(m);
      });
      rulerGroupRef.current = null;
    }
    if (studioOptions?.showRuler) {
      const rg = new THREE.Group();
      // Exact 10 mm (1 cm) side length relative to targetScaleMm (model normalized to ~2.0 units)
      const cubeSize = Math.max(0.22, Math.min(0.82, (10 / Math.max(targetScaleMm, 10)) * 2.0));

      const texCanvas = document.createElement("canvas");
      texCanvas.width = 256;
      texCanvas.height = 256;
      const ctx = texCanvas.getContext("2d")!;
      ctx.fillStyle = theme === "night" ? "#2d323d" : "#dcd6ca";
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = theme === "night" ? "#c99d5b" : "#9a703a";
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, 240, 240);
      ctx.fillStyle = theme === "night" ? "#f4ece0" : "#241f1a";
      ctx.font = "700 62px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("1 cm", 128, 114);
      ctx.fillStyle = theme === "night" ? "#c99d5b" : "#8a6230";
      ctx.font = "600 30px system-ui, -apple-system, sans-serif";
      ctx.fillText("10 mm", 128, 168);

      const cubeTex = new THREE.CanvasTexture(texCanvas);
      cubeTex.colorSpace = THREE.SRGBColorSpace;

      const cubeGeom = new THREE.BoxGeometry(cubeSize, cubeSize, cubeSize);
      const cubeMat = new THREE.MeshStandardMaterial({
        map: cubeTex,
        roughness: 0.48,
        metalness: 0.12,
      });
      const cube = new THREE.Mesh(cubeGeom, cubeMat);
      cube.position.set(studioOptions.cubeX, cubeSize * 0.5, studioOptions.cubeZ);
      rg.add(cube);
      cubeMeshRef.current = cube;

      const cubeWire = new THREE.LineSegments(
        new THREE.EdgesGeometry(cubeGeom),
        new THREE.LineBasicMaterial({
          color: theme === "night" ? 0xd9ae6c : 0x8a6230,
          transparent: true,
          opacity: 0.85,
        })
      );
      cubeWire.position.copy(cube.position);
      rg.add(cubeWire);

      studioGroup.add(rg);
      rulerGroupRef.current = rg;
    } else {
      cubeMeshRef.current = null;
    }

    rotState.current.needsDraw = true;
  }, [
    theme,
    targetScaleMm,
    studioOptions?.showGrid,
    studioOptions?.baseShape,
    studioOptions?.baseDiameterMm,
    studioOptions?.offsetX,
    studioOptions?.offsetZ,
    studioOptions?.cubeX,
    studioOptions?.cubeZ,
    studioOptions?.wireframe,
    studioOptions?.showRuler,
    studioOptions?.scaleFactor,
  ]);

  // Apply Camera Presets (Front / Side / Top / Default Reset)
  useEffect(() => {
    if (!studioOptions) return;
    const st = rotState.current;
    st.velYaw = 0;
    st.velTiltX = 0;
    if (studioOptions.cameraPreset === "front") {
      st.yaw = 0;
      st.targetTiltX = 0;
      st.tiltX = 0;
    } else if (studioOptions.cameraPreset === "side") {
      st.yaw = Math.PI / 2;
      st.targetTiltX = 0;
      st.tiltX = 0;
    } else if (studioOptions.cameraPreset === "top") {
      st.yaw = 0;
      st.targetTiltX = 0.52;
      st.tiltX = 0.52;
    } else {
      st.yaw = 0.22;
      st.targetTiltX = 0;
      st.tiltX = 0;
      st.zoom = 1;
    }
    st.needsDraw = true;
  }, [studioOptions?.cameraPreset, studioOptions?.cameraPresetSeq]);

  // Desktop mouse wheel zoom inside Anvil Studio
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || !studioOptions) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const st = rotState.current;
      const factor = e.deltaY < 0 ? 1.08 : 0.92;
      st.zoom = Math.max(0.65, Math.min(1.85, st.zoom * factor));
      st.needsDraw = true;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [Boolean(studioOptions)]);

  // Synchronously update studio / warm candlelight palette + directional vector so view transitions capture fresh canvases
  useLayoutEffect(() => {
    const lx = lightConfig?.x ?? 3.2;
    const ly = lightConfig?.y ?? 5.0;
    const lz = lightConfig?.z ?? 3.8;
    const scale = lightConfig?.intensityScale ?? 1.0;

    lightPropsRef.current = {
      theme,
      x: lx,
      y: ly,
      z: lz,
      intensityScale: scale,
      flicker: Boolean(lightConfig?.flicker),
    };

    const lights = lightsRef.current;
    if (lights) {
      lights.key.position.set(lx, ly, lz);

      if (theme === "night") {
        // Calm warm 3000K candlelight + neutral charcoal bounce (zero blue, zero harsh orange)
        lights.hemi.color.setHex(0xd8cfc2);
        lights.hemi.groundColor.setHex(0x2e2a26);
        lights.hemi.intensity = 0.62;
        lights.key.color.setHex(0xffe9c8);
        lights.key.intensity = 1.72 * scale;
        lights.fill.color.setHex(0x8c8276);
        lights.fill.position.set(-3.0, 1.8, 2.4);
        lights.fill.intensity = 0.34;
        lights.rim.color.setHex(0xd2c6b4);
        lights.rim.position.set(-3.4, 3.0, -2.8);
        lights.rim.intensity = 0.52;
      } else {
        lights.hemi.color.setHex(0xfffcf6);
        lights.hemi.groundColor.setHex(0x7c756c);
        lights.hemi.intensity = 0.94;
        lights.key.color.setHex(0xfff8ec);
        lights.key.intensity = 1.62 * scale;
        lights.fill.color.setHex(0xf0ede6);
        lights.fill.position.set(-3.2, 2.0, 2.6);
        lights.fill.intensity = 0.42;
        lights.rim.color.setHex(0xf5efe6);
        lights.rim.position.set(-3.6, 3.2, -2.8);
        lights.rim.intensity = 0.55;
      }
    }

    if (meshRef.current && !studioOptions) {
      const mMat = meshRef.current.material as THREE.MeshStandardMaterial;
      mMat.color.setHex(theme === "night" ? 0xc2bcb3 : 0xbcb7ae);
      mMat.roughness = theme === "night" ? 0.46 : 0.48;
      mMat.metalness = theme === "night" ? 0.05 : 0.04;
    }

    if (shadowRef.current) {
      shadowRef.current.position.set(-lx * 0.035, 0.005, -lz * 0.015);
      (shadowRef.current.material as THREE.MeshBasicMaterial).opacity = theme === "night" ? 0.46 : 0.3;
    }

    if (isVisibleRef.current) {
      rotState.current.needsDraw = false;
      renderNow();
    } else {
      rotState.current.needsDraw = true;
    }
  }, [theme, lightConfig?.x, lightConfig?.y, lightConfig?.z, lightConfig?.intensityScale, lightConfig?.flicker, geomVersion, renderNow]);

  useEffect(() => {
    let raf = 0;
    let lastFlickerMs = 0;
    const prefersReduced =
      typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const drawFrame = (now: number) => {
      raf = requestAnimationFrame(drawFrame);
      const wrap = wrapRef.current;
      const canvas = canvasRef.current;
      if (!wrap || !canvas || !sceneRef.current) return;

      const st = rotState.current;
      if (autoSpin && !st.dragging) {
        st.yaw += 0.007;
        st.needsDraw = true;
      }

      if (!st.dragging && (Math.abs(st.velYaw) > 0.0005 || Math.abs(st.velTiltX) > 0.0005)) {
        st.yaw += st.velYaw;
        if (studioOptions) {
          st.tiltX += st.velTiltX;
          st.targetTiltX = st.tiltX;
        }
        st.velYaw *= 0.88;
        st.velTiltX *= 0.88;
        if (Math.abs(st.velYaw) <= 0.0005) st.velYaw = 0;
        if (Math.abs(st.velTiltX) <= 0.0005) st.velTiltX = 0;
        st.needsDraw = true;
      }

      if (!st.dragging && Math.abs(st.tiltX - st.targetTiltX) > 0.001) {
        st.tiltX += (st.targetTiltX - st.tiltX) * 0.16;
        if (Math.abs(st.tiltX - st.targetTiltX) <= 0.001) st.tiltX = st.targetTiltX;
        st.needsDraw = true;
      }

      const lp = lightPropsRef.current;
      if (
        lp.theme === "night" &&
        lp.flicker &&
        isVisibleRef.current &&
        !document.hidden &&
        !prefersReduced &&
        lightsRef.current &&
        now - lastFlickerMs >= 55
      ) {
        lastFlickerMs = now;
        // Organic gentle candle breathing well under 3 Hz threshold
        const flicker =
          1 +
          0.038 * Math.sin(now * 0.0042) +
          0.022 * Math.sin(now * 0.0073 + 1.1) +
          0.012 * Math.sin(now * 0.0115 + 2.3);
        lightsRef.current.key.intensity = 1.72 * lp.intensityScale * flicker;
        st.needsDraw = true;
      }

      if (!st.needsDraw) return;
      st.needsDraw = false;
      renderNow();
    };

    const onResize = () => {
      rotState.current.needsDraw = true;
    };
    window.addEventListener("resize", onResize);
    raf = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, [autoSpin, renderNow]);

  const MAX_TILT = (30 * Math.PI) / 180;

  const raycastGridLocal = (clientX: number, clientY: number, spaceObj: THREE.Object3D): { x: number; z: number } | null => {
    const canvas = canvasRef.current;
    const camera = cameraRef.current;
    const tiltGroup = tiltGroupRef.current;
    const studioGroup = studioGroupRef.current;
    if (!canvas || !camera || !tiltGroup || !studioGroup) return null;

    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );

    sceneRef.current?.updateMatrixWorld(true);
    const raycaster = raycasterRef.current;
    raycaster.setFromCamera(ndc, camera);

    const planePoint = new THREE.Vector3();
    studioGroup.getWorldPosition(planePoint);
    const planeNormal = new THREE.Vector3(0, 1, 0).applyQuaternion(tiltGroup.getWorldQuaternion(new THREE.Quaternion())).normalize();
    const gridPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(planeNormal, planePoint);

    const worldHit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(gridPlane, worldHit)) return null;
    const localHit = spaceObj.worldToLocal(worldHit.clone());
    return { x: localHit.x, z: localHit.z };
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    const st = rotState.current;
    const pts = activePointersRef.current;

    if (studioOptions) {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      st.velYaw = 0;
      st.velTiltX = 0;

      if (pts.size === 2) {
        const [a, b] = Array.from(pts.values());
        st.pinchDist = Math.hypot(b.x - a.x, b.y - a.y);
        st.dragging = false;
        st.dragTarget = "orbit";
        return;
      }

      if (pts.size === 1) {
        const canvas = canvasRef.current;
        const camera = cameraRef.current;
        st.dragTarget = "orbit";

        if (canvas && camera && spinGroupRef.current && studioGroupRef.current) {
          const rect = canvas.getBoundingClientRect();
          const ndc = new THREE.Vector2(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            -((e.clientY - rect.top) / rect.height) * 2 + 1
          );
          sceneRef.current?.updateMatrixWorld(true);
          const raycaster = raycasterRef.current;
          raycaster.setFromCamera(ndc, camera);

          // Check 1cm cube hit first (draggable in both orbit & move modes)
          const cubeHits = cubeMeshRef.current ? raycaster.intersectObject(cubeMeshRef.current, false) : [];
          if (cubeHits.length > 0 && studioCallbacksRef.current.onMoveCube) {
            const hit = raycastGridLocal(e.clientX, e.clientY, studioGroupRef.current);
            if (hit) {
              st.dragTarget = "cube";
              st.dragOffsetX = studioOptions.cubeX - hit.x;
              st.dragOffsetZ = studioOptions.cubeZ - hit.z;
            }
          } else if (studioOptions.dragMode === "move" && studioCallbacksRef.current.onMoveMiniature) {
            // In Move mode, dragging on the miniature (or grid) slides the miniature on the grid plane
            const hit = raycastGridLocal(e.clientX, e.clientY, spinGroupRef.current);
            if (hit) {
              st.dragTarget = "miniature";
              st.dragOffsetX = studioOptions.offsetX - hit.x;
              st.dragOffsetZ = studioOptions.offsetZ - hit.z;
            }
          }
        }

        const now = performance.now();
        if (
          st.dragTarget === "orbit" &&
          now - st.lastTapMs < 290 &&
          Math.hypot(e.clientX - st.startX, e.clientY - st.startY) < 28
        ) {
          // Double-tap resets camera cleanly
          st.yaw = 0.22;
          st.tiltX = 0;
          st.targetTiltX = 0;
          st.zoom = 1;
          st.lastTapMs = 0;
          st.needsDraw = true;
          return;
        }
        st.lastTapMs = st.dragTarget === "orbit" ? now : 0;
        st.pointerId = e.pointerId;
        st.startX = e.clientX;
        st.startY = e.clientY;
        st.lastX = e.clientX;
        st.lastY = e.clientY;
        st.dragging = true;
      }
      return;
    }

    st.pointerId = e.pointerId;
    st.startX = e.clientX;
    st.startY = e.clientY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;

    if (allowPageScroll && e.pointerType === "touch") {
      // Wait for gesture direction so vertical page swipes scroll smoothly
      st.touchPending = true;
      st.dragging = false;
      return;
    }

    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    st.touchPending = false;
    st.dragging = true;
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const st = rotState.current;
    const pts = activePointersRef.current;

    if (studioOptions) {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pts.size === 2) {
        const [a, b] = Array.from(pts.values());
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        if (st.pinchDist > 8 && dist > 8) {
          const ratio = dist / st.pinchDist;
          st.zoom = Math.max(0.65, Math.min(1.85, st.zoom * ratio));
          st.needsDraw = true;
        }
        st.pinchDist = dist;
        return;
      }

      if (!st.dragging || e.pointerId !== st.pointerId) return;

      if (st.dragTarget === "cube" && studioGroupRef.current && studioCallbacksRef.current.onMoveCube) {
        const hit = raycastGridLocal(e.clientX, e.clientY, studioGroupRef.current);
        if (hit) {
          const nx = Math.max(-1.45, Math.min(1.45, Number((hit.x + st.dragOffsetX).toFixed(2))));
          const nz = Math.max(-1.45, Math.min(1.45, Number((hit.z + st.dragOffsetZ).toFixed(2))));
          studioCallbacksRef.current.onMoveCube(nx, nz);
        }
        return;
      }

      if (st.dragTarget === "miniature" && spinGroupRef.current && studioCallbacksRef.current.onMoveMiniature) {
        const hit = raycastGridLocal(e.clientX, e.clientY, spinGroupRef.current);
        if (hit) {
          const nx = Math.max(-1.2, Math.min(1.2, Number((hit.x + st.dragOffsetX).toFixed(2))));
          const nz = Math.max(-1.2, Math.min(1.2, Number((hit.z + st.dragOffsetZ).toFixed(2))));
          studioCallbacksRef.current.onMoveMiniature(nx, nz);
        }
        return;
      }

      const dx = e.clientX - st.lastX;
      const dy = e.clientY - st.lastY;
      st.lastX = e.clientX;
      st.lastY = e.clientY;

      const dYaw = dx * (e.pointerType === "touch" ? 0.013 : 0.012);
      const dTilt = dy * (e.pointerType === "touch" ? 0.011 : 0.01);
      st.yaw += dYaw;
      st.tiltX += dTilt;
      st.targetTiltX = st.tiltX;
      st.velYaw = dYaw * 0.72;
      st.velTiltX = dTilt * 0.65;
      st.needsDraw = true;
      return;
    }

    if (st.touchPending) {
      const totalDx = e.clientX - st.startX;
      const totalDy = e.clientY - st.startY;
      if (Math.hypot(totalDx, totalDy) < 6) return;
      if (Math.abs(totalDx) > Math.abs(totalDy)) {
        st.touchPending = false;
        st.dragging = true;
        st.lastX = e.clientX;
        st.lastY = e.clientY;
        try {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
      } else {
        st.touchPending = false;
        return;
      }
    }

    if (!st.dragging) return;
    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;

    if (allowPageScroll && e.pointerType === "touch") {
      st.yaw += dx * 0.014;
    } else {
      st.yaw += dx * 0.012;
      st.tiltX = Math.max(-MAX_TILT, Math.min(MAX_TILT, st.tiltX + dy * 0.008));
    }
    st.needsDraw = true;
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    const st = rotState.current;
    const pts = activePointersRef.current;
    pts.delete(e.pointerId);

    if (studioOptions && pts.size === 1) {
      // One finger remains after pinch -> resume smooth single-finger orbit without jump
      const [remId, pos] = Array.from(pts.entries())[0];
      st.pointerId = remId;
      st.lastX = pos.x;
      st.lastY = pos.y;
      st.pinchDist = 0;
      st.dragging = true;
      return;
    }

    st.pinchDist = 0;
    st.dragging = false;
    st.touchPending = false;
    st.needsDraw = true;
  };

  return (
    <div
      ref={wrapRef}
      className={`stl-viewer-wrap ${allowPageScroll ? "stl-scroll-friendly" : ""} ${className}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {loading && (
        <div className="warrior-skeleton" aria-hidden="true">
          <svg width="88" height="140" viewBox="0 0 88 140" fill="var(--skeleton)">
            <circle cx="44" cy="24" r="11" />
            <path d="M26 42 C26 36, 62 36, 62 42 L66 78 L55 78 L58 118 L48 118 L44 86 L40 118 L30 118 L33 78 L22 78 Z" />
            <rect x="69" y="18" width="5" height="68" rx="2" />
            <rect x="63" y="66" width="17" height="4" rx="2" />
            <ellipse cx="44" cy="126" rx="30" ry="7" />
          </svg>
        </div>
      )}
      <canvas ref={canvasRef} className="stl-canvas" />
    </div>
  );
};
