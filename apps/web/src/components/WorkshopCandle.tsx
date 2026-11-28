import React, { useEffect, useRef, useState } from "react";
import type { Theme } from "@forgemini/shared";

export type CandlePhase = "off" | "extinguishing" | "igniting" | "burning";

interface WorkshopCandleProps {
  theme: Theme;
  candleRef: React.RefObject<HTMLDivElement>;
}

const FLINT_SPARKS = [
  { sx: "-14px", sy: "-13px", delay: "0ms", size: 1.5 },
  { sx: "15px", sy: "-11px", delay: "25ms", size: 1.4 },
  { sx: "-9px", sy: "-21px", delay: "45ms", size: 1.3 },
  { sx: "10px", sy: "-20px", delay: "70ms", size: 1.6 },
  { sx: "-17px", sy: "-3px", delay: "90ms", size: 1.2 },
  { sx: "16px", sy: "-2px", delay: "110ms", size: 1.3 },
];

export const WorkshopCandle: React.FC<WorkshopCandleProps> = ({ theme, candleRef }) => {
  const prevThemeRef = useRef<Theme | null>(null);
  const [phase, setPhase] = useState<CandlePhase>(() => (theme === "night" ? "igniting" : "off"));

  useEffect(() => {
    const prev = prevThemeRef.current;
    prevThemeRef.current = theme;

    if (theme === "night") {
      setPhase("igniting");
      const timer = window.setTimeout(() => {
        setPhase("burning");
      }, 950);
      return () => window.clearTimeout(timer);
    }

    if (prev === "night") {
      setPhase("extinguishing");
      const timer = window.setTimeout(() => {
        setPhase("off");
      }, 2300);
      return () => window.clearTimeout(timer);
    }

    setPhase("off");
    return undefined;
  }, [theme]);

  return (
    <div ref={candleRef} className={`workshop-candle is-${phase}`} aria-hidden="true">
      <span className="candle-halo" />
      <svg className="candle-svg" width="56" height="68" viewBox="0 0 56 68" fill="none">
        {/* Smoke wisps rising smoothly when snuffed in Daylight mode */}
        <g transform="translate(28, 28)">
          <path
            className="candle-smoke-wisp wisp-1"
            d="M0 0 C-4 -6, 3 -12, -2 -19 C-5 -24, 1 -28, 0 -32"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            className="candle-smoke-wisp wisp-2"
            d="M1 -1 C5 -7, -2 -13, 3 -20 C6 -25, 0 -29, 2 -34"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
          <path
            className="candle-smoke-wisp wisp-3"
            d="M-1 -1 C-3 -8, 2 -14, -1 -21 C-3 -26, 2 -29, -1 -33"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </g>

        {/* Flint-and-steel strike flash & burst sparks on Night ignition */}
        <g transform="translate(28, 28)">
          <circle className="candle-flint-flash" cx="0" cy="0" r="6" fill="#FFF8DC" />
          {FLINT_SPARKS.map((sp, i) => (
            <circle
              key={i}
              className="candle-spark"
              cx="0"
              cy="0"
              r={sp.size}
              fill={i % 2 === 0 ? "#FFF4C2" : "#F3B65B"}
              style={
                {
                  "--sx": sp.sx,
                  "--sy": sp.sy,
                  "--spark-delay": sp.delay,
                } as React.CSSProperties
              }
            />
          ))}
        </g>

        {/* Flame anchored at wick base */}
        <g transform="translate(28, 30)">
          <g className="candle-flame-rig">
            <path
              className="candle-flame-outer"
              d="M0 -19C0 -19 6.5 -11.6 6.5 -6.5C6.5 -2.9 3.6 -0.2 0 -0.2C-3.6 -0.2 -6.5 -2.9 -6.5 -6.5C-6.5 -11.6 0 -19 0 -19Z"
              fill="#F5C478"
            />
            <path
              className="candle-flame-inner"
              d="M0 -14.2C0 -14.2 3.2 -9.6 3.2 -6.4C3.2 -4.2 1.8 -2.6 0 -2.6C-1.8 -2.6 -3.2 -4.2 -3.2 -6.4C-3.2 -9.6 0 -14.2 0 -14.2Z"
              fill="#FFF7DE"
            />
          </g>
        </g>

        {/* Wick + glowing ember dot on extinguishment */}
        <path d="M28 28V33" stroke="#3B312B" strokeWidth="1.6" strokeLinecap="round" />
        <circle className="candle-wick-ember" cx="28" cy="28" r="1.4" fill="#F08A4B" />

        {/* Wax pillar */}
        <path
          d="M20.5 34C20.5 32.9 23.8 32.3 28 32.3C32.2 32.3 35.5 32.9 35.5 34V56.5H20.5V34Z"
          fill="currentColor"
          className="candle-wax-body"
        />
        {/* Wax drip */}
        <path
          d="M23 34.7V41.9C23 42.8 24.4 42.8 24.4 41.9V36.1C25.6 36.6 26.2 38.3 26.2 39.5C26.2 40.3 27.5 40.3 27.5 39.5V35.3"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          className="candle-wax-drip"
        />
        {/* Brass saucer dish */}
        <ellipse cx="28" cy="58.2" rx="15" ry="3.4" fill="#A98653" />
        <ellipse cx="28" cy="57.5" rx="13" ry="2.2" fill="#C9A875" />
      </svg>
    </div>
  );
};
