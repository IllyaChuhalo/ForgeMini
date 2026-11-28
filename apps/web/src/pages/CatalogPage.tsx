import React, { useMemo, useState } from "react";
import type { MiniatureCategory, PrintScale } from "@forgemini/shared";
import { useApp } from "../context/AppContext";
import { TEXT } from "../i18n/translations";
import { StlViewer } from "../components/StlViewer";

export const CatalogPage: React.FC = () => {
  const { lang, theme, miniatures, selectMiniatureFor, addMiniatureToCart } = useApp();
  const t = TEXT[lang].catalog;

  const [category, setCategory] = useState<"all" | MiniatureCategory>("all");
  const [scale, setScale] = useState<"all" | PrintScale>("all");
  const [query, setQuery] = useState("");
  const [justAddedSlug, setJustAddedSlug] = useState<string | null>(null);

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

  return (
    <main className="container">
      <div className="catalog-head">
        <h1 className="serif">{t.title}</h1>
      </div>

      <div className="filter-bar">
        <div className="filter-tabs">
          {(["all", "heroes", "mages", "monsters"] as const).map((c) => (
            <button
              key={c}
              className={`tab-link ${category === c ? "active" : ""}`}
              onClick={() => setCategory(c)}
            >
              {t.cats[c]}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
          <input
            className="input"
            style={{ width: 200, padding: "6px 12px", fontSize: 13 }}
            placeholder={t.searchPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="filter-tabs" style={{ gap: 14 }}>
            {(["all", 28, 32, 75] as const).map((sc) => (
              <button
                key={String(sc)}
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
        <div className="gallery-grid">
          {filtered.map((m) => (
            <article className="mini-card" key={m.slug}>
              <div className="mini-viewer-box">
                <StlViewer stlUrl={m.stl_url} frontYawDeg={m.front_yaw_deg ?? 180} theme={theme} />
              </div>
              <h2 className="mini-card-title serif">{lang === "uk" ? m.name_uk : m.name_en}</h2>
              <div className="mini-card-meta">
                {m.scale_mm} mm · {lang === "uk" ? `${m.price_uah} ₴` : `$${m.price_usd}`}
              </div>
              <div className="mini-card-actions">
                <button
                  className="btn-primary"
                  style={{ padding: "7px 16px", fontSize: 13 }}
                  onClick={() => selectMiniatureFor(m, "anvil")}
                >
                  {t.customize}
                </button>
                <button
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
    </main>
  );
};
