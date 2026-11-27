import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import type { MagicSchool, PrintScale, Theme } from "@forgemini/shared";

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
  magicSchool?: MagicSchool;
  targetScaleMm?: PrintScale;
  onMetrics?: (m: StlMetrics) => void;
  className?: string;
}

interface AnimEntry {
  obj: THREE.Object3D;
  kind: "float" | "spin" | "orbit";
  baseY: number;
  speed: number;
  phase: number;
}

// Shared module-level Three.js WebGLRenderer + geometry cache to prevent WebGL context loss across 14+ cards
let sharedRenderer: THREE.WebGLRenderer | null = null;
const stlLoader = new STLLoader();
const geometryCache = new Map<string, Promise<THREE.BufferGeometry>>();

function getSharedRenderer(w: number, h: number): THREE.WebGLRenderer {
  if (!sharedRenderer) {
    sharedRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    sharedRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  }
  sharedRenderer.setSize(w, h, false);
  return sharedRenderer;
}

function loadGeometryFromUrl(url: string): Promise<THREE.BufferGeometry> {
  let cached = geometryCache.get(url);
  if (!cached) {
    cached = fetch(url)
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

function createEffectMaterial(color: number, emissive: number, theme: Theme, metalness = 0.14): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity: theme === "night" ? 0.58 : 0.24,
    roughness: 0.25,
    metalness,
    transparent: true,
    opacity: theme === "night" ? 0.88 : 0.8,
  });
}

function disposeGroup(group: THREE.Group): void {
  const geoms = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  group.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) geoms.add(mesh.geometry);
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => mats.add(m));
      } else {
        mats.add(mesh.material);
      }
    }
  });
  geoms.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

/**
 * Builds genuine 3D resin printable sculpt attachments per D&D magic school
 * (flames, summoning arch, astrolabe rings, hex barrier plates, helical vines, crystals, mirror shards, necromancy bone spires).
 */
