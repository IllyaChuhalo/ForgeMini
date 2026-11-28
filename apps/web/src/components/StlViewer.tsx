import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import type { PrintScale, Theme } from "@forgemini/shared";

export interface StlMetrics {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  volumeCm3: number;
  triangles: number;
}

interface StlViewerProps {
  stlUrl?: string;
  customBuffer?: ArrayBuffer;
  theme: Theme;
  autoSpin?: boolean;
  frontYawDeg?: number;
  targetScaleMm?: PrintScale;
  onMetrics?: (m: StlMetrics) => void;
  className?: string;
}

// Shared module-level Three.js WebGLRenderer + geometry cache to prevent WebGL context loss across 14+ cards
let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedShadowTex: THREE.CanvasTexture | null = null;
const stlLoader = new STLLoader();
const geometryCache = new Map<string, Promise<THREE.BufferGeometry>>();

function getSharedRenderer(w: number, h: number): THREE.WebGLRenderer {
  if (!sharedRenderer) {
    sharedRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    sharedRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    sharedRenderer.outputColorSpace = THREE.SRGBColorSpace;
    sharedRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    sharedRenderer.toneMappingExposure = 1.05;
  }
  sharedRenderer.setSize(w, h, false);
  return sharedRenderer;
}

function getContactShadowTexture(): THREE.CanvasTexture {
  if (sharedShadowTex) return sharedShadowTex;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, "rgba(0, 0, 0, 0.52)");
  grad.addColorStop(0.55, "rgba(0, 0, 0, 0.22)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  sharedShadowTex = new THREE.CanvasTexture(canvas);
  return sharedShadowTex;
}

