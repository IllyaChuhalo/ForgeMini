import React from "react";
import { useApp, type ThemeTransitionOrigin } from "../context/AppContext";
import { TEXT } from "../i18n/translations";

function getClickOrigin(e: React.MouseEvent<HTMLElement>): ThemeTransitionOrigin {
  const rect = e.currentTarget.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

export const LanguageSegControl: React.FC = () => {
  const { lang, setLang } = useApp();
  const t = TEXT[lang];

  return (
    <div
      className="seg-control"
      data-active-index={lang === "uk" ? 0 : 1}
      role="group"
      aria-label={t.nav.language}
    >
      <span className="seg-thumb" aria-hidden="true" />
      <button
        type="button"
        className={`seg-btn ${lang === "uk" ? "active" : ""}`}
        aria-pressed={lang === "uk"}
        onClick={() => setLang("uk")}
      >
        UA
      </button>
      <button
        type="button"
        className={`seg-btn ${lang === "en" ? "active" : ""}`}
        aria-pressed={lang === "en"}
        onClick={() => setLang("en")}
      >
        EN
      </button>
    </div>
  );
};

export const ThemeSegControl: React.FC = () => {
  const { lang, theme, toggleTheme } = useApp();
  const t = TEXT[lang];

  return (
    <div
      className="seg-control"
      data-active-index={theme === "day" ? 0 : 1}
      role="group"
      aria-label={t.nav.theme}
    >
      <span className="seg-thumb" aria-hidden="true" />
      <button
        type="button"
        className={`seg-btn ${theme === "day" ? "active" : ""}`}
        aria-pressed={theme === "day"}
        onClick={(e) => toggleTheme("day", getClickOrigin(e))}
        aria-label="Daylight Workshop"
        title="Daylight Workshop"
      >
        <svg
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        >
          <circle cx="12" cy="12" r="4.2" />
          <path d="M12 2v2.4M12 19.6V22M4.93 4.93l1.7 1.7M17.37 17.37l1.7 1.7M2 12h2.4M19.6 12H22M4.93 19.07l1.7-1.7M17.37 6.63l1.7-1.7" />
        </svg>
      </button>
      <button
        type="button"
        className={`seg-btn ${theme === "night" ? "active" : ""}`}
        aria-pressed={theme === "night"}
        onClick={(e) => toggleTheme("night", getClickOrigin(e))}
        aria-label="Night Forge"
        title="Night Forge"
      >
        <svg
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      </button>
    </div>
  );
};
