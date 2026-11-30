import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { MiniatureCategory, PrintScale } from "@forgemini/shared";
import { useApp } from "../context/AppContext";
import { TEXT } from "../i18n/translations";
import { StlViewer, type ProceduralLightConfig } from "../components/StlViewer";
import { WorkshopCandle } from "../components/WorkshopCandle";

interface SlidingTabsProps<T extends string | number> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}

function SlidingFilterTabs<T extends string | number>({
  options,
  value,
  onChange,
  className = "",
}: SlidingTabsProps<T>) {
  const trackRef = useRef<HTMLDivElement>(null);
  const indRef = useRef<HTMLSpanElement>(null);

  const syncIndicator = useCallback(() => {
    const track = trackRef.current;
    const ind = indRef.current;
    if (!track || !ind) return;
    const activeBtn = track.querySelector<HTMLElement>(".tab-link.active");
    if (!activeBtn) {
      ind.style.opacity = "0";
      return;
    }
    ind.style.transform = `translate3d(${activeBtn.offsetLeft}px, ${activeBtn.offsetTop + activeBtn.offsetHeight - 2}px, 0)`;
    ind.style.width = `${activeBtn.offsetWidth}px`;
    ind.style.opacity = "1";
  }, []);

  useLayoutEffect(() => {
    syncIndicator();
  }, [syncIndicator, value, options]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let raf = 0;
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(syncIndicator);
    };
    let obs: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      obs = new ResizeObserver(schedule);
      obs.observe(track);
    }
    window.addEventListener("resize", schedule);
    return () => {
      obs?.disconnect();
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(raf);
    };
  }, [syncIndicator]);

  return (
    <div ref={trackRef} className={`filter-tabs ${className}`}>
      <span ref={indRef} className="filter-tab-indicator" aria-hidden="true" />
      {options.map((opt) => (
        <button
          key={String(opt.value)}
          type="button"
          className={`tab-link ${value === opt.value ? "active" : ""}`}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

interface CatalogQtyStepperProps {
  quantity: number;
  label: string;
  onStep: (delta: number) => void;
  onCommit: (qty: number) => void;
}

const CatalogQtyStepper: React.FC<CatalogQtyStepperProps> = ({ quantity, label, onStep, onCommit }) => {
  const [draft, setDraft] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const isEditing = draft !== null;
  const displayValue = isEditing ? draft : String(quantity);

  const commitDraft = () => {
    if (draft === null) return;
    const trimmed = draft.trim();
    setDraft(null);
    if (trimmed === "" || trimmed === "0") {
      onCommit(0);
      return;
    }
    const parsed = parseInt(trimmed, 10);
    if (Number.isNaN(parsed) || parsed <= 0) {
      onCommit(0);
    } else {
      onCommit(Math.min(99, parsed));
    }
  };

  return (
    <div className="catalog-qty-stepper" aria-label={label}>
      <button
        type="button"
        className="catalog-qty-btn"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          setDraft(null);
          onStep(-1);
        }}
        aria-label="Decrease quantity"
      >
        −
      </button>
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        className="catalog-qty-input"
        value={displayValue}
        aria-label="Quantity"
        onFocus={(e) => {
          setDraft(String(quantity));
          e.currentTarget.select();
        }}
        onChange={(e) => {
          const digits = e.target.value.replace(/[^0-9]/g, "").slice(0, 2);
          setDraft(digits);
        }}
        onBlur={commitDraft}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            inputRef.current?.blur();
          } else if (e.key === "Escape") {
            e.preventDefault();
            setDraft(null);
            inputRef.current?.blur();
          }
        }}
      />
      {isEditing ? (
        <button
          type="button"
          className="catalog-qty-btn catalog-qty-confirm"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            commitDraft();
            inputRef.current?.blur();
          }}
          aria-label="Confirm quantity"
          title="OK"
        >
          ✓
        </button>
      ) : (
        <button
          type="button"
          className="catalog-qty-btn"
          onClick={() => onStep(1)}
          aria-label="Increase quantity"
        >
          +
        </button>
      )}
    </div>
  );
};

