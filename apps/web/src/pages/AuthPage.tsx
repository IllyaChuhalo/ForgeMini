import React, { useEffect, useState } from "react";
import type { AuthResponse, OrderRecord } from "@forgemini/shared";
import { extractZodFieldErrors, getLoginSchema, getRegisterSchema } from "@forgemini/shared";
import { useApp } from "../context/AppContext";
import { TEXT } from "../i18n/translations";
import { LanguageSegControl, ThemeSegControl } from "../components/SiteSettingsControls";

type AuthField = "name" | "email" | "password";

export const AuthPage: React.FC = () => {
  const { lang, user, authToken, login, logout, setPage } = useApp();
  const t = TEXT[lang].auth;
  const tNav = TEXT[lang].nav;
  const tAdmin = TEXT[lang].admin;

  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [touched, setTouched] = useState<Partial<Record<AuthField, boolean>>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);
  const [myOrders, setMyOrders] = useState<OrderRecord[]>([]);

  useEffect(() => {
    if (!authToken || !user) return;
    fetch("/api/orders/mine", {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((res) => (res.ok ? res.json() : []))
      .then((rows: OrderRecord[]) => setMyOrders(rows))
      .catch(() => setMyOrders([]));
  }, [authToken, user]);

  const validateFields = (
    nextMode: "login" | "register",
    values: { name: string; email: string; password: string },
    targetField?: AuthField
  ) => {
    const schema = nextMode === "login" ? getLoginSchema(lang) : getRegisterSchema(lang);
    const parsed = schema.safeParse(values);
    const allErrors = parsed.success ? {} : extractZodFieldErrors(parsed.error);

    if (targetField) {
      setFieldErrors((prev) => ({
        ...prev,
        [targetField]: allErrors[targetField] || "",
      }));
    } else {
      setFieldErrors(allErrors);
    }
    return parsed.success;
  };

  // Re-validate already-touched fields when language switches
  useEffect(() => {
    const activeTouched = (Object.keys(touched) as AuthField[]).filter((k) => touched[k]);
    if (activeTouched.length === 0) return;
    const schema = mode === "login" ? getLoginSchema(lang) : getRegisterSchema(lang);
    const parsed = schema.safeParse({ name, email, password });
    const allErrors = parsed.success ? {} : extractZodFieldErrors(parsed.error);
    const filtered: Record<string, string> = {};
    for (const k of activeTouched) {
      if (allErrors[k]) filtered[k] = allErrors[k];
    }
    setFieldErrors(filtered);
  }, [lang]);

  const handleFieldBlur = (field: AuthField) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    validateFields(mode, { name, email, password }, field);
  };

  const handleModeSwitch = (nextMode: "login" | "register") => {
    setMode(nextMode);
    setTouched({});
    setFieldErrors({});
    setServerError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError("");
    setTouched({ name: true, email: true, password: true });
    const isValid = validateFields(mode, { name, email, password });
    if (!isValid) {
      const formEl = e.currentTarget;
      requestAnimationFrame(() => {
        formEl.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      });
      return;
    }

    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { email: email.trim(), password }
          : { name: name.trim(), email: email.trim(), password };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as AuthResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || "Authentication failed");
      login(data.token, data.user);
      if (data.user.role === "admin") {
        setPage("admin");
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const renderMobileAccountSettings = () => (
    <section className="summary-card mobile-account-settings" aria-label={tNav.settings}>
      <div className="settings-popover-title">{tNav.settings}</div>
      <div className="settings-row">
        <span>{tNav.language}</span>
        <LanguageSegControl />
      </div>
      <div className="settings-row">
        <span>{tNav.theme}</span>
        <ThemeSegControl />
      </div>
    </section>
  );

  if (user) {
    return (
      <main className="container" style={{ maxWidth: 820, paddingTop: 36, paddingBottom: 64 }}>
        <div className="summary-card" style={{ marginBottom: 20, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 16 }}>
          <div>
            <div className="step-num" style={{ marginBottom: 4 }}>
              {user.role === "admin" ? t.roleAdmin : t.roleCustomer}
            </div>
            <h1 className="serif" style={{ fontSize: 30, fontWeight: 500 }}>{user.name}</h1>
            <div style={{ fontSize: 13.5, color: "var(--muted)" }}>{user.email}</div>
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {user.role === "admin" && (
              <button className="btn-primary" onClick={() => setPage("admin")}>
                {t.openAdmin}
              </button>
            )}
            <button className="btn-secondary" onClick={logout}>
              {t.logoutBtn}
            </button>
          </div>
        </div>

        {renderMobileAccountSettings()}

        <h2 className="serif" style={{ fontSize: 24, fontWeight: 500, marginBottom: 14 }}>
          {t.myOrdersTitle} ({myOrders.length})
        </h2>

        {myOrders.length === 0 ? (
          <p style={{ color: "var(--muted)", fontSize: 14 }}>{t.noOrders}</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {myOrders.map((o) => (
              <div key={o.id} className="summary-card" style={{ padding: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6, flexWrap: "wrap", gap: 8 }}>
                  <strong>#{o.id} · {o.miniature_title}</strong>
                  <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <span className={`status-badge status-${o.status}`}>{tAdmin.statusLabels[o.status] || o.status}</span>
                    <strong style={{ color: "var(--brass)" }}>
                      {o.total_uah} ₴
                    </strong>
                  </div>
                </div>
                <div style={{ fontSize: 13, color: "var(--muted)" }}>
                  {o.items_json.map((it) => `${it.miniatureTitle} (${it.scaleMm}mm ×${it.quantity})`).join(" · ")}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="account-legal-note">
          <span>© 2026 ForgeMini · Miniatures by MZ4250 (CC BY / CC BY-NC) · 8K SLA Printing</span>
          <span>React + TypeScript + Three.js + Fastify + PostgreSQL</span>
        </div>
      </main>
    );
  }

  return (
    <main className="container" style={{ paddingBottom: 64 }}>
      <div className="auth-card">
        <div className="seg-control" data-active-index={mode === "login" ? 0 : 1} style={{ width: "100%", marginBottom: 18 }}>
          <span className="seg-thumb" aria-hidden="true" />
          <button type="button" className={`seg-btn ${mode === "login" ? "active" : ""}`} onClick={() => handleModeSwitch("login")}>
            {t.loginTab}
          </button>
          <button type="button" className={`seg-btn ${mode === "register" ? "active" : ""}`} onClick={() => handleModeSwitch("register")}>
            {t.registerTab}
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          {mode === "register" && (
            <div className="field">
              <label htmlFor="auth-name">{t.name}</label>
              <input
                id="auth-name"
                name="name"
                autoComplete="name"
                className={`input ${fieldErrors.name ? "is-invalid" : ""}`}
                value={name}
                aria-invalid={Boolean(fieldErrors.name)}
                onChange={(e) => {
                  const val = e.target.value;
                  setName(val);
                  if (touched.name) validateFields(mode, { name: val, email, password }, "name");
                }}
                onBlur={() => handleFieldBlur("name")}
              />
              {fieldErrors.name && <span className="field-error" aria-live="polite">{fieldErrors.name}</span>}
            </div>
          )}

          <div className="field">
            <label htmlFor="auth-email">{t.email}</label>
            <input
              id="auth-email"
              name="email"
              type="email"
              autoComplete="email"
              spellCheck={false}
              className={`input ${fieldErrors.email ? "is-invalid" : ""}`}
              value={email}
              aria-invalid={Boolean(fieldErrors.email)}
              onChange={(e) => {
                const val = e.target.value;
                setEmail(val);
                if (touched.email) validateFields(mode, { name, email: val, password }, "email");
              }}
              onBlur={() => handleFieldBlur("email")}
            />
            {fieldErrors.email && <span className="field-error" aria-live="polite">{fieldErrors.email}</span>}
          </div>

          <div className="field">
            <label htmlFor="auth-password">{t.password}</label>
            <input
              id="auth-password"
              name="password"
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              className={`input ${fieldErrors.password ? "is-invalid" : ""}`}
              value={password}
              aria-invalid={Boolean(fieldErrors.password)}
              onChange={(e) => {
                const val = e.target.value;
                setPassword(val);
                if (touched.password) validateFields(mode, { name, email, password: val }, "password");
              }}
              onBlur={() => handleFieldBlur("password")}
            />
            {fieldErrors.password && <span className="field-error" aria-live="polite">{fieldErrors.password}</span>}
          </div>

          {serverError && <div className="form-alert-error" role="alert">{serverError}</div>}

          <button className="btn-primary" style={{ width: "100%" }} type="submit" disabled={loading}>
            {loading ? "…" : mode === "login" ? t.loginBtn : t.registerBtn}
          </button>
        </form>

        <div style={{ borderTop: "1px solid var(--hairline)", marginTop: 18, paddingTop: 14 }}>
          <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 8 }}>{t.demoTitle}</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="pill-btn"
              onClick={() => {
                handleModeSwitch("login");
                setEmail("hero@forgemini.local");
                setPassword("HeroPass2026!");
              }}
            >
              {t.demoCustomer}
            </button>
          </div>
        </div>
      </div>

      <div className="mobile-account-settings-wrap">
        {renderMobileAccountSettings()}
      </div>

      <div className="account-legal-note" style={{ maxWidth: 460, margin: "0 auto" }}>
        <span>© 2026 ForgeMini · Miniatures by MZ4250 (CC BY / CC BY-NC) · 8K SLA Printing</span>
        <span>React + TypeScript + Three.js + Fastify + PostgreSQL</span>
      </div>
    </main>
  );
};
