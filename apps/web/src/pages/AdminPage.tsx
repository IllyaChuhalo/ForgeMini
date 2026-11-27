import React, { useEffect, useState } from "react";
import type { AdminStats, MagicSchool, Miniature, MiniatureCategory, OrderRecord, OrderStatus, PrintScale } from "@forgemini/shared";
import { useApp } from "../context/AppContext";
import { MAGIC_SCHOOLS, TEXT } from "../i18n/translations";

type AdminTab = "overview" | "orders" | "catalog";

const STL_FILES = [
  "/models/01_oathsworn_paladin.stl",
  "/models/02_crimson_templar.stl",
  "/models/03_ironclad_warden.stl",
  "/models/04_berserker_chieftain.stl",
  "/models/05_shieldmaiden_raider.stl",
  "/models/06_archmage_embers.stl",
  "/models/07_astral_spellweaver.stl",
  "/models/08_shadowblade_rogue.stl",
  "/models/09_twilight_ranger.stl",
  "/models/10_risen_death_knight.stl",
  "/models/11_bone_lich.stl",
  "/models/12_crypt_stalker.stl",
  "/models/13_tomb_ravager.stl",
  "/models/14_dragonvault_chest.stl",
];

const ORDER_STATUSES: OrderStatus[] = ["new", "printing", "cured", "shipped", "completed"];

