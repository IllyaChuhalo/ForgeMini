import React from "react";
import { useApp } from "../context/AppContext";
import { TEXT } from "../i18n/translations";
import { StlViewer } from "../components/StlViewer";

export const HomePage: React.FC = () => {
  const { lang, theme, miniatures, setPage } = useApp();
  const t = TEXT[lang].home;

  const heroMini = miniatures[0];

  return (
    <main>
      <section className="hero-section">
        <div className="container hero-inner">
          <div className="hero-copy">
            <h1 className="hero-title serif">
              {t.titleLine1}
              <br />
              {t.titleLine2}
            </h1>
            <p className="hero-sub">{t.sub}</p>
            <div className="hero-actions">
              <button className="btn-primary" onClick={() => setPage("catalog")}>
                {t.ctaCatalog}
              </button>
              <button className="btn-quiet" onClick={() => setPage("anvil")}>
                {t.ctaAnvil}
              </button>
            </div>
          </div>

          <div className="hero-stage">
            <img
              className="hero-backdrop"
              src={theme === "night" ? "/assets/hero_workshop_night.jpg" : "/assets/hero_workshop_day.jpg"}
              alt="ForgeMini Workshop"
            />
            <span className="hero-stl-hint">{t.stlBadge}</span>
            <div className="hero-stl-overlay">
              <StlViewer
                stlUrl={heroMini?.stl_url || "/models/01_mz_paladin.stl"}
                frontYawDeg={heroMini?.front_yaw_deg ?? 0}
                theme={theme}
                autoSpin={true}
                allowPageScroll={true}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="container steps-strip">
        {t.steps.map(([num, title, desc]) => (
          <div className="craft-step" key={num}>
            <span className="step-num">{num}</span>
            <h2 className="step-title serif">{title}</h2>
            <p className="step-desc">{desc}</p>
          </div>
        ))}
      </section>
    </main>
  );
};
