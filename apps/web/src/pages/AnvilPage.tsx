import React, { useEffect, useMemo, useRef, useState } from "react";
import type { Generate3DResponse, MiniatureCategory, ParsedCharacterSheet, PrintScale, ResinType } from "@forgemini/shared";
import {
  computeForgePrice,
  useApp,
  type BaseDiameterMm,
  type BaseShape,
} from "../context/AppContext";
import { TEXT } from "../i18n/translations";
import {
  renderStlSnapshot,
  StlViewer,
  type AnvilStudioOptions,
  type CameraPreset,
  type StlMetrics,
  type StudioDragMode,
  type StudioMaterialMode,
} from "../components/StlViewer";
import { DEMO_SHEETS, parseCharacterSheetJson } from "../utils/sheetParser";

type AnvilTab = "builder" | "models" | "sheet" | "ai3d";
type AiMode = "text" | "image";

const QUICK_PROMPTS_UK = [
  "Паладин із щитом і списом",
  "Тіньовий асасин з кинджалами",
  "Ліч-некромант із посохом",
];
const QUICK_PROMPTS_EN = [
  "Paladin with spear and shield",
  "Shadow assassin with twin daggers",
  "Necromancer lich with skull staff",
];

const BASE_SHAPES: BaseShape[] = ["round", "square", "hex", "none"];
const BASE_DIAMETERS: BaseDiameterMm[] = [25, 32, 50, 75];

