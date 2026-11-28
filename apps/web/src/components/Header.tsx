import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useApp, type PageId } from "../context/AppContext";
import { TEXT } from "../i18n/translations";

export const Header: React.FC = () => {
  const { lang, setLang, theme, toggleTheme, page, setPage, user, cartCount } = useApp();
  const t = TEXT[lang];

  const headerRef = useRef<HTMLElement>(null);
  const topbarRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const navListRef = useRef<HTMLUListElement>(null);

  const isWideRef = useRef(true);
  const prevHeaderWidthRef = useRef(0);
  const rafMeasureRef = useRef(0);

  const [isWide, setIsWide] = useState(true);
  const [fallbackOpen, setFallbackOpen] = useState(false);

  const supportsPopover =
    typeof HTMLElement !== "undefined" && Object.hasOwn(HTMLElement.prototype, "popover");

  const syncPopoverAttribute = useCallback(
    (wide: boolean) => {
      const menuEl = menuRef.current;
      if (!menuEl) return;

      if (supportsPopover) {
        let wasOpen = false;
        try {
          wasOpen = menuEl.matches(":popover-open");
        } catch {
          wasOpen = false;
        }
        if (wide) {
          menuEl.removeAttribute("popover");
        } else {
          menuEl.setAttribute("popover", "auto");
          if (wasOpen) {
            try {
              (menuEl as HTMLElement & { showPopover?: () => void }).showPopover?.();
            } catch {
              /* ignore */
            }
          }
        }
      } else if (wide) {
        setFallbackOpen(false);
      }
    },
    [supportsPopover]
  );

  const measureLayout = useCallback(
    (force = false) => {
      const headerEl = headerRef.current;
      const topbarEl = topbarRef.current;
      if (!headerEl || !topbarEl) return;

      const currentWidth = headerEl.clientWidth;
      if (!force && !isWideRef.current && currentWidth <= prevHeaderWidthRef.current) {
        return;
      }
      prevHeaderWidthRef.current = currentWidth;

      headerEl.classList.add("is-measuring");
      headerEl.classList.add("is-wide");

      const fits = topbarEl.scrollWidth <= topbarEl.clientWidth + 1;

      if (!fits) {
        headerEl.classList.remove("is-wide");
      }

      isWideRef.current = fits;
      setIsWide(fits);
      syncPopoverAttribute(fits);

      cancelAnimationFrame(rafMeasureRef.current);
      rafMeasureRef.current = requestAnimationFrame(() => {
        headerEl.classList.remove("is-measuring");
      });
    },
    [syncPopoverAttribute]
  );

  useLayoutEffect(() => {
    measureLayout(true);
  }, [measureLayout, lang, user?.role]);

  useEffect(() => {
    const headerEl = headerRef.current;
    if (!headerEl) return;

    let roRaf = 0;
    const scheduleMeasure = () => {
      cancelAnimationFrame(roRaf);
      roRaf = requestAnimationFrame(() => measureLayout(false));
    };

    if (typeof document !== "undefined" && "fonts" in document) {
      document.fonts.ready.then(() => measureLayout(true)).catch(() => {});
    }

    if (typeof ResizeObserver !== "undefined") {
      const obs = new ResizeObserver(scheduleMeasure);
      obs.observe(headerEl);
      return () => {
        obs.disconnect();
        cancelAnimationFrame(roRaf);
        cancelAnimationFrame(rafMeasureRef.current);
      };
    }

    window.addEventListener("resize", scheduleMeasure);
    return () => {
      window.removeEventListener("resize", scheduleMeasure);
      cancelAnimationFrame(roRaf);
      cancelAnimationFrame(rafMeasureRef.current);
    };
  }, [measureLayout]);

  useEffect(() => {
    if (supportsPopover || !fallbackOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFallbackOpen(false);
    };
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target)) return;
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

  const closeMenu = () => {
    if (supportsPopover) {
      try {
        (menuRef.current as (HTMLDivElement & { hidePopover?: () => void }) | null)?.hidePopover?.();
      } catch {
        /* ignore */
      }
    }
    setFallbackOpen(false);
  };

  const navigateTo = (target: PageId) => {
    setPage(target);
    closeMenu();
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  const navItems: { id: PageId; label: string; badge?: number }[] = [
    { id: "home", label: t.nav.home },
    { id: "catalog", label: t.nav.catalog },
    { id: "anvil", label: t.nav.anvil },
    { id: "order", label: t.nav.order, badge: cartCount > 0 ? cartCount : undefined },
    ...(user?.role === "admin" ? [{ id: "admin" as PageId, label: t.nav.admin }] : []),
  ];

  const renderControls = () => (
    <>
      <div className="seg-control" role="group" aria-label={lang === "uk" ? "Перемикач мови" : "Language switch"}>
        <button
          type="button"
          className={`seg-btn ${lang === "uk" ? "active" : ""}`}
          onClick={() => setLang("uk")}
        >
          UA
        </button>
        <button
          type="button"
          className={`seg-btn ${lang === "en" ? "active" : ""}`}
          onClick={() => setLang("en")}
        >
          EN
        </button>
      </div>

      <div className="seg-control" role="group" aria-label={lang === "uk" ? "Перемикач теми" : "Theme switch"}>
        <button
          type="button"
          className={`seg-btn ${theme === "day" ? "active" : ""}`}
          onClick={() => toggleTheme("day")}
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
          onClick={() => toggleTheme("night")}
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
    </>
  );

  return (
    <header ref={headerRef} className={`site-header ${isWide ? "is-wide" : ""}`}>
      <div ref={topbarRef} className="container topbar">
        <button type="button" className="brand" onClick={() => navigateTo("home")}>
          <img src="/assets/logo_anvil.png" alt="ForgeMini" />
          <span className="brand-word serif">ForgeMini</span>
        </button>

        <nav className="site-nav" aria-label="Primary">
          <div className="mobile-header-actions">
            <button
              type="button"
              className={`mobile-cart-btn ${page === "order" ? "active" : ""}`}
              aria-label={t.nav.order}
              aria-current={page === "order" ? "page" : undefined}
              onClick={() => navigateTo("order")}
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="9" cy="20" r="1.5" />
                <circle cx="18" cy="20" r="1.5" />
                <path d="M3 4h2l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h9.3a1.5 1.5 0 0 0 1.45-1.15L21 8H7" />
              </svg>
              {cartCount > 0 && <span className="cart-badge">{cartCount}</span>}
            </button>

            <button
              type="button"
              className="menu-button"
              aria-controls="site-menu"
              aria-label={lang === "uk" ? "Меню навігації" : "Navigation menu"}
              {...({ popovertarget: "site-menu", popovertargetaction: "toggle" } as Record<string, string>)}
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
          </div>

          <div
            ref={menuRef}
            id="site-menu"
            className={`site-menu ${!supportsPopover && fallbackOpen ? "is-open" : ""}`}
          >
            <ul ref={navListRef} className="nav-list">
              {navItems.map((item) => (
                <li key={item.id}>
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

            <div className="mobile-menu-tools">{renderControls()}</div>
          </div>
        </nav>

        <div className="top-right">{renderControls()}</div>
      </div>
    </header>
  );
};
