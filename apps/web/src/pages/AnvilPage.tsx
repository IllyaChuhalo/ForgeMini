import React, { useEffect, useRef, useState } from "react";
import type { Generate3DResponse, MagicSchool, ParsedCharacterSheet } from "@forgemini/shared";
import { computeForgePrice, useApp } from "../context/AppContext";
import { MAGIC_SCHOOLS, TEXT } from "../i18n/translations";
import { StlViewer, type StlMetrics } from "../components/StlViewer";
import { DEMO_SHEETS, parseCharacterSheetJson } from "../utils/sheetParser";

type AnvilTab = "builder" | "sheet" | "ai3d";
type AiMode = "text" | "image";

const QUICK_PROMPTS_UK = [
  "Лицар-паладин із мечем і щитом",
  "Тіньовий асасин з парними кинджалами",
  "Кістяний ліч-некромант із посохом",
];
const QUICK_PROMPTS_EN = [
  "Armored oathsworn paladin with shield",
  "Hooded shadow assassin with twin daggers",
  "Skeletal necromancer lich with skull staff",
];

export const AnvilPage: React.FC = () => {
  const { lang, theme, miniatures, forge, setForge, setPage, addToCart } = useApp();
  const t = TEXT[lang].anvil;

  const [tab, setTab] = useState<AnvilTab>("builder");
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

  const prices = computeForgePrice(forge.scaleMm, forge.resinType, forge.magicSchool);
  const title = forge.customStlName || (lang === "uk" ? forge.miniatureTitleUk : forge.miniatureTitleEn);
  const activeSchoolMeta = MAGIC_SCHOOLS.find((s) => s.id === forge.magicSchool);

  const handleStlFile = async (file: File) => {
    const buf = await file.arrayBuffer();
    setForge((prev) => ({
      ...prev,
      miniatureSlug: "custom-stl",
      miniatureTitleUk: file.name,
      miniatureTitleEn: file.name,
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
        customStlBuffer: undefined,
        customStlName: undefined,
        magicSchool: sheet.suggestedSchool,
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
          mode: aiMode === "image" && aiArtName ? "image" : "text",
          prompt: aiPrompt.trim() || aiArtName,
          imageName: aiArtName || undefined,
          apiKey: aiKey.trim() || undefined,
        }),
      });
      const data = (await res.json()) as Generate3DResponse;
      const match = miniatures.find((m) => m.slug === data.matchedSlug);
      setForge((prev) => ({
        ...prev,
        miniatureSlug: data.matchedSlug,
        miniatureTitleUk: match?.name_uk ?? data.matchedSlug,
        miniatureTitleEn: match?.name_en ?? data.matchedSlug,
        stlUrl: data.stlUrl,
        customStlBuffer: undefined,
        customStlName: undefined,
        magicSchool: data.suggestedSchool,
      }));
      setAiStatus(lang === "uk" ? data.messageUk : data.messageEn);
    } catch (err) {
      setAiStatus(String(err));
    } finally {
      setAiLoading(false);
    }
  };

  const pushCurrentToCart = () => {
    addToCart({
      miniatureSlug: forge.miniatureSlug,
      miniatureTitle: title,
      titleUk: forge.customStlName || forge.miniatureTitleUk,
      titleEn: forge.customStlName || forge.miniatureTitleEn,
      stlUrl: forge.customStlBuffer ? undefined : forge.stlUrl,
      scaleMm: forge.scaleMm,
      resinType: forge.resinType,
      magicSchool: forge.magicSchool,
      quantity: 1,
      unitPriceUah: prices.uah,
      unitPriceUsd: prices.usd,
      characterSummary: forge.characterSummary,
      dimensionsText: metrics ? `${metrics.widthMm} × ${metrics.depthMm} × ${metrics.heightMm} mm · ${metrics.volumeCm3} cm³` : undefined,
    });
  };

  const schoolLabel = (scId: MagicSchool): string => {
    if (scId === "none") return t.noMagic;
    const found = MAGIC_SCHOOLS.find((s) => s.id === scId);
    return found ? (lang === "uk" ? found.uk : found.en) : scId;
  };

  return (
    <main className="container anvil-layout">
      <section className="anvil-stage">
        <div style={{ alignSelf: "flex-start", fontSize: 12, color: "var(--muted)", marginBottom: 8 }}>
          {t.axisHint}
        </div>

        <div className="anvil-stage-viewer">
          <StlViewer
            stlUrl={forge.stlUrl}
            customBuffer={forge.customStlBuffer}
            theme={theme}
            magicSchool={forge.magicSchool}
            targetScaleMm={forge.scaleMm}
            onMetrics={setMetrics}
          />
        </div>

        {metrics && (
          <div style={{ fontSize: 12.5, color: "var(--muted)", marginBottom: 8, textAlign: "center" }}>
            {t.dimensions}: <strong style={{ color: "var(--text)" }}>{metrics.widthMm} × {metrics.depthMm} × {metrics.heightMm} mm</strong>
            {" · "}
            {t.volume}: <strong style={{ color: "var(--text)" }}>{metrics.volumeCm3} cm³</strong> ({metrics.triangles} tris)
          </div>
        )}

        <div className="anvil-controls">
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
          <button className="pill-btn" onClick={() => stlInputRef.current?.click()}>
            + {t.dropHint}
          </button>
        </div>
      </section>

      <aside className="anvil-panel">
        <div>
          <div className="step-num" style={{ marginBottom: 4 }}>{t.kicker}</div>
          <h1 className="serif" style={{ fontSize: 30, fontWeight: 500, marginBottom: 14 }}>{title}</h1>

          <div className="filter-tabs" style={{ borderBottom: "1px solid var(--hairline)", paddingBottom: 10 }}>
            {(["builder", "sheet", "ai3d"] as const).map((k) => (
              <button key={k} className={`tab-link ${tab === k ? "active" : ""}`} onClick={() => setTab(k)}>
                {t.tabs[k]}
              </button>
            ))}
          </div>

          {tab === "builder" && (
            <>
              <div className="panel-sec">
                <div className="sec-head">
                  <span>{t.modelSelect}</span>
                  <strong>{miniatures.length} STL</strong>
                </div>
                <select
                  className="select"
                  value={forge.miniatureSlug}
                  onChange={(e) => {
                    const m = miniatures.find((item) => item.slug === e.target.value);
                    if (m) {
                      setForge((prev) => ({
                        ...prev,
                        miniatureSlug: m.slug,
                        miniatureTitleUk: m.name_uk,
                        miniatureTitleEn: m.name_en,
                        stlUrl: m.stl_url,
                        customStlBuffer: undefined,
                        customStlName: undefined,
                        magicSchool: m.default_school,
                      }));
                    }
                  }}
                >
                  {miniatures.map((m) => (
                    <option key={m.slug} value={m.slug}>
                      {lang === "uk" ? m.name_uk : m.name_en} ({m.scale_mm}mm)
                    </option>
                  ))}
                </select>
              </div>

              <div className="panel-sec">
                <div className="sec-head">
                  <span>{t.schoolTitle}</span>
                  <button
                    className={`pill-btn ${forge.magicSchool === "none" ? "active" : ""}`}
                    style={{ padding: "3px 10px", fontSize: 11 }}
                    onClick={() => setForge((p) => ({ ...p, magicSchool: "none" }))}
                  >
                    {t.noMagic}
                  </button>
                </div>
                <div className="schools-grid-4x2">
                  {MAGIC_SCHOOLS.map((sc) => (
                    <button
                      key={sc.id}
                      className={`school-chip ${forge.magicSchool === sc.id ? "selected" : ""}`}
                      onClick={() => setForge((p) => ({ ...p, magicSchool: sc.id }))}
                    >
                      <img src={`/assets/school_${sc.iconIdx}_${theme}.png`} alt={sc.en} />
                      <span>{lang === "uk" ? sc.uk : sc.en}</span>
                    </button>
                  ))}
                </div>
                <div className="school-effect-note">
                  {activeSchoolMeta
                    ? lang === "uk"
                      ? activeSchoolMeta.effectUk
                      : activeSchoolMeta.effectEn
                    : t.noMagicDesc}
                </div>
              </div>

              <div className="panel-sec" style={{ borderBottom: "none" }}>
                <div className="sec-head">
                  <span>{t.scaleTitle}</span>
                  <strong>{forge.scaleMm} mm</strong>
                </div>
                <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
                  {([28, 32, 75] as const).map((sc) => (
                    <button
                      key={sc}
                      className={`pill-btn ${forge.scaleMm === sc ? "active" : ""}`}
                      onClick={() => setForge((p) => ({ ...p, scaleMm: sc }))}
                    >
                      {sc} mm
                    </button>
                  ))}
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {(["grey_8k", "abs_like", "stl_only"] as const).map((r) => (
                    <button
                      key={r}
                      className={`pill-btn ${forge.resinType === r ? "active" : ""}`}
                      onClick={() => setForge((p) => ({ ...p, resinType: r }))}
                    >
                      {t.resinOptions[r]}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === "sheet" && (
            <div className="panel-sec" style={{ borderBottom: "none" }}>
              <p style={{ fontSize: 13.5, color: "var(--muted)", lineHeight: 1.5, marginBottom: 10 }}>
                {t.sheetIntro}
              </p>

              <div className="vtt-badges">
                <span className="vtt-badge">D&amp;D Beyond JSON</span>
                <span className="vtt-badge">Long Story Short</span>
                <span className="vtt-badge">Foundry VTT</span>
              </div>

              <input
                ref={jsonInputRef}
                type="file"
                accept=".json"
                style={{ display: "none" }}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) applyParsedSheet(await f.text());
                }}
              />
              <div
                className={`upload-zone ${sheetDragOver ? "drag-over" : ""}`}
                style={{ marginBottom: 16 }}
                onClick={() => jsonInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setSheetDragOver(true);
                }}
                onDragLeave={() => setSheetDragOver(false)}
                onDrop={async (e) => {
                  e.preventDefault();
                  setSheetDragOver(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) applyParsedSheet(await f.text());
                }}
              >
                <div style={{ fontWeight: 600, fontSize: 13.5, color: "var(--text)", marginBottom: 3 }}>
                  {t.sheetDropTitle}
                </div>
                <div style={{ fontSize: 12, color: "var(--muted)" }}>{t.sheetDropSub}</div>
              </div>

              <div style={{ fontSize: 12, fontWeight: 600, color: "var(--muted)", marginBottom: 8 }}>
                {t.sheetDemoHead}
              </div>
              <div className="demo-sheet-list">
                {DEMO_SHEETS.map((d) => (
                  <button
                    key={d.id}
                    className={`demo-sheet-card ${activeDemoId === d.id ? "active" : ""}`}
                    onClick={() => applyParsedSheet(d.json, d.id)}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13.5 }}>
                        {lang === "uk" ? d.labelUk : d.labelEn}
                      </div>
                    </div>
                    <span style={{ fontSize: 12, color: "var(--brass)" }}>→</span>
                  </button>
                ))}
              </div>

              {sheetError && <p style={{ color: "var(--accent)", fontSize: 13, marginTop: 10 }}>{sheetError}</p>}

              {parsedSheet && (
                <div className="dossier-card">
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                    <strong>{parsedSheet.name}</strong>
                    <span className="vtt-badge">{parsedSheet.source}</span>
                  </div>
                  <div style={{ color: "var(--muted)", marginBottom: 6 }}>
                    {parsedSheet.race} · {parsedSheet.characterClass} · Lvl {parsedSheet.level}
                  </div>
                  <div style={{ fontSize: 12.5, marginBottom: parsedSheet.equipment.length > 0 ? 6 : 0 }}>
                    3D: <strong>{schoolLabel(parsedSheet.suggestedSchool)}</strong>
                  </div>
                  {parsedSheet.equipment.length > 0 && (
                    <div className="meta-pills" style={{ marginBottom: 0 }}>
                      {parsedSheet.equipment.map((eq) => (
                        <span key={eq} className="meta-pill">
                          {eq}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === "ai3d" && (
            <div className="panel-sec" style={{ borderBottom: "none" }}>
              <div style={{ marginBottom: 14 }}>
                <div className="seg-control" style={{ width: "100%", justifyContent: "stretch" }}>
                  <button
                    className={`seg-btn ${aiMode === "text" ? "active" : ""}`}
                    style={{ flex: 1 }}
                    onClick={() => setAiMode("text")}
                  >
                    {t.aiModeText}
                  </button>
                  <button
                    className={`seg-btn ${aiMode === "image" ? "active" : ""}`}
                    style={{ flex: 1 }}
                    onClick={() => setAiMode("image")}
                  >
                    {t.aiModeArt}
                  </button>
                </div>
              </div>

              {aiMode === "text" ? (
                <>
                  <div className="field">
                    <label>{t.aiPromptLabel}</label>
                    <textarea
                      className="textarea"
                      rows={3}
                      placeholder={t.aiPromptPlaceholder}
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value)}
                    />
                  </div>
                  <div className="meta-pills" style={{ marginBottom: 14 }}>
                    {(lang === "uk" ? QUICK_PROMPTS_UK : QUICK_PROMPTS_EN).map((qp) => (
                      <button
                        key={qp}
                        type="button"
                        className="pill-btn"
                        style={{ padding: "4px 10px", fontSize: 11.5 }}
                        onClick={() => setAiPrompt(qp)}
                      >
                        {qp}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div style={{ marginBottom: 14 }}>
                  <input
                    ref={artInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: "none" }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleArtFile(f);
                    }}
                  />
                  {aiArtPreviewUrl ? (
                    <div className="art-preview-box">
                      <img src={aiArtPreviewUrl} alt={aiArtName} />
                      <div style={{ flex: 1, fontSize: 13 }}>
                        <strong>{aiArtName}</strong>
                      </div>
                      <button
                        className="btn-quiet"
                        style={{ fontSize: 12, color: "var(--accent)" }}
                        onClick={() => {
                          if (aiArtPreviewUrl) URL.revokeObjectURL(aiArtPreviewUrl);
                          setAiArtPreviewUrl(null);
                          setAiArtName("");
                        }}
                      >
                        ×
                      </button>
                    </div>
                  ) : (
                    <div
                      className={`upload-zone ${artDragOver ? "drag-over" : ""}`}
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
                      <div style={{ fontSize: 13, fontWeight: 500 }}>{t.aiArtDrop}</div>
                    </div>
                  )}
                </div>
              )}

              <button className="btn-primary" style={{ width: "100%" }} disabled={aiLoading} onClick={handleAiGenerate}>
                {aiLoading ? "..." : t.aiBtn}
              </button>

              {aiStatus && (
                <div className="dossier-card" style={{ marginTop: 12 }}>
                  {aiStatus}
                </div>
              )}

              <details className="disclosure-box">
                <summary>{t.aiKeySummary}</summary>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>{t.aiKeyLabel}</label>
                  <input
                    type="password"
                    className="input"
                    placeholder="msy_... (optional)"
                    value={aiKey}
                    onChange={(e) => setAiKey(e.target.value)}
                  />
                </div>
              </details>
            </div>
          )}
        </div>

        <div style={{ paddingTop: 14, borderTop: "1px solid var(--hairline)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 14 }}>
            <span className="serif" style={{ fontSize: 28, fontWeight: 500 }}>
              {lang === "uk" ? `${prices.uah} ₴` : `$${prices.usd}`}
            </span>
            <span style={{ fontSize: 13, color: "var(--muted)" }}>{t.resinOptions[forge.resinType]}</span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <button
              className="btn-primary"
              onClick={() => {
                pushCurrentToCart();
                setAddedFeedback(true);
                window.setTimeout(() => setAddedFeedback(false), 3000);
              }}
            >
              {t.addToCartBtn}
            </button>

            <button
              className="btn-secondary"
              onClick={() => {
                pushCurrentToCart();
                setPage("order");
              }}
            >
              {t.orderNowBtn}
            </button>

            {forge.stlUrl && !forge.customStlBuffer && (
              <a
                href={forge.stlUrl}
                download
                className="btn-quiet"
                style={{ fontSize: 13, color: "var(--brass)", textDecoration: "none", marginLeft: "auto" }}
              >
                {t.exportStl}
              </a>
            )}
          </div>

          {addedFeedback && (
            <div style={{ marginTop: 10, display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 13, color: "var(--brass)" }}>
              <span>✓ {t.addedNotice}</span>
              <button className="btn-quiet" style={{ fontSize: 13, color: "var(--accent)" }} onClick={() => setPage("order")}>
                {t.goCartLink}
              </button>
            </div>
          )}
        </div>
      </aside>
    </main>
  );
};
