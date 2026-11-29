import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useApp, type PageId, type ThemeTransitionOrigin } from "../context/AppContext";
import { TEXT } from "../i18n/translations";

function getClickOrigin(e: React.MouseEvent<HTMLElement>): ThemeTransitionOrigin {
  const rect = e.currentTarget.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

export const Header: React.FC = () => {
  const { lang, setLang, theme, toggleTheme, page, setPage, user, cartCount } = useApp();
  const t = TEXT[lang];

  const settingsRef = useRef<HTMLDivElement>(null);
  const navListRef = useRef<HTMLUListElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const [fallbackOpen, setFallbackOpen] = useState(false);

  const supportsPopover =
    typeof HTMLElement !== "undefined" && Object.hasOwn(HTMLElement.prototype, "popover");

  const updateDesktopIndicator = useCallback(() => {
    const list = navListRef.current;
    const ind = indicatorRef.current;
    if (!list || !ind) return;
    const activeBtn = list.querySelector<HTMLElement>(".nav-btn.active");
    if (!activeBtn) {
      ind.style.opacity = "0";
      return;
    }
    ind.style.transform = `translate3d(${activeBtn.offsetLeft}px, 0, 0)`;
    ind.style.width = `${activeBtn.offsetWidth}px`;
    ind.style.opacity = "1";
  }, []);

  useLayoutEffect(() => {
    updateDesktopIndicator();
  }, [updateDesktopIndicator, page, lang, user?.role, cartCount]);

  useEffect(() => {
    const list = navListRef.current;
    if (!list) return;
    let raf = 0;
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(updateDesktopIndicator);
    };
    let obs: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      obs = new ResizeObserver(schedule);
      obs.observe(list);
    }
    window.addEventListener("resize", schedule);
    return () => {
      obs?.disconnect();
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(raf);
    };
  }, [updateDesktopIndicator]);

  useEffect(() => {
    const el = settingsRef.current;
    if (!el) return;
    if (supportsPopover) {
      el.setAttribute("popover", "auto");
    } else {
      el.removeAttribute("popover");
    }
  }, [supportsPopover]);

  useEffect(() => {
    if (supportsPopover || !fallbackOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFallbackOpen(false);
    };
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (settingsRef.current?.contains(target)) return;
      if ((e.target as HTMLElement)?.closest?.(".menu-button")) return;
      setFallbackOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("click", onDocClick);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("click", onDocClick);
    };
  }, [supportsPopover, fallbackOpen]);

  const closeSettings = () => {
    if (supportsPopover) {
      try {
        (settingsRef.current as (HTMLDivElement & { hidePopover?: () => void }) | null)?.hidePopover?.();
      } catch {
        /* ignore */
      }
    }
    setFallbackOpen(false);
  };

  const navigateTo = (target: PageId) => {
    setPage(target);
    closeSettings();
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  const navItems: { id: PageId; label: string; badge?: number }[] = [
    { id: "home", label: t.nav.home },
    { id: "catalog", label: t.nav.catalog },
    { id: "anvil", label: t.nav.anvil },
    { id: "order", label: t.nav.order, badge: cartCount > 0 ? cartCount : undefined },
    ...(user?.role === "admin" ? [{ id: "admin" as PageId, label: t.nav.admin }] : []),
  ];

  const renderLangControl = () => (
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

  const renderThemeControl = () => (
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

  return (
    <header className="site-header">
      <div className="container topbar">
        <button type="button" className="brand" onClick={() => navigateTo("home")}>
          <img src="/assets/logo_anvil.png" alt="ForgeMini" />
          <span className="brand-word serif">ForgeMini</span>
        </button>

        {/* Desktop inline primary navigation */}
        <nav className="desktop-nav" aria-label="Primary">
          <ul ref={navListRef} className="nav-list">
            <span ref={indicatorRef} className="desktop-nav-indicator" aria-hidden="true" />
            {navItems.map((item) => (
              <li key={item.id} className={item.id === "order" ? "nav-item-cart" : undefined}>
                <button
                  type="button"
                  className={`nav-btn ${page === item.id ? "active" : ""}`}
                  aria-current={page === item.id ? "page" : undefined}
                  onClick={() => navigateTo(item.id)}
                >
                  <span>{item.label}</span>
                  {item.badge !== undefined && <span className="cart-badge">{item.badge}</span>}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        {/* Desktop utility bar */}
        <div className="top-right">
          {renderLangControl()}
          {renderThemeControl()}
          <button
            type="button"
            className={`account-btn ${page === "account" ? "active" : ""}`}
            aria-current={page === "account" ? "page" : undefined}
            onClick={() => navigateTo("account")}
          >
            <svg
              aria-hidden="true"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c0-3.8 3.6-6 8-6s8 2.2 8 6" />
            </svg>
            <span>{user ? user.name.split(" ")[0] : t.nav.login}</span>
          </button>
        </div>

        {/* Mobile compact Settings Burger (Language, Theme & Admin shortcut only — primary nav & Account live in MobileBottomNav) */}
        <div className="mobile-settings-wrap">
          <button
            type="button"
            className="menu-button"
            aria-controls="site-settings"
            aria-label={t.nav.settings}
            title={t.nav.settings}
            {...({ popovertarget: "site-settings", popovertargetaction: "toggle" } as Record<string, string>)}
            onClick={() => {
              if (!supportsPopover) {
                setFallbackOpen((o) => !o);
              }
            }}
          >
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>

          <div
            ref={settingsRef}
            id="site-settings"
            className={`settings-popover ${!supportsPopover && fallbackOpen ? "is-open" : ""}`}
          >
            <div className="settings-popover-title">{t.nav.settings}</div>
            <div className="settings-row">
              <span>{t.nav.language}</span>
              {renderLangControl()}
            </div>
            <div className="settings-row">
              <span>{t.nav.theme}</span>
              {renderThemeControl()}
            </div>
            {user?.role === "admin" && (
              <div className="settings-row settings-admin-row">
                <button
                  type="button"
                  className={`nav-btn ${page === "admin" ? "active" : ""}`}
                  style={{ width: "100%", justifyContent: "space-between", padding: "8px 4px" }}
                  onClick={() => navigateTo("admin")}
                >
                  <span>{t.nav.admin}</span>
                  <span>→</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