function buildMagicEffectGroup(school: MagicSchool, theme: Theme): { group: THREE.Group; anims: AnimEntry[] } | null {
  if (!school || school === "none") return null;

  const group = new THREE.Group();
  const anims: AnimEntry[] = [];

  if (school === "evocation") {
    const matFlame = createEffectMaterial(0xe85a34, 0xd9381e, theme, 0.08);
    const matCore = createEffectMaterial(0xfbbf24, 0xf59e0b, theme, 0.05);
    const tongueGeom = new THREE.ConeGeometry(0.14, 0.85, 6);
    const emberGeom = new THREE.OctahedronGeometry(0.075, 0);

    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * Math.PI * 2 + 0.25;
      const radius = 0.72 + (i % 3) * 0.08;
      const hScale = 0.65 + (i % 3) * 0.38;
      const mesh = new THREE.Mesh(tongueGeom, i % 3 === 0 ? matCore : matFlame);
      mesh.position.set(Math.cos(angle) * radius, 0.36 * hScale + 0.04, Math.sin(angle) * radius);
      mesh.scale.set(1, hScale, 0.7);
      mesh.lookAt(0, mesh.position.y + 1.2, 0);
      mesh.rotateX(0.32);
      group.add(mesh);
    }

    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2;
      const orb = new THREE.Mesh(emberGeom, matCore);
      const y = 0.85 + (i % 3) * 0.35;
      orb.position.set(Math.cos(angle) * 0.92, y, Math.sin(angle) * 0.92);
      group.add(orb);
      anims.push({ obj: orb, kind: "float", baseY: y, speed: 1.8, phase: i * 1.1 });
    }
    const light = new THREE.PointLight(0xff6b35, theme === "night" ? 2.4 : 1.1, 4.5);
    light.position.set(0, 0.8, 0.6);
    group.add(light);
  } else if (school === "conjuration") {
    const matPortal = createEffectMaterial(0x3b82f6, 0x1d4ed8, theme, 0.2);
    const matCrystal = createEffectMaterial(0x93c5fd, 0x3b82f6, theme, 0.15);

    const archGeom = new THREE.TorusGeometry(0.95, 0.055, 8, 28, Math.PI * 1.25);
    const arch = new THREE.Mesh(archGeom, matPortal);
    arch.position.set(0, 1.05, -0.45);
    arch.rotation.z = -Math.PI * 0.125;
    group.add(arch);

    const spireGeom = new THREE.ConeGeometry(0.085, 0.44, 5);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const crystal = new THREE.Mesh(spireGeom, matCrystal);
      const y = 0.65 + (i % 2) * 0.45;
      crystal.position.set(Math.cos(ang) * 0.88, y, Math.sin(ang) * 0.88);
      crystal.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.25;
      group.add(crystal);
      anims.push({ obj: crystal, kind: "float", baseY: y, speed: 1.5, phase: i });
    }
    const light = new THREE.PointLight(0x3b82f6, theme === "night" ? 2.2 : 1.0, 4.5);
    light.position.set(0, 1.1, -0.4);
    group.add(light);
  } else if (school === "divination") {
    const matGold = createEffectMaterial(0xd4a44a, 0xa16207, theme, 0.45);
    const matEye = createEffectMaterial(0xfef08a, 0xeab308, theme, 0.15);

    const ringOuterGeom = new THREE.TorusGeometry(1.02, 0.032, 8, 36);
    const ringInnerGeom = new THREE.TorusGeometry(0.84, 0.026, 8, 32);

    const ringOuter = new THREE.Mesh(ringOuterGeom, matGold);
    ringOuter.position.set(0, 1.08, -0.05);
    ringOuter.rotation.set(0.55, 0.2, 0.35);
    group.add(ringOuter);
    anims.push({ obj: ringOuter, kind: "spin", baseY: 1.08, speed: 0.35, phase: 0 });

    const ringInner = new THREE.Mesh(ringInnerGeom, matGold);
    ringInner.position.set(0, 1.08, -0.05);
    ringInner.rotation.set(-0.6, 0.5, -0.4);
    group.add(ringInner);
    anims.push({ obj: ringInner, kind: "spin", baseY: 1.08, speed: -0.45, phase: 1.2 });

    const prismGeom = new THREE.OctahedronGeometry(0.14, 0);
    const prism = new THREE.Mesh(prismGeom, matEye);
    prism.position.set(0, 2.02, -0.35);
    prism.scale.set(0.85, 1.4, 0.85);
    group.add(prism);
    anims.push({ obj: prism, kind: "float", baseY: 2.02, speed: 1.6, phase: 0.4 });
    const light = new THREE.PointLight(0xeab308, theme === "night" ? 1.8 : 0.9, 4.2);
    light.position.set(0, 1.9, 0.3);
    group.add(light);
  } else if (school === "abjuration") {
    const matWard = createEffectMaterial(0x60a5fa, 0x2563eb, theme, 0.25);
    const hexGeom = new THREE.CylinderGeometry(0.28, 0.28, 0.045, 6);
    hexGeom.rotateX(Math.PI / 2);

    const angles = [-0.95, -0.48, 0, 0.48, 0.95];
    angles.forEach((ang, idx) => {
      const shield = new THREE.Mesh(hexGeom, matWard);
      const r = 0.88;
      const y = idx % 2 === 0 ? 0.62 : 0.96;
      shield.position.set(Math.sin(ang) * r, y, Math.cos(ang) * r * 0.72);
      shield.lookAt(0, y, 0);
      group.add(shield);
      anims.push({ obj: shield, kind: "float", baseY: y, speed: 1.3, phase: idx * 0.7 });
    });
    const light = new THREE.PointLight(0x60a5fa, theme === "night" ? 2.1 : 0.95, 4.2);
    light.position.set(0, 0.9, 1.0);
    group.add(light);
  } else if (school === "enchantment") {
    const matVine = createEffectMaterial(0x22c55e, 0x15803d, theme, 0.16);
    const matGem = createEffectMaterial(0x86efac, 0x16a34a, theme, 0.22);

    for (let s = 0; s < 2; s++) {
      const pts: THREE.Vector3[] = [];
      const offset = s * Math.PI;
      for (let i = 0; i <= 18; i++) {
        const t = i / 18;
        const a = t * Math.PI * 2.2 + offset;
        const rad = 0.86 - t * 0.28;
        pts.push(new THREE.Vector3(Math.cos(a) * rad, 0.14 + t * 1.48, Math.sin(a) * rad));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeom = new THREE.TubeGeometry(curve, 28, 0.036, 6, false);
      group.add(new THREE.Mesh(tubeGeom, matVine));
    }

    const gemGeom = new THREE.OctahedronGeometry(0.08, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const y = 0.55 + (i % 3) * 0.42;
      const gem = new THREE.Mesh(gemGeom, matGem);
      gem.position.set(Math.cos(a) * 0.76, y, Math.sin(a) * 0.76);
      group.add(gem);
      anims.push({ obj: gem, kind: "float", baseY: y, speed: 1.7, phase: i * 0.9 });
    }
    const light = new THREE.PointLight(0x22c55e, theme === "night" ? 2.0 : 0.9, 4.2);
    light.position.set(0, 1.0, 0.7);
    group.add(light);
  } else if (school === "transmutation") {
    const matAmber = createEffectMaterial(0xf59e0b, 0xb45309, theme, 0.35);
    const matCube = createEffectMaterial(0xfcd34d, 0xd97706, theme, 0.55);
    const crystalGeom = new THREE.ConeGeometry(0.11, 0.58, 6);
    const cubeGeom = new THREE.BoxGeometry(0.16, 0.16, 0.16);

    const clusters = [0.4, 2.5, 4.4];
    clusters.forEach((baseAngle) => {
      for (let k = -1; k <= 1; k++) {
        const c = new THREE.Mesh(crystalGeom, matAmber);
        const a = baseAngle + k * 0.18;
        const h = k === 0 ? 1.05 : 0.7;
        c.scale.set(1, h, 1);
        c.position.set(Math.cos(a) * 0.78, 0.25 * h + 0.06, Math.sin(a) * 0.78);
        c.rotation.z = Math.cos(a) * -0.35;
        c.rotation.x = Math.sin(a) * 0.35;
        group.add(c);
      }
    });

    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.7;
      const cube = new THREE.Mesh(cubeGeom, matCube);
      const y = 1.15 + i * 0.22;
      cube.position.set(Math.cos(a) * 0.82, y, Math.sin(a) * 0.82);
      cube.rotation.set(0.6, 0.8, 0.4);
      group.add(cube);
      anims.push({ obj: cube, kind: "spin", baseY: y, speed: 0.75, phase: i });
    }
    const light = new THREE.PointLight(0xf59e0b, theme === "night" ? 2.1 : 0.9, 4.2);
    light.position.set(0.4, 1.0, 0.7);
    group.add(light);
  } else if (school === "illusion") {
    const matMirror = createEffectMaterial(0xa855f7, 0x7e22ce, theme, 0.4);
    const shardGeom = new THREE.OctahedronGeometry(0.12, 0);

    for (let i = 0; i < 8; i++) {
      const t = i / 8;
      const a = t * Math.PI * 2.2;
      const y = 0.45 + t * 1.25;
      const shard = new THREE.Mesh(shardGeom, matMirror);
      shard.scale.set(0.55, 1.9, 0.25);
      shard.position.set(Math.cos(a) * 0.82, y, Math.sin(a) * 0.82);
      shard.lookAt(0, y, 0);
      group.add(shard);
      anims.push({ obj: shard, kind: "float", baseY: y, speed: 1.9, phase: i * 0.8 });
    }
    const light = new THREE.PointLight(0xa855f7, theme === "night" ? 2.2 : 0.95, 4.2);
    light.position.set(-0.4, 1.2, 0.6);
    group.add(light);
  } else if (school === "necromancy") {
    const matBone = createEffectMaterial(0x94a3b8, 0x334155, theme, 0.25);
    const matWisp = createEffectMaterial(0x5eead4, 0x0f766e, theme, 0.1);
    const spireGeom = new THREE.ConeGeometry(0.085, 0.95, 5);
    const wispGeom = new THREE.DodecahedronGeometry(0.09, 0);

    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const spire = new THREE.Mesh(spireGeom, matBone);
      const h = 0.72 + (i % 3) * 0.24;
      spire.scale.set(1, h, 1);
      spire.position.set(Math.cos(a) * 0.82, 0.42 * h + 0.04, Math.sin(a) * 0.82);
      spire.lookAt(0, 1.5, 0);
      spire.rotateX(Math.PI * 0.42);
      group.add(spire);
    }

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.35;
      const y = 0.9 + (i % 2) * 0.52;
      const wisp = new THREE.Mesh(wispGeom, matWisp);
      wisp.position.set(Math.cos(a) * 0.88, y, Math.sin(a) * 0.88);
      group.add(wisp);
      anims.push({ obj: wisp, kind: "float", baseY: y, speed: 1.55, phase: i * 1.4 });
    }
    const light = new THREE.PointLight(0x2dd4bf, theme === "night" ? 2.1 : 0.85, 4.4);
    light.position.set(0, 0.9, 0.7);
    group.add(light);
  }

  return { group, anims };
}