export const AdminPage: React.FC = () => {
  const { lang, user, authToken, miniatures, refreshMiniatures, setPage } = useApp();
  const t = TEXT[lang].admin;

  const [tab, setTab] = useState<AdminTab>("overview");
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<"all" | OrderStatus>("all");

  // Catalog Create/Edit state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [slug, setSlug] = useState("");
  const [nameUk, setNameUk] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [descUk, setDescUk] = useState("");
  const [descEn, setDescEn] = useState("");
  const [category, setCategory] = useState<MiniatureCategory>("heroes");
  const [scaleMm, setScaleMm] = useState<PrintScale>(32);
  const [priceUah, setPriceUah] = useState(350);
  const [stlUrl, setStlUrl] = useState(STL_FILES[0]);
  const [defaultSchool, setDefaultSchool] = useState<MagicSchool>("none");

  const authHeaders = (): Record<string, string> => ({
    "Content-Type": "application/json",
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
  });

  const loadAdminData = async () => {
    if (!authToken || user?.role !== "admin") return;
    try {
      const [statsRes, ordersRes] = await Promise.all([
        fetch("/api/admin/stats", { headers: authHeaders() }),
        fetch("/api/orders", { headers: authHeaders() }),
      ]);
      if (statsRes.ok) setStats(await statsRes.json());
      if (ordersRes.ok) setOrders(await ordersRes.json());
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    loadAdminData();
  }, [authToken, user?.role]);

  if (!user || user.role !== "admin") {
    return (
      <main className="container" style={{ maxWidth: 560, paddingTop: 56, paddingBottom: 80 }}>
        <div className="summary-card" style={{ textAlign: "center", padding: 32 }}>
          <div className="step-num" style={{ marginBottom: 6 }}>403 · ADMIN ONLY</div>
          <h1 className="serif" style={{ fontSize: 30, fontWeight: 500, marginBottom: 10 }}>{t.lockedTitle}</h1>
          <p style={{ fontSize: 14, color: "var(--muted)", lineHeight: 1.55, marginBottom: 22 }}>{t.lockedSub}</p>
          <button className="btn-primary" onClick={() => setPage("account")}>
            {t.lockedBtn}
          </button>
        </div>
      </main>
    );
  }

  const resetCatalogForm = () => {
    setEditingId(null);
    setSlug("");
    setNameUk("");
    setNameEn("");
    setDescUk("");
    setDescEn("");
    setCategory("heroes");
    setScaleMm(32);
    setPriceUah(350);
    setStlUrl(STL_FILES[0]);
    setDefaultSchool("none");
  };

  const startEdit = (m: Miniature) => {
    setEditingId(m.id);
    setSlug(m.slug);
    setNameUk(m.name_uk);
    setNameEn(m.name_en);
    setDescUk(m.desc_uk);
    setDescEn(m.desc_en);
    setCategory(m.category);
    setScaleMm(m.scale_mm);
    setPriceUah(m.price_uah);
    setStlUrl(m.stl_url);
    setDefaultSchool(m.default_school);
  };

  const handleSaveMiniature = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameUk.trim() || !nameEn.trim()) return;
    const payload = {
      slug: slug.trim(),
      name_uk: nameUk.trim(),
      name_en: nameEn.trim(),
      desc_uk: descUk.trim() || nameUk.trim(),
      desc_en: descEn.trim() || nameEn.trim(),
      category,
      scale_mm: scaleMm,
      price_uah: priceUah,
      price_usd: Math.max(1, Math.round(priceUah / 25)),
      stl_url: stlUrl,
      default_school: defaultSchool,
    };

    if (editingId) {
      await fetch(`/api/miniatures/${editingId}`, {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
    } else {
      if (!slug.trim()) return;
      await fetch("/api/miniatures", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
    }
    resetCatalogForm();
    await refreshMiniatures();
    await loadAdminData();
  };

  const handleDelete = async (id: number) => {
    await fetch(`/api/miniatures/${id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    await refreshMiniatures();
    await loadAdminData();
  };

  const handleStatusChange = async (orderId: number, status: OrderStatus) => {
    await fetch(`/api/orders/${orderId}/status`, {
      method: "PATCH",
      headers: authHeaders(),
      body: JSON.stringify({ status }),
    });
    await loadAdminData();
  };

  const filteredOrders = statusFilter === "all" ? orders : orders.filter((o) => o.status === statusFilter);

  return (
    <main className="container" style={{ paddingTop: 32, paddingBottom: 60 }}>
      <h1 className="serif" style={{ fontSize: 32, fontWeight: 500, marginBottom: 6 }}>{t.title}</h1>
      <p style={{ color: "var(--muted)", fontSize: 14, marginBottom: 20 }}>{t.sub}</p>

      <div className="filter-tabs" style={{ borderBottom: "1px solid var(--hairline)", paddingBottom: 10, marginBottom: 24 }}>
        {(["overview", "orders", "catalog"] as const).map((k) => (
          <button key={k} className={`tab-link ${tab === k ? "active" : ""}`} onClick={() => setTab(k)}>
            {t.tabs[k]}
          </button>
        ))}
      </div>

      {tab === "overview" && stats && (
        <div>
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">{t.kpiOrders}</div>
              <div className="kpi-value serif">{stats.totalOrders}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">{t.kpiActive}</div>
              <div className="kpi-value serif">{stats.activeOrders}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">{t.kpiRevenue}</div>
              <div className="kpi-value serif" style={{ color: "var(--accent)" }}>
                {lang === "uk" ? `${stats.totalRevenueUah} ₴` : `$${stats.totalRevenueUsd}`}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">{t.kpiCatalog}</div>
              <div className="kpi-value serif">{stats.catalogCount}</div>
            </div>
          </div>

          <div className="summary-card">
            <div className="sec-head" style={{ marginBottom: 12 }}>
              <span>{t.tabs.orders} · Pipeline</span>
              <strong>{stats.userCount} users</strong>
            </div>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              {ORDER_STATUSES.map((st) => (
                <div key={st} className="kpi-card" style={{ flex: "1 1 130px", padding: 12 }}>
                  <div className="kpi-label">{t.statusLabels[st]}</div>
                  <div className="serif" style={{ fontSize: 22 }}>{stats.statusBreakdown[st]}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "orders" && (
        <div>
          <div className="filter-tabs" style={{ marginBottom: 18 }}>
            {(["all", ...ORDER_STATUSES] as const).map((st) => (
              <button key={st} className={`tab-link ${statusFilter === st ? "active" : ""}`} onClick={() => setStatusFilter(st)}>
                {t.statusLabels[st]}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {filteredOrders.map((o) => (
              <div key={o.id} className="summary-card" style={{ padding: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 8 }}>
                  <div>
                    <strong style={{ fontSize: 16 }}>#{o.id} · {o.miniature_title}</strong>
                    <div style={{ fontSize: 13, color: "var(--muted)" }}>
                      {o.customer_name} ({o.customer_email}){o.customer_phone ? ` · ${o.customer_phone}` : ""} · {o.delivery_method}
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span className={`status-badge ${o.email_sent ? "ok" : ""}`}>
                      Mailpit: {o.email_sent ? "✓" : "—"}
                    </span>
                    <select
                      className="select"
                      style={{ width: 165, padding: "6px 10px", fontSize: 13 }}
                      value={o.status}
                      onChange={(e) => handleStatusChange(o.id, e.target.value as OrderStatus)}
                    >
                      {ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>{t.statusLabels[st]}</option>
                      ))}
                    </select>
                    <strong className="serif" style={{ fontSize: 18, color: "var(--accent)" }}>
                      {lang === "uk" ? `${o.total_uah} ₴` : `$${o.total_usd}`}
                    </strong>
                  </div>
                </div>

                <div className="meta-pills" style={{ marginBottom: 0 }}>
                  {o.items_json.map((it, idx) => (
                    <span key={`${o.id}_${idx}`} className="meta-pill">
                      {it.miniatureTitle} · {it.scaleMm}mm · {it.resinType} · {it.magicSchool} ×{it.quantity}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "catalog" && (
        <div className="cart-layout">
          <section className="summary-card">
            <h2 className="serif" style={{ fontSize: 22, marginBottom: 14 }}>
              {editingId ? `${t.editTitle} #${editingId}` : t.addTitle}
            </h2>
            <form onSubmit={handleSaveMiniature}>
              {!editingId && (
                <div className="field">
                  <label>Slug</label>
                  <input className="input" placeholder="custom-knight" value={slug} onChange={(e) => setSlug(e.target.value)} required />
                </div>
              )}
              <div className="field">
                <label>Назва (UA)</label>
                <input className="input" value={nameUk} onChange={(e) => setNameUk(e.target.value)} required />
              </div>
              <div className="field">
                <label>Name (EN)</label>
                <input className="input" value={nameEn} onChange={(e) => setNameEn(e.target.value)} required />
              </div>
              <div className="field">
                <label>.STL File</label>
                <select className="select" value={stlUrl} onChange={(e) => setStlUrl(e.target.value)}>
                  {STL_FILES.map((f) => (
                    <option key={f} value={f}>{f.replace("/models/", "")}</option>
                  ))}
                </select>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div className="field">
                  <label>Category</label>
                  <select className="select" value={category} onChange={(e) => setCategory(e.target.value as MiniatureCategory)}>
                    <option value="heroes">heroes</option>
                    <option value="mages">mages</option>
                    <option value="monsters">monsters</option>
                  </select>
                </div>
                <div className="field">
                  <label>Scale (mm)</label>
                  <select className="select" value={scaleMm} onChange={(e) => setScaleMm(Number(e.target.value) as PrintScale)}>
                    <option value={28}>28 mm</option>
                    <option value={32}>32 mm</option>
                    <option value={75}>75 mm</option>
                  </select>
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div className="field">
                  <label>Ціна (₴)</label>
                  <input className="input" type="number" value={priceUah} onChange={(e) => setPriceUah(Number(e.target.value))} />
                </div>
                <div className="field">
                  <label>Default 3D Effect</label>
                  <select className="select" value={defaultSchool} onChange={(e) => setDefaultSchool(e.target.value as MagicSchool)}>
                    <option value="none">none</option>
                    {MAGIC_SCHOOLS.map((sc) => (
                      <option key={sc.id} value={sc.id}>{sc.id}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button className="btn-primary" type="submit">
                  {editingId ? t.saveBtn : t.addTitle}
                </button>
                {editingId && (
                  <button type="button" className="btn-secondary" onClick={resetCatalogForm}>
                    {t.cancelEdit}
                  </button>
                )}
              </div>
            </form>
          </section>

          <section className="summary-card">
            <div className="sec-head" style={{ marginBottom: 12 }}>
              <span>{t.tabs.catalog}</span>
              <strong>{miniatures.length} STL</strong>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {miniatures.map((m) => (
                <div key={m.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--hairline)", gap: 10 }}>
                  <div>
                    <div style={{ fontWeight: 500, fontSize: 14 }}>
                      {lang === "uk" ? m.name_uk : m.name_en}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>
                      {m.scale_mm}mm · {m.price_uah} ₴ · {m.category}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 10 }}>
                    <button className="btn-quiet" style={{ fontSize: 12.5, color: "var(--brass)" }} onClick={() => startEdit(m)}>
                      ✎
                    </button>
                    <button className="btn-quiet" style={{ fontSize: 14, color: "var(--accent)" }} onClick={() => handleDelete(m.id)}>
                      ×
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </main>
  );
};
