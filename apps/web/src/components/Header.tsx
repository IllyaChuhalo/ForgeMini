import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useApp, type PageId } from "../context/AppContext";
import { TEXT } from "../i18n/translations";
import { LanguageSegControl, ThemeSegControl } from "./SiteSettingsControls";

export const Header: React.FC = () => {
  const { lang, page, setPage, user, cartCount, openDemoModal } = useApp();
  const t = TEXT[lang];

  const settingsRef = useRef<HTMLDivElement>(null);
  const navListRef = useRef<HTMLUListElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const [fallbackOpen, setFallbackOpen] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);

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
      const onToggle = (e: Event) => {
        const nextOpen = (e as Event & { newState?: string }).newState === "open";
        setPopoverOpen(nextOpen);
      };
      el.addEventListener("toggle", onToggle);
      return () => el.removeEventListener("toggle", onToggle);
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

  const showMobileSettingsGear = page !== "account" && page !== "admin";
  const isMenuOpen = supportsPopover ? popoverOpen : fallbackOpen;

  useEffect(() => {
    if (!showMobileSettingsGear) {
      closeSettings();
    }
  }, [showMobileSettingsGear]);

  return (
    <header className="site-header">
      <div className="container topbar">
        <div className="brand-group">
          <button type="button" className="brand" onClick={() => navigateTo("home")}>
            <img src="/assets/logo_anvil.png" alt="ForgeMini" width="28" height="28" />
            <span className="brand-word serif" translate="no">ForgeMini</span>
          </button>
          <button
            type="button"
            className="demo-header-pill"
            onClick={openDemoModal}
            title={lang === "uk" ? "Інформація про демо-режим" : "Demo mode info"}
          >
            <span className="demo-header-dot" aria-hidden="true" />
            <span>{lang === "uk" ? "Демо" : "Demo"}</span>
          </button>
        </div>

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
          <LanguageSegControl />
          <ThemeSegControl />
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

        {/* Mobile compact Settings Gear (kept mounted for popover stability, hidden on Account/Admin tab) */}
        <div className={`mobile-settings-wrap ${showMobileSettingsGear ? "" : "is-hidden"}`}>
          <button
            type="button"
            className={`menu-button ${isMenuOpen ? "is-open" : ""}`}
            aria-controls="site-settings"
            aria-expanded={isMenuOpen}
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
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="3.2" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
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
              <LanguageSegControl />
            </div>
            <div className="settings-row">
              <span>{t.nav.theme}</span>
              <ThemeSegControl />
            </div>
            {user?.role === "admin" && (
              <div className="settings-row settings-admin-row">
                <button
                  type="button"
                  className="nav-btn"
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
