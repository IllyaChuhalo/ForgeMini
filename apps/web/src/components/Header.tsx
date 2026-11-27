import React from "react";
import { useApp } from "../context/AppContext";
import { TEXT } from "../i18n/translations";

export const Header: React.FC = () => {
  const { lang, setLang, theme, toggleTheme, page, setPage, user, cartCount } = useApp();
  const t = TEXT[lang];

  return (
    <header className="site-header">
      <div className="container topbar">
        <button className="brand" onClick={() => setPage("home")}>
          <img src="/assets/logo_anvil.png" alt="ForgeMini" />
          <span className="brand-word serif">ForgeMini</span>
        </button>

        <nav className="nav">
          <button className={`nav-btn ${page === "home" ? "active" : ""}`} onClick={() => setPage("home")}>
            {t.nav.home}
          </button>
          <button className={`nav-btn ${page === "catalog" ? "active" : ""}`} onClick={() => setPage("catalog")}>
            {t.nav.catalog}
          </button>
          <button className={`nav-btn ${page === "anvil" ? "active" : ""}`} onClick={() => setPage("anvil")}>
            {t.nav.anvil}
          </button>
          <button className={`nav-btn ${page === "order" ? "active" : ""}`} onClick={() => setPage("order")}>
            <span>{t.nav.order}</span>
            {cartCount > 0 && <span className="cart-badge">{cartCount}</span>}
          </button>
          {user?.role === "admin" && (
            <button className={`nav-btn ${page === "admin" ? "active" : ""}`} onClick={() => setPage("admin")}>
              {t.nav.admin}
            </button>
          )}
        </nav>

        <div className="top-right">
          <div className="seg-control" role="group" aria-label="Language switch">
            <button className={`seg-btn ${lang === "uk" ? "active" : ""}`} onClick={() => setLang("uk")}>
              UA
            </button>
            <button className={`seg-btn ${lang === "en" ? "active" : ""}`} onClick={() => setLang("en")}>
              EN
            </button>
          </div>

          <div className="seg-control" role="group" aria-label="Theme switch">
            <button
              className={`seg-btn ${theme === "day" ? "active" : ""}`}
              onClick={() => toggleTheme("day")}
              aria-label="Daylight Workshop"
              title="Daylight Workshop"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
                <circle cx="12" cy="12" r="4.2" />
                <path d="M12 2v2.4M12 19.6V22M4.93 4.93l1.7 1.7M17.37 17.37l1.7 1.7M2 12h2.4M19.6 12H22M4.93 19.07l1.7-1.7M17.37 6.63l1.7-1.7" />
              </svg>
            </button>
            <button
              className={`seg-btn ${theme === "night" ? "active" : ""}`}
              onClick={() => toggleTheme("night")}
              aria-label="Night Forge"
              title="Night Forge"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
              </svg>
            </button>
          </div>

          <button
            className={`account-btn ${page === "account" ? "active" : ""}`}
            onClick={() => setPage("account")}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c0-3.8 3.6-6 8-6s8 2.2 8 6" />
            </svg>
            <span>{user ? user.name.split(" ")[0] : t.nav.login}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
