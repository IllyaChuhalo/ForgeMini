import React from "react";
import { useApp, type PageId } from "../context/AppContext";
import { TEXT } from "../i18n/translations";

export const MobileBottomNav: React.FC = () => {
  const { lang, page, setPage, user, cartCount } = useApp();
  const t = TEXT[lang].nav;

  const navigate = (target: PageId) => {
    setPage(target);
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  return (
    <nav className="mobile-bottom-nav" aria-label={lang === "uk" ? "Мобільна навігація" : "Mobile navigation"}>
      <button
        type="button"
        className={`bottom-nav-btn ${page === "home" ? "active" : ""}`}
        aria-current={page === "home" ? "page" : undefined}
        onClick={() => navigate("home")}
      >
        <span className="bottom-nav-icon">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 10.5L12 3l9 7.5" />
            <path d="M5.5 9.5V20h13V9.5" />
          </svg>
        </span>
        <span className="bottom-nav-label">{t.home}</span>
      </button>

      <button
        type="button"
        className={`bottom-nav-btn ${page === "catalog" ? "active" : ""}`}
        aria-current={page === "catalog" ? "page" : undefined}
        onClick={() => navigate("catalog")}
      >
        <span className="bottom-nav-icon">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <rect x="4" y="4" width="6.5" height="6.5" rx="1.4" />
            <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.4" />
            <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.4" />
            <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.4" />
          </svg>
        </span>
        <span className="bottom-nav-label">{t.catalog}</span>
      </button>

      <button
        type="button"
        className={`bottom-nav-btn ${page === "anvil" ? "active" : ""}`}
        aria-current={page === "anvil" ? "page" : undefined}
        onClick={() => navigate("anvil")}
      >
        <span className="bottom-nav-icon">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />
            <path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" />
          </svg>
        </span>
        <span className="bottom-nav-label">{t.anvilShort}</span>
      </button>

      <button
        type="button"
        className={`bottom-nav-btn ${page === "order" ? "active" : ""}`}
        aria-current={page === "order" ? "page" : undefined}
        onClick={() => navigate("order")}
      >
        <span className="bottom-nav-icon">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="9" cy="20" r="1.5" />
            <circle cx="18" cy="20" r="1.5" />
            <path d="M3 4h2l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h9.3a1.5 1.5 0 0 0 1.45-1.15L21 8H7" />
          </svg>
          {cartCount > 0 && <span className="bottom-nav-badge">{cartCount}</span>}
        </span>
        <span className="bottom-nav-label">{t.order}</span>
      </button>

      <button
        type="button"
        className={`bottom-nav-btn ${page === "account" || page === "admin" ? "active" : ""}`}
        aria-current={page === "account" ? "page" : undefined}
        onClick={() => navigate("account")}
      >
        <span className="bottom-nav-icon">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 20c0-3.8 3.6-6 8-6s8 2.2 8 6" />
          </svg>
          {user && <span className="bottom-user-dot" aria-hidden="true" />}
        </span>
        <span className="bottom-nav-label">{user ? user.name.split(" ")[0] : t.account}</span>
      </button>
    </nav>
  );
};