function loadGeometryFromUrl(url: string): Promise<THREE.BufferGeometry> {
  let cached = geometryCache.get(url);
  if (!cached) {
    cached = fetch(url, { cache: "no-cache" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((buf) => stlLoader.parse(buf));
    geometryCache.set(url, cached);
  }
  return cached;
}

function computeStlMetrics(rawGeom: THREE.BufferGeometry, targetHeightMm: number): StlMetrics {
  rawGeom.computeBoundingBox();
  const box = rawGeom.boundingBox!;
  const size = new THREE.Vector3();
  box.getSize(size);
  const rawHeight = Math.max(size.z, 0.001);
  const ratio = targetHeightMm / rawHeight;
  const w = size.x * ratio;
  const d = size.y * ratio;
  const h = size.z * ratio;

  const pos = rawGeom.getAttribute("position");
  const triangles = Math.floor(pos.count / 3);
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
  onMetrics,
  className = "",
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [inView, setInView] = useState(Boolean(customBuffer));
  const [loading, setLoading] = useState(true);
  const [geomVersion, setGeomVersion] = useState(0);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const tiltGroupRef = useRef<THREE.Group | null>(null);
  const spinGroupRef = useRef<THREE.Group | null>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);
  const shadowRef = useRef<THREE.Mesh | null>(null);
  const lightsRef = useRef<{
    hemi: THREE.HemisphereLight;
    key: THREE.DirectionalLight;
    fill: THREE.DirectionalLight;
    rim: THREE.DirectionalLight;
  } | null>(null);

  // Pure 2-axis physics:
  // horizontal drag -> Y turntable spin (360deg persistent)
  // vertical drag -> screen-space X pitch (clamped +-30deg, springs back to 0 on release, zero roll/tilting on drag X)
  const rotState = useRef({
    yaw: 0.2,
    tiltX: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    needsDraw: true,
  });

  useEffect(() => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 1.5, 4.35);
    camera.lookAt(0, 0.92, 0);

    const hemi = new THREE.HemisphereLight(0xfff7ea, 0x4b4640, 0.95);
    const key = new THREE.DirectionalLight(0xfff1dc, 1.75);
    key.position.set(3.2, 5.2, 3.8);
    const fill = new THREE.DirectionalLight(0xe2e8f0, 0.55);
    fill.position.set(-3.2, 2.0, 2.8);
    const rim = new THREE.DirectionalLight(0xdbeafe, 0.9);
    rim.position.set(-3.6, 3.4, -3.2);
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
      opacity: 0.34,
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
        meshRef.current.geometry.dispose();
        (meshRef.current.material as THREE.Material).dispose();
      }
    };
  }, []);

  // Observe viewport visibility so off-screen catalog STL files lazy-load smoothly
  useEffect(() => {
    if (customBuffer) {
      setInView(true);
      return;
    }
    const el = wrapRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          obs.disconnect();
        }
      },
      { rootMargin: "250px" }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [stlUrl, customBuffer]);

  // Load & normalize STL geometry
  useEffect(() => {
    if (!inView && !customBuffer) return;
    let active = true;
    setLoading(true);

    const loadPromise = customBuffer
      ? Promise.resolve(stlLoader.parse(customBuffer.slice(0)))
      : stlUrl
      ? loadGeometryFromUrl(stlUrl)
      : Promise.reject(new Error("No STL source"));

    loadPromise
      .then((rawGeom) => {
        if (!active || !spinGroupRef.current || !tiltGroupRef.current || !cameraRef.current) return;
        if (onMetrics) {
          onMetrics(computeStlMetrics(rawGeom, targetScaleMm));
        }

        const geom = rawGeom.clone();
        geom.rotateX(-Math.PI / 2); // Z-up STL -> Y-up Three.js
        geom.computeBoundingBox();
        const box = geom.boundingBox!;
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const normScale = 2.0 / maxDim;
        const center = new THREE.Vector3();
        box.getCenter(center);

        geom.translate(-center.x, -box.min.y, -center.z);
        geom.scale(normScale, normScale, normScale);
        geom.computeVertexNormals();

        const normHeight = size.y * normScale;
        const pivotY = Math.max(0.35, normHeight * 0.5);
        tiltGroupRef.current.position.set(0, pivotY, 0);
        spinGroupRef.current.position.set(0, -pivotY, 0);
        cameraRef.current.position.set(0, Math.max(0.85, pivotY + 0.52), 4.3);
        cameraRef.current.lookAt(0, pivotY - 0.04, 0);

        if (meshRef.current) {
          spinGroupRef.current.remove(meshRef.current);
          meshRef.current.geometry.dispose();
          (meshRef.current.material as THREE.Material).dispose();
        }

        const mat = new THREE.MeshStandardMaterial({
          color: 0xbcb7ae,
          roughness: 0.42,
          metalness: 0.08,
        });
        const mesh = new THREE.Mesh(geom, mat);
        mesh.rotation.y = (frontYawDeg * Math.PI) / 180;
        spinGroupRef.current.add(mesh);
        meshRef.current = mesh;

        setLoading(false);
        rotState.current.needsDraw = true;
        setGeomVersion((v) => v + 1);
      })
      .catch((err) => {
        if (active) console.error("STL load error:", err);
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

  // Update lighting & contact shadow on Day/Night switch
  useEffect(() => {
    const lights = lightsRef.current;
    if (lights) {
      if (theme === "night") {
        lights.hemi.color.setHex(0x8fa8e0);
        lights.hemi.groundColor.setHex(0x281e18);
        lights.hemi.intensity = 0.85;
        lights.key.color.setHex(0xff9b54);
        lights.key.position.set(3.8, 3.6, 3.2);
        lights.key.intensity = 2.05;
        lights.fill.color.setHex(0x64748b);
        lights.fill.intensity = 0.42;
        lights.rim.color.setHex(0x7aa2ff);
        lights.rim.position.set(-4.0, 3.6, -2.2);
        lights.rim.intensity = 1.25;
      } else {
        lights.hemi.color.setHex(0xfff9f0);
        lights.hemi.groundColor.setHex(0x6a6157);
        lights.hemi.intensity = 1.05;
        lights.key.color.setHex(0xfff3e0);
        lights.key.position.set(3.2, 5.2, 3.8);
        lights.key.intensity = 1.72;
        lights.fill.color.setHex(0xe2e8f0);
        lights.fill.intensity = 0.56;
        lights.rim.color.setHex(0xdfeaf7);
        lights.rim.position.set(-3.8, 3.0, -2.8);
        lights.rim.intensity = 0.85;
      }
    }
    if (meshRef.current) {
      const mMat = meshRef.current.material as THREE.MeshStandardMaterial;
      mMat.color.setHex(theme === "night" ? 0xc4bfb6 : 0xb7b2a9);
    }
    if (shadowRef.current) {
      (shadowRef.current.material as THREE.MeshBasicMaterial).opacity = theme === "night" ? 0.48 : 0.3;
    }
    rotState.current.needsDraw = true;
  }, [theme, geomVersion]);

  useEffect(() => {
    let raf = 0;

    const drawFrame = () => {
      raf = requestAnimationFrame(drawFrame);
      const wrap = wrapRef.current;
      const canvas = canvasRef.current;
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      const tiltGroup = tiltGroupRef.current;
      const spinGroup = spinGroupRef.current;
      if (!wrap || !canvas || !scene || !camera || !tiltGroup || !spinGroup) return;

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

      if (!st.needsDraw) return;
      st.needsDraw = false;

      const w = Math.max(96, Math.floor(wrap.clientWidth));
      const h = Math.max(96, Math.floor(wrap.clientHeight));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      camera.aspect = w / h;
      camera.updateProjectionMatrix();

      // Strictly 2-axis transform: screen-space pitch X + vertical turntable Y (zero Z roll)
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
  }, [autoSpin]);

  const MAX_TILT = (30 * Math.PI) / 180;

  const handlePointerDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    rotState.current.dragging = true;
    rotState.current.lastX = e.clientX;
    rotState.current.lastY = e.clientY;
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const st = rotState.current;
    if (!st.dragging) return;
    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;

    // 2 clean orthogonal axes driven directly by pointer X / Y
    st.yaw += dx * 0.012;
    st.tiltX = Math.max(-MAX_TILT, Math.min(MAX_TILT, st.tiltX + dy * 0.008));
    st.needsDraw = true;
  };

  const handlePointerUp = () => {
    rotState.current.dragging = false;
    rotState.current.needsDraw = true;
  };

  return (
    <div
      ref={wrapRef}
      className={`stl-viewer-wrap ${className}`}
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
