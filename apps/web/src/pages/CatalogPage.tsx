import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { MiniatureCategory, PrintScale } from "@forgemini/shared";
import { useApp } from "../context/AppContext";
import { TEXT } from "../i18n/translations";
import { StlViewer, type ProceduralLightConfig } from "../components/StlViewer";
import { WorkshopCandle } from "../components/WorkshopCandle";

export const CatalogPage: React.FC = () => {
  const { lang, theme, miniatures, selectMiniatureFor, addMiniatureToCart } = useApp();
  const t = TEXT[lang].catalog;

  const [category, setCategory] = useState<"all" | MiniatureCategory>("all");
  const [scale, setScale] = useState<"all" | PrintScale>("all");
  const [query, setQuery] = useState("");
  const [justAddedSlug, setJustAddedSlug] = useState<string | null>(null);
  const [candleFlicker, setCandleFlicker] = useState(true);
  const [cardLights, setCardLights] = useState<Record<string, ProceduralLightConfig>>({});

  const candleRef = useRef<HTMLButtonElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Map<string, HTMLElement>>(new Map());

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return miniatures.filter((m) => {
      if (category !== "all" && m.category !== category) return false;
      if (scale !== "all" && m.scale_mm !== scale) return false;
      if (q) {
        const hay = `${m.name_uk} ${m.name_en} ${m.desc_uk} ${m.desc_en}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [miniatures, category, scale, query]);

  const recomputeGridLighting = useCallback(() => {
    const candleEl = candleRef.current;
    if (!candleEl || filtered.length === 0) return;

    const candleRect = candleEl.getBoundingClientRect();
    const cx = candleRect.left + candleRect.width * 0.5;
    const cy = candleRect.top + candleRect.height * 0.25;

    const next: Record<string, ProceduralLightConfig> = {};
    for (const m of filtered) {
      const cardEl = cardRefs.current.get(m.slug);
      if (!cardEl) continue;
      const rect = cardEl.getBoundingClientRect();
      const cardX = rect.left + rect.width * 0.5;
      const cardY = rect.top + rect.height * 0.42;
      const dx = cx - cardX;
      const dy = cardY - cy;
      const dist = Math.hypot(dx, dy);

      next[m.slug] = {
        x: Number(Math.max(-4.4, Math.min(4.4, dx / 165)).toFixed(2)),
        y: Number(Math.max(1.9, Math.min(5.4, 2.0 + dy / 215)).toFixed(2)),
        z: Number(Math.max(2.2, Math.min(3.8, 3.7 - dist / 850)).toFixed(2)),
        intensityScale: Number(Math.max(0.74, Math.min(1.24, 1.24 - dist / 2100)).toFixed(2)),
        flicker: candleFlicker,
      };
    }
    setCardLights(next);
  }, [filtered, candleFlicker]);

  useLayoutEffect(() => {
    recomputeGridLighting();
  }, [recomputeGridLighting, theme]);

  useEffect(() => {
    let raf = 0;
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => recomputeGridLighting());
    };
    const gridEl = gridRef.current;
    let obs: ResizeObserver | null = null;
    if (gridEl && typeof ResizeObserver !== "undefined") {
      obs = new ResizeObserver(schedule);
      obs.observe(gridEl);
    }
    window.addEventListener("resize", schedule);
    return () => {
      obs?.disconnect();
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(raf);
    };
  }, [recomputeGridLighting]);

  return (
    <main className="catalog-section">
      <div className="catalog-ambient-glow" aria-hidden="true" />
      <div className="container" style={{ position: "relative", zIndex: 1 }}>
        <div className="catalog-head-row">
          <h1 className="serif">{t.title}</h1>
          <WorkshopCandle
            candleRef={candleRef}
            theme={theme}
            flickerEnabled={candleFlicker}
            onToggleFlicker={() => setCandleFlicker((f) => !f)}
            lang={lang}
          />
        </div>

        <div className="filter-bar">
          <div className="filter-tabs">
            {(["all", "heroes", "mages", "monsters"] as const).map((c) => (
              <button
                key={c}
                type="button"
                className={`tab-link ${category === c ? "active" : ""}`}
                onClick={() => setCategory(c)}
              >
                {t.cats[c]}
              </button>
            ))}
          </div>

          <div className="filter-controls">
            <input
              className="input catalog-search"
              placeholder={t.searchPlaceholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="filter-tabs scale-tabs">
              {(["all", 28, 32, 75] as const).map((sc) => (
                <button
                  key={String(sc)}
                  type="button"
                  className={`tab-link ${scale === sc ? "active" : ""}`}
                  onClick={() => setScale(sc)}
                >
                  {sc === "all" ? t.scaleAll : `${sc} mm`}
                </button>
              ))}
            </div>
          </div>
        </div>

        {miniatures.length === 0 ? (
          <p style={{ padding: "48px 0", textAlign: "center", color: "var(--muted)" }}>{t.loading}</p>
        ) : (
          <div ref={gridRef} className="gallery-grid">
            {filtered.map((m) => (
              <article
                className="mini-card"
                key={m.slug}
                ref={(el) => {
                  if (el) cardRefs.current.set(m.slug, el);
                  else cardRefs.current.delete(m.slug);
                }}
              >
                <div className="mini-viewer-box">
                  <StlViewer
                    stlUrl={m.stl_url}
                    frontYawDeg={m.front_yaw_deg ?? 0}
                    theme={theme}
                    allowPageScroll={true}
                    lightConfig={cardLights[m.slug]}
                  />
                </div>
                <h2 className="mini-card-title serif">{lang === "uk" ? m.name_uk : m.name_en}</h2>
                <div className="mini-card-meta">
                  {m.scale_mm} mm · {lang === "uk" ? `${m.price_uah} ₴` : `$${m.price_usd}`}
                </div>
                <div className="mini-card-actions">
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ padding: "7px 16px", fontSize: 13 }}
                    onClick={() => selectMiniatureFor(m, "anvil")}
                  >
                    {t.customize}
                  </button>
                  <button
                    type="button"
                    className="btn-quiet"
                    style={{ fontSize: 13, color: justAddedSlug === m.slug ? "var(--brass)" : undefined }}
                    onClick={() => {
                      addMiniatureToCart(m);
                      setJustAddedSlug(m.slug);
                      window.setTimeout(() => {
                        setJustAddedSlug((curr) => (curr === m.slug ? null : curr));
                      }, 1600);
                    }}
                  >
                    {justAddedSlug === m.slug ? t.added : t.addToCart}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
};