export const CatalogPage: React.FC = () => {
  const {
    lang,
    theme,
    miniatures,
    miniaturesLoading,
    miniaturesError,
    refreshMiniatures,
    cart,
    selectMiniatureFor,
    addMiniatureToCart,
    updateCartQty,
    setCartQty,
  } = useApp();
  const t = TEXT[lang].catalog;

  const [category, setCategory] = useState<"all" | MiniatureCategory>("all");
  const [scale, setScale] = useState<"all" | PrintScale>("all");
  const [query, setQuery] = useState("");
  const [cardLights, setCardLights] = useState<Record<string, ProceduralLightConfig>>({});

  const candleRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Map<string, HTMLElement>>(new Map());

  const categoryOptions = useMemo(
    () =>
      (["all", "heroes", "mages", "monsters", "dice_towers"] as const).map((c) => ({
        value: c,
        label: t.cats[c],
      })),
    [t.cats]
  );

  const scaleOptions = useMemo(
    () =>
      (["all", 28, 32, 75] as const).map((sc) => ({
        value: sc,
        label: sc === "all" ? t.scaleAll : `${sc} mm`,
      })),
    [t.scaleAll]
  );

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
        flicker: theme === "night",
      };
    }
    setCardLights(next);
  }, [filtered, theme]);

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
          <WorkshopCandle candleRef={candleRef} theme={theme} />
        </div>

        <div className="filter-bar">
          <SlidingFilterTabs options={categoryOptions} value={category} onChange={setCategory} />

          <div className="filter-controls">
            <input
              className="input catalog-search"
              type="search"
              name="catalog-search"
              autoComplete="off"
              aria-label={t.searchPlaceholder}
              placeholder={t.searchPlaceholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <SlidingFilterTabs options={scaleOptions} value={scale} onChange={setScale} className="scale-tabs" />
          </div>
        </div>

        <p
          style={{
            margin: "0 0 18px",
            padding: "9px 14px",
            borderRadius: "var(--radius-md, 10px)",
            border: "1px solid var(--border)",
            background: "var(--surface)",
            color: "var(--muted)",
            fontSize: 13,
            lineHeight: 1.45,
          }}
        >
          {t.fdmNotice}
        </p>

        {miniaturesLoading && miniatures.length === 0 ? (
          <p style={{ padding: "48px 0", textAlign: "center", color: "var(--muted)" }}>{t.loading}</p>
        ) : miniaturesError && miniatures.length === 0 ? (
          <div className="catalog-empty-state">
            <p className="field-error" role="alert">
              {lang === "uk" ? "Не вдалося завантажити каталог моделей." : "Failed to load miniature catalog."}
            </p>
            <button type="button" className="btn-secondary" onClick={refreshMiniatures}>
              {lang === "uk" ? "Спробувати ще раз" : "Retry"}
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="catalog-empty-state">
            <p style={{ color: "var(--muted)", fontSize: 14.5 }}>
              {lang === "uk" ? "За цими фільтрами моделей не знайдено." : "No miniatures match these filters."}
            </p>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setCategory("all");
                setScale("all");
                setQuery("");
              }}
            >
              {lang === "uk" ? "Скинути фільтри" : "Reset filters"}
            </button>
          </div>
        ) : (
          <div ref={gridRef} className="gallery-grid">
            {filtered.map((m) => {
              const cartEntry = cart.find(
                (item) =>
                  item.miniatureSlug === m.slug &&
                  item.scaleMm === m.scale_mm &&
                  item.resinType === "grey_8k" &&
                  item.magicSchool === "none" &&
                  !item.characterSummary
              );

              return (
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
                    {m.category === "dice_towers" ? "FDM" : `${m.scale_mm} mm`} · {m.price_uah} ₴
                  </div>
                  <div className="mini-card-actions">
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ padding: "7px 14px", fontSize: 13 }}
                      onClick={() => selectMiniatureFor(m, "anvil")}
                    >
                      {t.customize}
                    </button>

                    {cartEntry ? (
                      <CatalogQtyStepper
                        quantity={cartEntry.quantity}
                        label={t.addToCart}
                        onStep={(delta) => updateCartQty(cartEntry.id, delta)}
                        onCommit={(qty) => setCartQty(cartEntry.id, qty)}
                      />
                    ) : (
                      <button
                        type="button"
                        className="catalog-cart-btn"
                        aria-label={t.addToCart}
                        title={t.addToCart}
                        onClick={() => addMiniatureToCart(m)}
                      >
                        <svg
                          aria-hidden="true"
                          width="17"
                          height="17"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <circle cx="9" cy="20" r="1.5" />
                          <circle cx="18" cy="20" r="1.5" />
                          <path d="M2.5 4h2.6l2.2 10.6a1.5 1.5 0 0 0 1.5 1.2h9.2a1.5 1.5 0 0 0 1.4-1.1L21 8.5H6.3" />
                          <path d="M13.5 4v4M11.5 6h4" />
                        </svg>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
};
