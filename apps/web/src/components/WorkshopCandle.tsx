import React from "react";
import type { Lang, Theme } from "@forgemini/shared";
import { TEXT } from "../i18n/translations";

interface WorkshopCandleProps {
  theme: Theme;
  flickerEnabled: boolean;
  onToggleFlicker: () => void;
  lang: Lang;
  candleRef: React.RefObject<HTMLButtonElement>;
}

export const WorkshopCandle: React.FC<WorkshopCandleProps> = ({
  theme,
  flickerEnabled,
  onToggleFlicker,
  lang,
  candleRef,
}) => {
  const t = TEXT[lang].nav;
  const label = flickerEnabled ? t.candlePause : t.candlePlay;

  return (
    <button
      ref={candleRef}
      type="button"
      className={`workshop-candle-btn ${theme === "night" ? "is-night" : ""} ${flickerEnabled ? "is-flickering" : "is-paused"}`}
      aria-label={label}
      title={label}
      onClick={onToggleFlicker}
    >
      <span className="candle-halo" aria-hidden="true" />
      <svg
        aria-hidden="true"
        className="candle-svg"
        width="44"
        height="58"
        viewBox="0 0 44 58"
        fill="none"
      >
        {/* Outer warm flame aura */}
        <path
          className="candle-flame-outer"
          d="M22 4C22 4 28.5 11.4 28.5 16.5C28.5 20.1 25.6 22.8 22 22.8C18.4 22.8 15.5 20.1 15.5 16.5C15.5 11.4 22 4 22 4Z"
          fill="#F5C478"
        />
        {/* Inner ivory flame core */}
        <path
          className="candle-flame-inner"
          d="M22 8.8C22 8.8 25.2 13.4 25.2 16.6C25.2 18.8 23.8 20.4 22 20.4C20.2 20.4 18.8 18.8 18.8 16.6C18.8 13.4 22 8.8 22 8.8Z"
          fill="#FFF7DE"
        />
        {/* Wick */}
        <path d="M22 20.5V24.5" stroke="#3B312B" strokeWidth="1.6" strokeLinecap="round" />
        {/* Wax pillar */}
        <path
          d="M14.5 25.5C14.5 24.4 17.8 23.8 22 23.8C26.2 23.8 29.5 24.4 29.5 25.5V47.5H14.5V25.5Z"
          fill="currentColor"
          className="candle-wax-body"
        />
        {/* Wax drip */}
        <path
          d="M17 26.2V33.4C17 34.3 18.4 34.3 18.4 33.4V27.6C19.6 28.1 20.2 29.8 20.2 31C20.2 31.8 21.5 31.8 21.5 31V26.8"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          className="candle-wax-drip"
        />
        {/* Brass saucer dish */}
        <ellipse cx="22" cy="49.2" rx="15" ry="3.4" fill="#A98653" />
        <ellipse cx="22" cy="48.5" rx="13" ry="2.2" fill="#C9A875" />
      </svg>
    </button>
  );
};
