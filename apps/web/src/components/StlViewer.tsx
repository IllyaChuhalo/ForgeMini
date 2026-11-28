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

interface StlViewerProps {
  stlUrl?: string;
  customBuffer?: ArrayBuffer;
  theme: Theme;
  autoSpin?: boolean;
  frontYawDeg?: number;
  targetScaleMm?: PrintScale;
  allowPageScroll?: boolean;
  lightConfig?: ProceduralLightConfig;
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

  rawGeom.translate(-center.x, -box.min.y, -center.z);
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
  const meshRef = useRef<THREE.Mesh | null>(null);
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

  // Pure 2-axis physics:
  // horizontal drag -> Y turntable spin (360deg persistent)
  // vertical drag -> screen-space X pitch (clamped +-30deg, springs back to 0 on release)
  const rotState = useRef({
    yaw: 0.2,
    tiltX: 0,
    dragging: false,
    touchPending: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    needsDraw: true,
  });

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
    shadowRef.current = shadow;
    lightsRef.current = { hemi, key, fill, rim };

    return () => {
      shadowGeom.dispose();
      shadowMat.dispose();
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
      cameraRef.current.position.set(0, Math.max(0.85, pivotY + 0.52), 4.3);
      cameraRef.current.lookAt(0, pivotY - 0.04, 0);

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

  // Apply front orientation changes live without re-parsing STL
  useEffect(() => {
    if (meshRef.current) {
      meshRef.current.rotation.y = (frontYawDeg * Math.PI) / 180;
      rotState.current.needsDraw = true;
    }
  }, [frontYawDeg, geomVersion]);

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

    if (meshRef.current) {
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

      if (!st.dragging && Math.abs(st.tiltX) > 0.001) {
        st.tiltX *= 0.84;
        if (Math.abs(st.tiltX) <= 0.001) st.tiltX = 0;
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

  const handlePointerDown = (e: React.PointerEvent) => {
    const st = rotState.current;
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

  const handlePointerUp = () => {
    const st = rotState.current;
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