export const StlViewer: React.FC<StlViewerProps> = ({
  stlUrl,
  customBuffer,
  theme,
  autoSpin = false,
  magicSchool = "none",
  targetScaleMm = 32,
  onMetrics,
  className = "",
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [loading, setLoading] = useState(true);
  const [geomVersion, setGeomVersion] = useState(0);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const tiltGroupRef = useRef<THREE.Group | null>(null);
  const spinGroupRef = useRef<THREE.Group | null>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);
  const magicGroupRef = useRef<THREE.Group | null>(null);
  const animsRef = useRef<AnimEntry[]>([]);
  const clockRef = useRef(0);
  const hasMagicRef = useRef(false);
  const lightsRef = useRef<{
    hemi: THREE.HemisphereLight;
    key: THREE.DirectionalLight;
    rim: THREE.DirectionalLight;
  } | null>(null);

  // Nested screen-space tilt + vertical turntable spin:
  // tiltGroup (world/screen XYZ, clamped +-30deg, springs back to 0) -> spinGroup (local Y 360deg persistent).
  const rotState = useRef({
    yaw: 0.18, // Front 3/4 pose facing user
    tiltX: 0,
    tiltZ: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    needsDraw: true,
  });

  useEffect(() => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 1.55, 4.35);
    camera.lookAt(0, 0.95, 0);

    const hemi = new THREE.HemisphereLight(0xfff7ea, 0x4b4640, 1.05);
    const key = new THREE.DirectionalLight(0xfff1dc, 1.8);
    key.position.set(3.2, 5.0, 3.8);
    const rim = new THREE.DirectionalLight(0xdbeafe, 0.7);
    rim.position.set(-3.8, 2.6, -2.8);
    scene.add(hemi, key, rim);

    // Pivot tilt around center of mass (y = 1.0) in screen space
    const tiltGroup = new THREE.Group();
    tiltGroup.position.set(0, 1.0, 0);
    tiltGroup.rotation.order = "XYZ";
    scene.add(tiltGroup);

    const spinGroup = new THREE.Group();
    spinGroup.position.set(0, -1.0, 0);
    tiltGroup.add(spinGroup);

    sceneRef.current = scene;
    cameraRef.current = camera;
    tiltGroupRef.current = tiltGroup;
    spinGroupRef.current = spinGroup;
    lightsRef.current = { hemi, key, rim };

    return () => {
      if (magicGroupRef.current) {
        disposeGroup(magicGroupRef.current);
        magicGroupRef.current = null;
      }
      if (meshRef.current) {
        meshRef.current.geometry.dispose();
        (meshRef.current.material as THREE.Material).dispose();
      }
    };
  }, []);

  // Load STL geometry (flip Y by PI so front of miniature faces +Z camera!)
  useEffect(() => {
    let active = true;
    setLoading(true);

    const loadPromise = customBuffer
      ? Promise.resolve(stlLoader.parse(customBuffer.slice(0)))
      : stlUrl
      ? loadGeometryFromUrl(stlUrl)
      : Promise.reject(new Error("No STL source"));

    loadPromise
      .then((rawGeom) => {
        if (!active || !spinGroupRef.current) return;
        if (onMetrics) {
          onMetrics(computeStlMetrics(rawGeom, targetScaleMm));
        }

        const geom = rawGeom.clone();
        geom.rotateX(-Math.PI / 2); // Z-up STL -> Y-up Three.js
        geom.rotateY(Math.PI); // Face forward toward camera (+Z) instead of showing cape/back
        geom.computeBoundingBox();
        const box = geom.boundingBox!;
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const normScale = 2.05 / maxDim;
        const center = new THREE.Vector3();
        box.getCenter(center);

        geom.translate(-center.x, -box.min.y, -center.z);
        geom.scale(normScale, normScale, normScale);
        geom.computeVertexNormals();

        if (meshRef.current) {
          spinGroupRef.current.remove(meshRef.current);
          meshRef.current.geometry.dispose();
          (meshRef.current.material as THREE.Material).dispose();
        }

        const mat = new THREE.MeshStandardMaterial({
          color: 0xb6b2ab,
          roughness: 0.52,
          metalness: 0.08,
        });
        const mesh = new THREE.Mesh(geom, mat);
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
  }, [stlUrl, customBuffer, targetScaleMm]);

  // Update lighting & 3D Magic School sculpt attachment
  useEffect(() => {
    const lights = lightsRef.current;
    if (lights) {
      if (theme === "night") {
        lights.hemi.color.setHex(0x8ba2d8);
        lights.hemi.groundColor.setHex(0x281e18);
        lights.hemi.intensity = 0.85;
        lights.key.color.setHex(0xff9248);
        lights.key.position.set(3.8, 3.2, 3.0);
        lights.key.intensity = 2.15;
        lights.rim.color.setHex(0x6b93ff);
        lights.rim.position.set(-4.0, 3.6, -1.8);
        lights.rim.intensity = 1.25;
      } else {
        lights.hemi.color.setHex(0xfff9f0);
        lights.hemi.groundColor.setHex(0x6a6157);
        lights.hemi.intensity = 1.15;
        lights.key.color.setHex(0xfff2de);
        lights.key.position.set(3.2, 5.2, 3.8);
        lights.key.intensity = 1.75;
        lights.rim.color.setHex(0xdfeaf7);
        lights.rim.position.set(-3.8, 2.8, -2.6);
        lights.rim.intensity = 0.72;
      }
    }

    const spinGroup = spinGroupRef.current;
    if (spinGroup) {
      if (magicGroupRef.current) {
        spinGroup.remove(magicGroupRef.current);
        disposeGroup(magicGroupRef.current);
        magicGroupRef.current = null;
        animsRef.current = [];
      }

      const built = buildMagicEffectGroup(magicSchool, theme);
      if (built) {
        spinGroup.add(built.group);
        magicGroupRef.current = built.group;
        animsRef.current = built.anims;
        hasMagicRef.current = true;
      } else {
        hasMagicRef.current = false;
      }
    }

    rotState.current.needsDraw = true;
  }, [theme, magicSchool, geomVersion]);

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
        st.yaw += 0.008;
        st.needsDraw = true;
      }
      if (hasMagicRef.current && animsRef.current.length > 0) {
        clockRef.current += 0.016;
        for (const a of animsRef.current) {
          if (a.kind === "float") {
            a.obj.position.y = a.baseY + Math.sin(clockRef.current * a.speed + a.phase) * 0.045;
            a.obj.rotation.y += 0.012;
          } else if (a.kind === "spin") {
            a.obj.rotation.y += 0.008 * a.speed;
            a.obj.rotation.x += 0.004 * a.speed;
          }
        }
        st.needsDraw = true;
      }

      if (!st.dragging && (Math.abs(st.tiltX) > 0.001 || Math.abs(st.tiltZ) > 0.001)) {
        st.tiltX *= 0.84;
        st.tiltZ *= 0.84;
        if (Math.abs(st.tiltX) <= 0.001) st.tiltX = 0;
        if (Math.abs(st.tiltZ) <= 0.001) st.tiltZ = 0;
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

      // Screen-space center-of-mass tilt + persistent turntable yaw
      tiltGroup.rotation.x = st.tiltX;
      tiltGroup.rotation.z = st.tiltZ;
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

    st.yaw += dx * 0.012;
    st.tiltX = Math.max(-MAX_TILT, Math.min(MAX_TILT, st.tiltX + dy * 0.008));
    st.tiltZ = Math.max(-MAX_TILT * 0.45, Math.min(MAX_TILT * 0.45, st.tiltZ - dx * 0.0018));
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
