import React, { useEffect, useMemo, useState } from "react";
import type { DeliveryMethod, PaymentMethod } from "@forgemini/shared";
import { useApp } from "../context/AppContext";
import { MAGIC_SCHOOLS, TEXT } from "../i18n/translations";
import { StlViewer } from "../components/StlViewer";

export const OrderPage: React.FC = () => {
  const { lang, theme, user, authToken, cart, updateCartQty, removeFromCart, clearCart, setForge, setPage } = useApp();
  const t = TEXT[lang].cart;
  const tAnvil = TEXT[lang].anvil;

  const [customerName, setCustomerName] = useState(user?.name || "");
  const [customerEmail, setCustomerEmail] = useState(user?.email || "");
  const [customerPhone, setCustomerPhone] = useState("");
  const [extraEmails, setExtraEmails] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>("nova_poshta");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cod");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ id: number; emailSent: boolean; itemsCount: number; totalUah: number; totalUsd: number } | null>(null);

  useEffect(() => {
    if (user) {
      if (!customerName) setCustomerName(user.name);
      if (!customerEmail) setCustomerEmail(user.email);
    }
  }, [user]);

  const totals = useMemo(() => {
    let uah = 0;
    let usd = 0;
    let qty = 0;
    for (const item of cart) {
      uah += item.unitPriceUah * item.quantity;
      usd += item.unitPriceUsd * item.quantity;
      qty += item.quantity;
    }
    return { uah, usd, qty };
  }, [cart]);

  const schoolName = (id: string) => {
    if (id === "none") return tAnvil.noMagic;
    const found = MAGIC_SCHOOLS.find((s) => s.id === id);
    return found ? (lang === "uk" ? found.uk : found.en) : id;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    setError("");
    if (customerName.trim().length < 2) {
      setError(lang === "uk" ? "Вкажіть ім'я (мінімум 2 символи)." : "Enter customer name (min 2 chars).");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())) {
      setError(lang === "uk" ? "Вкажіть коректний e-mail." : "Enter a valid e-mail address.");
      return;
    }

    setSubmitting(true);
    try {
      const additionalRecipients = extraEmails
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter((s) => s.includes("@"));

      const itemsPayload = cart.map((item) => ({
        miniatureSlug: item.miniatureSlug,
        miniatureTitle: lang === "uk" ? item.titleUk : item.titleEn,
        stlUrl: item.stlUrl,
        scaleMm: item.scaleMm,
        resinType: item.resinType,
        magicSchool: item.magicSchool,
        quantity: item.quantity,
        unitPriceUah: item.unitPriceUah,
        unitPriceUsd: item.unitPriceUsd,
        characterSummary: item.characterSummary,
        dimensionsText: item.dimensionsText,
      }));

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const res = await fetch("/api/orders", {
        method: "POST",
        headers,
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim(),
          customerPhone: customerPhone.trim() || undefined,
          additionalRecipients,
          deliveryMethod,
          paymentMethod,
          items: itemsPayload,
          notes: notes.trim() || undefined,
          totalUah: totals.uah,
          totalUsd: totals.usd,
          lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Order failed");
      const snapshot = {
        id: data.id,
        emailSent: data.emailSent,
        itemsCount: totals.qty,
        totalUah: totals.uah,
        totalUsd: totals.usd,
      };
      clearCart();
      setResult(snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    return (
      <main className="container" style={{ maxWidth: 680, paddingTop: 40, paddingBottom: 60 }}>
        <div className="summary-card" style={{ borderColor: "var(--brass)" }}>
          <div className="step-num" style={{ marginBottom: 6 }}>FORGEMINI RECEIPT</div>
          <h1 className="serif" style={{ fontSize: 30, color: "var(--accent)", marginBottom: 10 }}>
            {t.successTitle} #{result.id}
          </h1>
          <p style={{ fontSize: 14.5, lineHeight: 1.6, marginBottom: 18 }}>
            {lang === "uk"
              ? `Успішно передано ${result.itemsCount} од. до черги друку в MySQL на суму ${result.totalUah} ₴. Статус SMTP-листа (Mailpit): ${result.emailSent ? "надіслано ✓" : "очікує"}.`
              : `Queued ${result.itemsCount} item(s) in MySQL for $${result.totalUsd} (${result.totalUah} ₴). SMTP email status (Mailpit): ${result.emailSent ? "sent ✓" : "pending"}.`}
          </p>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <button className="btn-primary" onClick={() => setPage("catalog")}>{t.toCatalog}</button>
            {user && (
              <button className="btn-secondary" onClick={() => setPage("account")}>{t.viewOrders}</button>
            )}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="container" style={{ paddingTop: 32, paddingBottom: 64 }}>
      <h1 className="serif" style={{ fontSize: 34, fontWeight: 500, marginBottom: 6 }}>{t.title}</h1>
      <p style={{ fontSize: 14.5, color: "var(--muted)", marginBottom: 26 }}>{t.sub}</p>

      {cart.length === 0 ? (
        <div className="summary-card" style={{ maxWidth: 560, padding: 32 }}>
          <h2 className="serif" style={{ fontSize: 24, marginBottom: 8 }}>{t.emptyTitle}</h2>
          <p style={{ fontSize: 14, color: "var(--muted)", lineHeight: 1.55, marginBottom: 20 }}>{t.emptySub}</p>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <button className="btn-primary" onClick={() => setPage("catalog")}>{t.toCatalog}</button>
            <button className="btn-secondary" onClick={() => setPage("anvil")}>{t.toAnvil}</button>
          </div>
        </div>
      ) : (
        <div className="cart-layout">
          <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="sec-head" style={{ marginBottom: 4 }}>
              <span>{t.itemsCount}</span>
              <strong>{totals.qty}</strong>
            </div>

            {cart.map((item) => (
              <article className="cart-item-card" key={item.id}>
                <div className="cart-thumb">
                  <StlViewer
                    stlUrl={item.stlUrl || "/models/01_oathsworn_paladin.stl"}
                    theme={theme}
                    magicSchool={item.magicSchool}
                    targetScaleMm={item.scaleMm}
                  />
                </div>

                <div>
                  <h2 className="serif" style={{ fontSize: 20, fontWeight: 500 }}>
                    {lang === "uk" ? item.titleUk : item.titleEn}
                  </h2>
                  <div className="meta-pills">
                    <span className="meta-pill">{item.scaleMm} mm</span>
                    <span className="meta-pill">{tAnvil.resinOptions[item.resinType]}</span>
                    <span className="meta-pill">{t.school}: {schoolName(item.magicSchool)}</span>
                    {item.dimensionsText && <span className="meta-pill">{item.dimensionsText}</span>}
                  </div>
                  {item.characterSummary && (
                    <div style={{ fontSize: 12.5, color: "var(--brass)", marginBottom: 8 }}>
                      DnD: {item.characterSummary}
                    </div>
                  )}
                  <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
                    <button
                      className="btn-quiet"
                      style={{ fontSize: 12.5, color: "var(--brass)" }}
                      onClick={() => {
                        setForge((prev) => ({
                          ...prev,
                          miniatureSlug: item.miniatureSlug,
                          miniatureTitleUk: item.titleUk,
                          miniatureTitleEn: item.titleEn,
                          stlUrl: item.stlUrl || prev.stlUrl,
                          scaleMm: item.scaleMm,
                          resinType: item.resinType,
                          magicSchool: item.magicSchool,
                          characterSummary: item.characterSummary,
                        }));
                        setPage("anvil");
                      }}
                    >
                      {t.editInAnvil}
                    </button>
                    <button
                      className="btn-quiet"
                      style={{ fontSize: 12.5, color: "var(--accent)" }}
                      onClick={() => removeFromCart(item.id)}
                    >
                      {t.remove}
                    </button>
                  </div>
                </div>

                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 10 }}>
                  <div className="serif" style={{ fontSize: 20, fontWeight: 500 }}>
                    {lang === "uk"
                      ? `${item.unitPriceUah * item.quantity} ₴`
                      : `$${item.unitPriceUsd * item.quantity}`}
                  </div>
                  <div className="qty-stepper">
                    <button type="button" onClick={() => updateCartQty(item.id, -1)} aria-label="Decrease">−</button>
                    <span>{item.quantity}</span>
                    <button type="button" onClick={() => updateCartQty(item.id, 1)} aria-label="Increase">+</button>
                  </div>
                </div>
              </article>
            ))}
          </section>

          <aside className="summary-card">
            <h2 className="serif" style={{ fontSize: 22, fontWeight: 500, marginBottom: 14 }}>{t.summaryHead}</h2>

            <div style={{ borderBottom: "1px solid var(--hairline)", paddingBottom: 12, marginBottom: 16 }}>
              <div className="summary-row">
                <span>{t.modelsQty}</span>
                <strong>{totals.qty}</strong>
              </div>
              <div className="summary-row">
                <span>{t.productionEta}</span>
                <strong>{t.productionEtaVal}</strong>
              </div>
              <div className="summary-row" style={{ fontSize: 17, color: "var(--text)", paddingTop: 10 }}>
                <strong>{t.totalLabel}</strong>
                <strong className="serif" style={{ fontSize: 24, color: "var(--accent)" }}>
                  {lang === "uk" ? `${totals.uah} ₴` : `$${totals.usd}`}
                </strong>
              </div>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="field">
                <label>{t.deliveryLabel}</label>
                <select
                  className="select"
                  value={deliveryMethod}
                  onChange={(e) => setDeliveryMethod(e.target.value as DeliveryMethod)}
                >
                  <option value="nova_poshta">{t.deliveryOptions.nova_poshta}</option>
                  <option value="workshop_pickup">{t.deliveryOptions.workshop_pickup}</option>
                  <option value="digital_stl">{t.deliveryOptions.digital_stl}</option>
                </select>
              </div>

              <div className="field">
                <label>{t.paymentLabel}</label>
                <select
                  className="select"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                >
                  <option value="cod">{t.paymentOptions.cod}</option>
                  <option value="invoice_email">{t.paymentOptions.invoice_email}</option>
                </select>
              </div>

              <div className="field">
                <label>{t.name}</label>
                <input className="input" value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
              </div>

              <div className="field">
                <label>{t.email}</label>
                <input className="input" type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} required />
              </div>

              <div className="field">
                <label>{t.phone}</label>
                <input className="input" placeholder="+380... / @username" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
              </div>

              <div className="field">
                <label>{t.extraEmails}</label>
                <input className="input" placeholder="dm@party.local" value={extraEmails} onChange={(e) => setExtraEmails(e.target.value)} />
              </div>

              <div className="field">
                <label>{t.notes}</label>
                <textarea className="textarea" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>

              {error && <p style={{ color: "var(--accent)", fontSize: 13, marginBottom: 12 }}>{error}</p>}

              <button className="btn-primary" style={{ width: "100%" }} type="submit" disabled={submitting}>
                {submitting ? "..." : t.submit}
              </button>
            </form>
          </aside>
        </div>
      )}
    </main>
  );
};