export const AnvilPage: React.FC = () => {
  const { lang, theme, miniatures, forge, setForge, setPage, addToCart } = useApp();
  const t = TEXT[lang].anvil;
  const tCat = TEXT[lang].catalog;

  const [tab, setTab] = useState<AnvilTab>("builder");
  const [modelCat, setModelCat] = useState<"all" | MiniatureCategory>("all");
  const [modelQuery, setModelQuery] = useState("");

  // Viewport studio controls
  const [showGrid, setShowGrid] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [showRuler, setShowRuler] = useState(true);
  const [autoSpin, setAutoSpin] = useState(false);
  const [dragMode, setDragMode] = useState<StudioDragMode>("orbit");
  const [cubePos, setCubePos] = useState({ x: 1.12, z: 0.25 });
  const [snapshots, setSnapshots] = useState<Record<string, string>>({});
  const [materialMode, setMaterialMode] = useState<StudioMaterialMode>(
    forge.resinType === "abs_like" ? "abs_like" : "grey_8k"
  );
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("default");
  const [cameraPresetSeq, setCameraPresetSeq] = useState(0);

  // VTT & AI states
  const [aiMode, setAiMode] = useState<AiMode>("text");
  const [metrics, setMetrics] = useState<StlMetrics | null>(null);
  const [parsedSheet, setParsedSheet] = useState<ParsedCharacterSheet | null>(null);
  const [activeDemoId, setActiveDemoId] = useState<string | null>(null);
  const [sheetDragOver, setSheetDragOver] = useState(false);
  const [artDragOver, setArtDragOver] = useState(false);
  const [sheetError, setSheetError] = useState("");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiKey, setAiKey] = useState("");
  const [aiArtName, setAiArtName] = useState("");
  const [aiArtPreviewUrl, setAiArtPreviewUrl] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiStatus, setAiStatus] = useState("");
  const [addedFeedback, setAddedFeedback] = useState(false);

  const stlInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const artInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (aiArtPreviewUrl) URL.revokeObjectURL(aiArtPreviewUrl);
    };
  }, [aiArtPreviewUrl]);

  const prices = computeForgePrice(forge.scaleMm, forge.resinType, "none");
  const title = forge.customStlName || (lang === "uk" ? forge.miniatureTitleUk : forge.miniatureTitleEn);
  const activeMini = miniatures.find((m) => m.slug === forge.miniatureSlug);

  const filteredModels = useMemo(() => {
    const q = modelQuery.trim().toLowerCase();
    return miniatures.filter((m) => {
      if (modelCat !== "all" && m.category !== modelCat) return false;
      if (q) {
        const hay = `${m.name_uk} ${m.name_en}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [miniatures, modelCat, modelQuery]);

  // Lazily render cached static 2D snapshots when the Models picker tab is open
  useEffect(() => {
    if (tab !== "models" || filteredModels.length === 0) return;
    let cancelled = false;
    for (const m of filteredModels) {
      const key = `${m.slug}|${theme}`;
      if (snapshots[key]) continue;
      renderStlSnapshot(m.stl_url, m.front_yaw_deg ?? 0, theme)
        .then((dataUrl) => {
          if (cancelled) return;
          setSnapshots((prev) => (prev[key] ? prev : { ...prev, [key]: dataUrl }));
        })
        .catch(() => {
          /* ignore individual snapshot failures */
        });
    }
    return () => {
      cancelled = true;
    };
  }, [tab, filteredModels, theme]);

  const studioOptions = useMemo<AnvilStudioOptions>(
    () => ({
      showGrid,
      wireframe,
      showRuler,
      materialMode,
      baseShape: forge.baseShape,
      baseDiameterMm: forge.baseDiameterMm,
      scaleFactor: forge.scaleFactor,
      yawOffsetDeg: forge.yawOffsetDeg,
      offsetX: forge.offsetX,
      offsetZ: forge.offsetZ,
      cubeX: cubePos.x,
      cubeZ: cubePos.z,
      dragMode,
      cameraPreset,
      cameraPresetSeq,
      onMoveMiniature: (x, z) => setForge((p) => ({ ...p, offsetX: x, offsetZ: z })),
      onMoveCube: (x, z) => setCubePos({ x, z }),
    }),
    [
      showGrid,
      wireframe,
      showRuler,
      materialMode,
      forge.baseShape,
      forge.baseDiameterMm,
      forge.scaleFactor,
      forge.yawOffsetDeg,
      forge.offsetX,
      forge.offsetZ,
      cubePos.x,
      cubePos.z,
      dragMode,
      cameraPreset,
      cameraPresetSeq,
      setForge,
    ]
  );

  const triggerCamera = (preset: CameraPreset) => {
    setCameraPreset(preset);
    setCameraPresetSeq((s) => s + 1);
  };

  const handleStlFile = async (file: File) => {
    const buf = await file.arrayBuffer();
    setForge((prev) => ({
      ...prev,
      miniatureSlug: "custom-stl",
      miniatureTitleUk: file.name,
      miniatureTitleEn: file.name,
      frontYawDeg: 0,
      yawOffsetDeg: 0,
      offsetX: 0,
      offsetZ: 0,
      customStlName: file.name,
      customStlBuffer: buf,
    }));
  };

  const handleArtFile = (file: File) => {
    if (aiArtPreviewUrl) URL.revokeObjectURL(aiArtPreviewUrl);
    setAiArtName(file.name);
    setAiArtPreviewUrl(URL.createObjectURL(file));
  };

  const applyParsedSheet = (rawJson: string, demoId?: string) => {
    setSheetError("");
    if (demoId) setActiveDemoId(demoId);
    try {
      const sheet = parseCharacterSheetJson(rawJson);
      setParsedSheet(sheet);
      const match = miniatures.find((m) => m.slug === sheet.suggestedMiniatureSlug) || miniatures[0];
      setForge((prev) => ({
        ...prev,
        miniatureSlug: match ? match.slug : sheet.suggestedMiniatureSlug,
        miniatureTitleUk: match ? match.name_uk : sheet.name,
        miniatureTitleEn: match ? match.name_en : sheet.name,
        stlUrl: match ? match.stl_url : prev.stlUrl,
        frontYawDeg: match ? match.front_yaw_deg ?? 0 : 0,
        customStlBuffer: undefined,
        customStlName: undefined,
        magicSchool: "none",
        characterSummary: `${sheet.name} — ${sheet.race} ${sheet.characterClass} (Lvl ${sheet.level})`,
      }));
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleAiGenerate = async () => {
    if (!aiPrompt.trim() && !aiArtName) return;
    setAiLoading(true);
    setAiStatus("");
    try {
      const res = await fetch("/api/generate-3d", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: aiMode,
          prompt: aiPrompt.trim() || aiArtName,
          imageName: aiArtName || undefined,
          apiKey: aiKey.trim() || undefined,
        }),
      });
      const data = (await res.json()) as Generate3DResponse;
      if (data.matchedSlug) {
        const match = miniatures.find((m) => m.slug === data.matchedSlug);
        if (match) {
          setForge((prev) => ({
            ...prev,
            miniatureSlug: match.slug,
            miniatureTitleUk: match.name_uk,
            miniatureTitleEn: match.name_en,
            stlUrl: match.stl_url,
            frontYawDeg: match.front_yaw_deg ?? 0,
            customStlBuffer: undefined,
            customStlName: undefined,
            magicSchool: "none",
          }));
        }
      }
      setAiStatus(lang === "uk" ? data.messageUk : data.messageEn);
    } catch (err) {
      setAiStatus(err instanceof Error ? err.message : String(err));
    } finally {
      setAiLoading(false);
    }
  };

  const buildCartPayload = () => {
    const baseSpec =
      forge.baseShape === "none"
        ? lang === "uk"
          ? "Без підставки"
          : "No base"
        : `${t.baseShapes[forge.baseShape]} ${forge.baseDiameterMm}mm`;
    const dimText = metrics
      ? `${metrics.widthMm}×${metrics.depthMm}×${metrics.heightMm} mm · ${baseSpec}`
      : baseSpec;

    return {
      miniatureSlug: forge.miniatureSlug,
      miniatureTitle: title,
      titleUk: forge.customStlName || forge.miniatureTitleUk,
      titleEn: forge.customStlName || forge.miniatureTitleEn,
      stlUrl: forge.stlUrl,
      frontYawDeg: forge.frontYawDeg + forge.yawOffsetDeg,
      scaleMm: forge.scaleMm,
      resinType: forge.resinType,
      magicSchool: "none" as const,
      quantity: 1,
      unitPriceUah: prices.uah,
      unitPriceUsd: prices.usd,
      characterSummary: forge.characterSummary,
      dimensionsText: dimText,
    };
  };

  const handleAddToCart = () => {
    addToCart(buildCartPayload());
    setAddedFeedback(true);
    window.setTimeout(() => setAddedFeedback(false), 2400);
  };

  const handleOrderNow = () => {
    addToCart(buildCartPayload());
    setPage("order");
  };

  const handleDownloadStl = () => {
    if (forge.customStlBuffer) {
      const blob = new Blob([forge.customStlBuffer], { type: "model/stl" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = forge.customStlName || "forgemini_custom.stl";
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    const a = document.createElement("a");
    a.href = forge.stlUrl;
    a.download = `${forge.miniatureSlug}.stl`;
    a.click();
  };

  const effectiveHeightMm = Math.round(forge.scaleMm * forge.scaleFactor);
  const tabIndex = (["builder", "models", "sheet", "ai3d"] as AnvilTab[]).indexOf(tab);

  return (
    <main className="container anvil-studio-page">
      <div className="anvil-studio-grid">
        {/* Left: 2.5D Anvil Workbench Stage + Interactive 3D Canvas */}
        <section className="anvil-stage-card">
          {/* Top compact model HUD (floats on desktop, clean top header bar on mobile) */}
          <div className="anvil-hud-top">
            <div className="anvil-hud-title">
              <strong className="serif">{title}</strong>
              <span className="anvil-hud-meta">
                {effectiveHeightMm} mm
                {metrics ? ` · ${metrics.widthMm}×${metrics.depthMm} mm · ${metrics.volumeCm3} cm³` : ""}
              </span>
            </div>

            <div className="anvil-hud-quick">
              <input
                ref={stlInputRef}
                type="file"
                accept=".stl"
                style={{ display: "none" }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleStlFile(f);
                }}
              />
              <button
                type="button"
                className="anvil-icon-btn"
                title={t.dropHint}
                aria-label={t.dropHint}
                onClick={() => stlInputRef.current?.click()}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
              </button>
              <button
                type="button"
                className="anvil-icon-btn"
                title={t.exportStl}
                aria-label={t.exportStl}
                onClick={handleDownloadStl}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
              </button>
            </div>
          </div>

          {/* Unobstructed 2.5D Anvil + 3D Miniature Viewport */}
          <div className="anvil-stage-viewport">
            <img
              src="/assets/anvil_stage.jpg"
              alt=""
              aria-hidden="true"
              className="anvil-stage-backdrop"
            />
            <div className="anvil-stage-vignette" aria-hidden="true" />
            <div className={`anvil-canvas-layer ${dragMode === "move" ? "is-move-mode" : ""}`}>
              <StlViewer
                stlUrl={forge.customStlBuffer ? undefined : forge.stlUrl}
                customBuffer={forge.customStlBuffer}
                frontYawDeg={forge.frontYawDeg}
                theme={theme}
                autoSpin={autoSpin}
                targetScaleMm={forge.scaleMm}
                studioOptions={studioOptions}
                onMetrics={setMetrics}
              />
            </div>
          </div>

          {/* Icon-only Camera & Viewport Toolbar (floating pill on desktop, clean dock bar on mobile) */}
          <div className="anvil-viewport-toolbar" role="toolbar" aria-label="Viewport tools">
            <button
              type="button"
              className={`anvil-tool-btn ${dragMode === "move" ? "active" : ""}`}
              title={
                lang === "uk"
                  ? "Переміщення по сітці (фігурка та куб 1 см)"
                  : "Move on grid (miniature & 1cm cube)"
              }
              aria-label="Toggle move on grid"
              onClick={() => setDragMode((m) => (m === "move" ? "orbit" : "move"))}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2v20M2 12h20" />
                <polyline points="9 5 12 2 15 5" />
                <polyline points="9 19 12 22 15 19" />
                <polyline points="5 9 2 12 5 15" />
                <polyline points="19 9 22 12 19 15" />
              </svg>
            </button>

            <span className="anvil-tool-sep" aria-hidden="true" />

            <button
              type="button"
              className={`anvil-tool-btn ${cameraPreset === "front" ? "active" : ""}`}
              title={lang === "uk" ? "Спереду" : "Front"}
              aria-label="Front view"
              onClick={() => triggerCamera("front")}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="5" y="5" width="14" height="14" rx="2" />
                <circle cx="12" cy="12" r="2.2" />
              </svg>
            </button>
            <button
              type="button"
              className={`anvil-tool-btn ${cameraPreset === "side" ? "active" : ""}`}
              title={lang === "uk" ? "Збоку" : "Side"}
              aria-label="Side view"
              onClick={() => triggerCamera("side")}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="4" y="5" width="10" height="14" rx="2" />
                <path d="M18 7v10" />
              </svg>
            </button>
            <button
              type="button"
              className={`anvil-tool-btn ${cameraPreset === "top" ? "active" : ""}`}
              title={lang === "uk" ? "Зверху" : "Top"}
              aria-label="Top view"
              onClick={() => triggerCamera("top")}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="12 3 21 8.5 12 14 3 8.5 12 3" />
                <path d="M3 15.5 12 21l9-5.5" />
              </svg>
            </button>

            <span className="anvil-tool-sep" aria-hidden="true" />

            <button
              type="button"
              className={`anvil-tool-btn ${showGrid ? "active" : ""}`}
              title={lang === "uk" ? "Сітка" : "Grid"}
              aria-label="Toggle grid"
              onClick={() => setShowGrid((v) => !v)}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <path d="M3 9h18M3 15h18M9 3v18M15 3v18" />
              </svg>
            </button>
            <button
              type="button"
              className={`anvil-tool-btn ${showRuler ? "active" : ""}`}
              title={lang === "uk" ? "Калібрувальний куб 1×1×1 см" : "1×1×1 cm reference cube"}
              aria-label="Toggle 1cm cube"
              onClick={() => setShowRuler((v) => !v)}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3z" />
                <path d="M12 12 4 7.5M12 12l8-4.5M12 12v9" />
              </svg>
            </button>
            <button
              type="button"
              className={`anvil-tool-btn ${wireframe ? "active" : ""}`}
              title="Wireframe"
              aria-label="Toggle wireframe"
              onClick={() => setWireframe((v) => !v)}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <polygon points="12 2 21 7 21 17 12 22 3 17 3 7 12 2" />
                <path d="M12 2v20M3 7l18 10M21 7L3 17" />
              </svg>
            </button>
            <button
              type="button"
              className={`anvil-tool-btn ${autoSpin ? "active" : ""}`}
              title={lang === "uk" ? "Авто-обертання" : "Auto-spin"}
              aria-label="Toggle auto-spin"
              onClick={() => setAutoSpin((v) => !v)}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                <polyline points="21 3 21 9 15 9" />
              </svg>
            </button>
            <button
              type="button"
              className="anvil-tool-btn"
              title={lang === "uk" ? "Скинути ракурс" : "Reset view"}
              aria-label="Reset camera"
              onClick={() => {
                setAutoSpin(false);
                setDragMode("orbit");
                setCubePos({ x: 1.12, z: 0.25 });
                setForge((p) => ({ ...p, offsetX: 0, offsetZ: 0 }));
                triggerCamera("default");
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
          </div>
        </section>

        {/* Right: Studio Inspector Panel */}
        <aside className="anvil-inspector">
          {/* 4-tab sliding studio bar */}
          <div className="anvil-tabs-bar" style={{ "--tab-idx": tabIndex } as React.CSSProperties}>
            <span className="anvil-tabs-thumb" aria-hidden="true" />
            {(["builder", "models", "sheet", "ai3d"] as AnvilTab[]).map((k) => (
              <button
                key={k}
                type="button"
                className={`anvil-tab-btn ${tab === k ? "active" : ""}`}
                onClick={() => setTab(k)}
              >
                {t.tabs[k]}
              </button>
            ))}
          </div>

          <div className="anvil-inspector-body">
            {/* TAB 1: 3D EDITOR */}
            {tab === "builder" && (
              <div className="anvil-panel-stack">
                {/* Active miniature compact bar -> opens visual picker */}
                <button
                  type="button"
                  className="anvil-model-trigger"
                  onClick={() => setTab("models")}
                >
                  <div>
                    <div className="anvil-micro-label">{t.modelSelect}</div>
                    <strong className="serif" style={{ fontSize: 16 }}>{title}</strong>
                  </div>
                  <span className="anvil-change-chip">{lang === "uk" ? "Змінити →" : "Change →"}</span>
                </button>

                {/* Scale & Fine Height */}
                <div className="anvil-group">
                  <div className="anvil-group-head">
                    <span>{t.scaleTitle}</span>
                    <strong>{effectiveHeightMm} mm ({Math.round(forge.scaleFactor * 100)}%)</strong>
                  </div>
                  <div className="anvil-pill-row">
                    {([28, 32, 75] as PrintScale[]).map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        className={`pill-btn ${forge.scaleMm === sc ? "active" : ""}`}
                        onClick={() => setForge((p) => ({ ...p, scaleMm: sc, scaleFactor: 1 }))}
                      >
                        {sc} mm
                      </button>
                    ))}
                  </div>
                  <input
                    type="range"
                    className="anvil-slider"
                    min={0.75}
                    max={1.35}
                    step={0.05}
                    value={forge.scaleFactor}
                    aria-label={t.scaleTitle}
                    onChange={(e) => setForge((p) => ({ ...p, scaleFactor: Number(e.target.value) }))}
                  />
                </div>

                {/* 3D Base Builder */}
                <div className="anvil-group">
                  <div className="anvil-group-head">
                    <span>{t.baseTitle}</span>
                    <strong>
                      {forge.baseShape === "none"
                        ? t.baseShapes.none
                        : `${t.baseShapes[forge.baseShape]} · ${forge.baseDiameterMm} mm`}
                    </strong>
                  </div>
                  <div className="anvil-pill-row">
                    {BASE_SHAPES.map((shape) => (
                      <button
                        key={shape}
                        type="button"
                        className={`pill-btn ${forge.baseShape === shape ? "active" : ""}`}
                        onClick={() => setForge((p) => ({ ...p, baseShape: shape }))}
                      >
                        {t.baseShapes[shape]}
                      </button>
                    ))}
                  </div>
                  {forge.baseShape !== "none" && (
                    <div className="anvil-pill-row" style={{ marginTop: 8 }}>
                      {BASE_DIAMETERS.map((d) => (
                        <button
                          key={d}
                          type="button"
                          className={`pill-btn ${forge.baseDiameterMm === d ? "active" : ""}`}
                          onClick={() => setForge((p) => ({ ...p, baseDiameterMm: d }))}
                        >
                          Ø{d}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Resin & Material Preview */}
                <div className="anvil-group">
                  <div className="anvil-group-head">
                    <span>{t.resinTitle}</span>
                    <div className="anvil-swatch-row">
                      {(
                        [
                          ["grey_8k", "#b9b4ab", "8K Grey"],
                          ["abs_like", "#4e545e", "ABS+"],
                          ["bronze", "#c29254", "Bronze"],
                        ] as const
                      ).map(([mode, hex, lbl]) => (
                        <button
                          key={mode}
                          type="button"
                          className={`anvil-swatch ${materialMode === mode ? "active" : ""}`}
                          style={{ background: hex }}
                          title={lbl}
                          aria-label={lbl}
                          onClick={() => setMaterialMode(mode)}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="anvil-pill-row">
                    {(["grey_8k", "abs_like", "stl_only"] as ResinType[]).map((r) => (
                      <button
                        key={r}
                        type="button"
                        className={`pill-btn ${forge.resinType === r ? "active" : ""}`}
                        onClick={() => {
                          setForge((p) => ({ ...p, resinType: r }));
                          if (r === "abs_like") setMaterialMode("abs_like");
                          else if (r === "grey_8k") setMaterialMode("grey_8k");
                        }}
                      >
                        {t.resinOptions[r]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Orientation & Grid Nudge */}
                <div className="anvil-group">
                  <div className="anvil-group-head">
                    <span>{t.poseTitle}</span>
                    <strong>{forge.yawOffsetDeg}°</strong>
                  </div>
                  <div className="anvil-pill-row">
                    <button
                      type="button"
                      className="pill-btn"
                      onClick={() => setForge((p) => ({ ...p, yawOffsetDeg: (p.yawOffsetDeg - 90 + 360) % 360 }))}
                    >
                      −90°
                    </button>
                    <button
                      type="button"
                      className="pill-btn"
                      onClick={() => setForge((p) => ({ ...p, yawOffsetDeg: (p.yawOffsetDeg + 90) % 360 }))}
                    >
                      +90°
                    </button>
                    <button
                      type="button"
                      className="pill-btn"
                      onClick={() => setForge((p) => ({ ...p, yawOffsetDeg: 0, offsetX: 0, offsetZ: 0 }))}
                    >
                      {lang === "uk" ? "Центр" : "Center"}
                    </button>
                  </div>
                  <div className="anvil-nudge-grid">
                    <label>
                      <span>X</span>
                      <input
                        type="range"
                        className="anvil-slider"
                        min={-1.2}
                        max={1.2}
                        step={0.05}
                        value={forge.offsetX}
                        onChange={(e) => setForge((p) => ({ ...p, offsetX: Number(e.target.value) }))}
                      />
                    </label>
                    <label>
                      <span>Z</span>
                      <input
                        type="range"
                        className="anvil-slider"
                        min={-1.2}
                        max={1.2}
                        step={0.05}
                        value={forge.offsetZ}
                        onChange={(e) => setForge((p) => ({ ...p, offsetZ: Number(e.target.value) }))}
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: VISUAL CATALOG MODEL PICKER */}
            {tab === "models" && (
              <div className="anvil-panel-stack">
                <div className="anvil-picker-tools">
                  <input
                    className="input"
                    type="search"
                    name="anvil-model-search"
                    autoComplete="off"
                    aria-label={tCat.searchPlaceholder}
                    placeholder={tCat.searchPlaceholder}
                    value={modelQuery}
                    onChange={(e) => setModelQuery(e.target.value)}
                  />
                  <div className="anvil-pill-row">
                    {(["all", "heroes", "mages", "monsters", "dice_towers"] as const).map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={`pill-btn ${modelCat === c ? "active" : ""}`}
                        onClick={() => setModelCat(c)}
                      >
                        {tCat.cats[c]}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredModels.length === 0 ? (
                  <div className="catalog-empty-state" style={{ padding: "28px 12px" }}>
                    <p style={{ color: "var(--muted)", fontSize: 13.5 }}>
                      {lang === "uk" ? "Моделей не знайдено." : "No models found."}
                    </p>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        setModelCat("all");
                        setModelQuery("");
                      }}
                    >
                      {lang === "uk" ? "Скинути фільтри" : "Reset filters"}
                    </button>
                  </div>
                ) : (
                  <div className="anvil-model-grid">
                    {filteredModels.map((m) => {
                      const isSelected = activeMini?.slug === m.slug && !forge.customStlBuffer;
                      const snapUrl = snapshots[`${m.slug}|${theme}`];
                      return (
                        <button
                          key={m.slug}
                          type="button"
                          className={`anvil-model-card ${isSelected ? "active" : ""}`}
                          onClick={() => {
                            setForge((prev) => ({
                              ...prev,
                              miniatureSlug: m.slug,
                              miniatureTitleUk: m.name_uk,
                              miniatureTitleEn: m.name_en,
                              stlUrl: m.stl_url,
                              frontYawDeg: m.front_yaw_deg ?? 0,
                              yawOffsetDeg: 0,
                              offsetX: 0,
                              offsetZ: 0,
                              scaleMm: m.scale_mm,
                              customStlBuffer: undefined,
                              customStlName: undefined,
                            }));
                          }}
                        >
                          <div className="anvil-model-thumb">
                            {snapUrl ? (
                              <img src={snapUrl} alt={lang === "uk" ? m.name_uk : m.name_en} loading="lazy" />
                            ) : (
                              <div className="anvil-model-thumb-placeholder" aria-hidden="true" />
                            )}
                            <span className="anvil-scale-pill">{m.scale_mm}mm</span>
                          </div>
                          <div className="anvil-model-card-name serif">
                            {lang === "uk" ? m.name_uk : m.name_en}
                          </div>
                          <div className="anvil-model-card-price">{m.price_uah} ₴</div>
                        </button>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  className="btn-secondary"
                  style={{ width: "100%" }}
                  onClick={() => stlInputRef.current?.click()}
                >
                  + {t.dropHint}
                </button>
              </div>
            )}

            {/* TAB 3: VTT CHARACTER SHEET IMPORT */}
            {tab === "sheet" && (
              <div className="anvil-panel-stack">
                <div className="anvil-micro-label">{t.sheetIntro}</div>

                <input
                  ref={jsonInputRef}
                  type="file"
                  accept=".json,application/json"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) f.text().then((txt) => applyParsedSheet(txt));
                  }}
                />

                <div
                  className={`upload-zone ${sheetDragOver ? "dragover" : ""}`}
                  onClick={() => jsonInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setSheetDragOver(true);
                  }}
                  onDragLeave={() => setSheetDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setSheetDragOver(false);
                    const f = e.dataTransfer.files?.[0];
                    if (f) f.text().then((txt) => applyParsedSheet(txt));
                  }}
                >
                  <strong>{t.sheetDropTitle}</strong>
                  <span>{t.sheetDropSub}</span>
                </div>

                {sheetError && <div style={{ color: "var(--accent)", fontSize: 13 }}>{sheetError}</div>}

                <div className="anvil-group">
                  <div className="anvil-group-head">
                    <span>{t.sheetDemoHead}</span>
                  </div>
                  <div className="anvil-pill-row">
                    {DEMO_SHEETS.map((demo) => (
                      <button
                        key={demo.id}
                        type="button"
                        className={`pill-btn ${activeDemoId === demo.id ? "active" : ""}`}
                        onClick={() => applyParsedSheet(JSON.stringify(demo.json), demo.id)}
                      >
                        {lang === "uk" ? demo.labelUk : demo.labelEn}
                      </button>
                    ))}
                  </div>
                </div>

                {parsedSheet && (
                  <div className="anvil-sheet-card">
                    <div className="anvil-sheet-head">
                      <strong className="serif">{parsedSheet.name}</strong>
                      <span>Lvl {parsedSheet.level}</span>
                    </div>
                    <div className="anvil-micro-label">
                      {parsedSheet.race} · {parsedSheet.characterClass}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: AI / REFERENCE ART */}
            {tab === "ai3d" && (
              <div className="anvil-panel-stack">
                <div className="seg-control" data-active-index={aiMode === "text" ? 0 : 1} style={{ width: "100%" }}>
                  <span className="seg-thumb" aria-hidden="true" />
                  <button
                    type="button"
                    className={`seg-btn ${aiMode === "text" ? "active" : ""}`}
                    onClick={() => setAiMode("text")}
                  >
                    {t.aiModeText}
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${aiMode === "image" ? "active" : ""}`}
                    onClick={() => setAiMode("image")}
                  >
                    {t.aiModeArt}
                  </button>
                </div>

                {aiMode === "text" ? (
                  <>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label>{t.aiPromptLabel}</label>
                      <textarea
                        className="textarea"
                        rows={3}
                        placeholder={t.aiPromptPlaceholder}
                        value={aiPrompt}
                        onChange={(e) => setAiPrompt(e.target.value)}
                      />
                    </div>
                    <div className="anvil-pill-row">
                      {(lang === "uk" ? QUICK_PROMPTS_UK : QUICK_PROMPTS_EN).map((qp) => (
                        <button
                          key={qp}
                          type="button"
                          className="pill-btn"
                          onClick={() => setAiPrompt(qp)}
                        >
                          {qp}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <input
                      ref={artInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      style={{ display: "none" }}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleArtFile(f);
                      }}
                    />
                    <div
                      className={`upload-zone ${artDragOver ? "dragover" : ""}`}
                      onClick={() => artInputRef.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setArtDragOver(true);
                      }}
                      onDragLeave={() => setArtDragOver(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setArtDragOver(false);
                        const f = e.dataTransfer.files?.[0];
                        if (f) handleArtFile(f);
                      }}
                    >
                      {aiArtPreviewUrl ? (
                        <img src={aiArtPreviewUrl} alt="Reference" style={{ maxHeight: 130, borderRadius: 6 }} />
                      ) : (
                        <strong>{t.aiArtDrop}</strong>
                      )}
                    </div>
                  </>
                )}

                <details className="anvil-api-details">
                  <summary>{t.aiKeySummary}</summary>
                  <input
                    className="input"
                    type="password"
                    placeholder="msy_..."
                    value={aiKey}
                    onChange={(e) => setAiKey(e.target.value)}
                  />
                </details>

                <button
                  type="button"
                  className="btn-primary"
                  style={{ width: "100%" }}
                  disabled={aiLoading || (!aiPrompt.trim() && !aiArtName)}
                  onClick={handleAiGenerate}
                >
                  {aiLoading ? "..." : t.aiBtn}
                </button>

                {aiStatus && <div className="anvil-micro-label">{aiStatus}</div>}
              </div>
            )}
          </div>

          {/* Sticky Inspector Footer: Price in UAH + Forged Actions */}
          <div className="anvil-inspector-footer">
            <div className="anvil-price-row">
              <div>
                <div className="anvil-price-main serif">{prices.uah} ₴</div>
                <div className="anvil-micro-label">
                  {effectiveHeightMm}mm · {t.resinOptions[forge.resinType]}
                </div>
              </div>
              {addedFeedback && (
                <button type="button" className="btn-quiet" style={{ color: "var(--brass)", fontSize: 13 }} onClick={() => setPage("order")}>
                  {t.goCartLink}
                </button>
              )}
            </div>

            <div className="anvil-footer-actions">
              <button type="button" className="btn-primary" style={{ flex: 1 }} onClick={handleAddToCart}>
                {addedFeedback ? `✓ ${t.addedNotice}` : t.addToCartBtn}
              </button>
              <button type="button" className="btn-secondary" onClick={handleOrderNow}>
                {t.orderNowBtn}
              </button>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
};
