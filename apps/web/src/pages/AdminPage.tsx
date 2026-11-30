import React, { useEffect, useRef, useState } from "react";
import type { AdminStats, Miniature, MiniatureCategory, OrderRecord, OrderStatus, PrintScale } from "@forgemini/shared";
import { useApp } from "../context/AppContext";
import { TEXT } from "../i18n/translations";
import { StlViewer } from "../components/StlViewer";

type AdminTab = "overview" | "orders" | "catalog";

const STL_FILES = [
  "/models/01_mz_paladin.stl",
  "/models/02_mz_champion.stl",
  "/models/03_mz_cleric.stl",
  "/models/04_mz_berserker.stl",
  "/models/05_mz_rogue.stl",
  "/models/06_mz_ranger.stl",
  "/models/07_mz_archmage.stl",
  "/models/08_mz_wizard.stl",
  "/models/09_mz_warlock.stl",
  "/models/10_mz_chimera.stl",
  "/models/11_mz_death_tyrant.stl",
  "/models/12_mz_chain_devil.stl",
  "/models/13_mz_skeleton_minotaur.stl",
  "/models/14_mz_goblin_chief.stl",
  "/models/15_mz_rakshasa.stl",
  "/models/dt_01_capisweb.stl",
  "/models/dt_02_portable.stl",
  "/models/dt_03_voronoi.stl",
  "/models/dt_04_phat3r.stl",
  "/models/dt_05_print_in_place.stl",
  "/models/dt_06_cthulhu.stl",
  "/models/dt_07_gotik.stl",
  "/models/dt_08_dragons_keep.stl",
  "/models/dt_09_dragon_2.stl",
  "/models/dt_10_low_poly_dragon.stl",
  "/models/dt_11_dragon_head.stl",
  "/models/dt_12_skull.stl",
  "/models/dt_13_segmented_castle.stl",
  "/models/dt_14_krunk_jarv.stl",
  "/models/dt_15_simple_castle.stl",
];

const ORDER_STATUSES: OrderStatus[] = ["new", "printing", "cured", "shipped", "completed"];

export const AdminPage: React.FC = () => {
  const { lang, theme, user, authToken, miniatures, refreshMiniatures, setPage } = useApp();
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
  const [frontYawDeg, setFrontYawDeg] = useState(0);
  const [featured, setFeatured] = useState(false);

  // STL upload state
  const [stlDragOver, setStlDragOver] = useState(false);
  const [uploadingStl, setUploadingStl] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");
  const [saveError, setSaveError] = useState("");
  const stlFileRef = useRef<HTMLInputElement>(null);

  const authHeaders = (contentType = "application/json"): Record<string, string> => ({
    ...(contentType ? { "Content-Type": contentType } : {}),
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

  const handleUploadStlFile = async (file: File) => {
    if (!file.name.toLowerCase().endsWith(".stl")) {
      setUploadStatus(lang === "uk" ? "Оберіть файл формату .stl" : "Please choose a .stl file");
      return;
    }
    setUploadingStl(true);
    setUploadStatus("");
    try {
      const buf = await file.arrayBuffer();
      const res = await fetch("/api/uploads/stl", {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "X-Filename": encodeURIComponent(file.name),
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: buf,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      setStlUrl(data.url);
      if (!slug.trim() && !editingId) {
        const cleanBase = file.name.replace(/\.stl$/i, "");
        setSlug(cleanBase.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""));
        if (!nameEn.trim()) setNameEn(cleanBase.replace(/[_-]+/g, " "));
      }
      setFrontYawDeg(0);
      const mb = (data.sizeBytes / (1024 * 1024)).toFixed(2);
      setUploadStatus(`✓ ${data.filename} (${mb} MB)`);
    } catch (err) {
      setUploadStatus(err instanceof Error ? err.message : String(err));
    } finally {
      setUploadingStl(false);
    }
  };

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
    setFrontYawDeg(0);
    setFeatured(false);
    setUploadStatus("");
    setSaveError("");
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
    setFrontYawDeg(m.front_yaw_deg ?? 0);
    setFeatured(Boolean(m.featured));
    setUploadStatus("");
    setSaveError("");
  };

  const handleSaveMiniature = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError("");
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
      default_school: "none",
      front_yaw_deg: frontYawDeg,
      featured,
    };

    const res = editingId
      ? await fetch(`/api/miniatures/${editingId}`, {
          method: "PUT",
          headers: authHeaders(),
          body: JSON.stringify(payload),
        })
      : await fetch("/api/miniatures", {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify(payload),
        });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      setSaveError(errBody.error || "Failed to save miniature");
      return;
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
  const selectableStls = Array.from(new Set([stlUrl, ...STL_FILES].filter(Boolean)));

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
                {stats.totalRevenueUah} ₴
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

                  <div className="admin-order-controls">
                    <span className={`status-badge ${o.email_sent ? "ok" : ""}`}>
                      Email: {o.email_sent ? "✓" : "—"}
                    </span>
                    <span className={`status-badge status-${o.status}`}>
                      {t.statusLabels[o.status] || o.status}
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
                      {o.total_uah} ₴
                    </strong>
                  </div>
                </div>

                <div className="meta-pills" style={{ marginBottom: 0 }}>
                  {o.items_json.map((it, idx) => (
                    <span key={`${o.id}_${idx}`} className="meta-pill">
                      {it.miniatureTitle} · {it.scaleMm}mm · {it.resinType} ×{it.quantity}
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

            {/* Upload custom .STL file */}
            <input
              ref={stlFileRef}
              type="file"
              accept=".stl"
              style={{ display: "none" }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUploadStlFile(f);
              }}
            />
            <div
              className={`upload-zone ${stlDragOver ? "drag-over" : ""}`}
              style={{ marginBottom: 14, padding: 14 }}
              onClick={() => stlFileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setStlDragOver(true);
              }}
              onDragLeave={() => setStlDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setStlDragOver(false);
                const f = e.dataTransfer.files?.[0];
                if (f) handleUploadStlFile(f);
              }}
            >
              <div style={{ fontWeight: 600, fontSize: 13 }}>
                {uploadingStl
                  ? lang === "uk"
                    ? "Завантаження .STL на сервер..."
                    : "Uploading .STL..."
                  : lang === "uk"
                  ? "+ Завантажити новий .STL файл (до 80 МБ)"
                  : "+ Upload new .STL file (up to 80 MB)"}
              </div>
              {uploadStatus && (
                <div style={{ fontSize: 12, color: "var(--brass)", marginTop: 4 }}>{uploadStatus}</div>
              )}
            </div>

            {/* Live 3D Preview + Front Orientation */}
            <div
              style={{
                height: 220,
                borderRadius: 8,
                background: "var(--bg)",
                border: "1px solid var(--hairline)",
                marginBottom: 10,
                overflow: "hidden",
              }}
            >
              <StlViewer stlUrl={stlUrl} frontYawDeg={frontYawDeg} theme={theme} targetScaleMm={scaleMm} />
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, flexWrap: "wrap", marginBottom: 16 }}>
              <span style={{ fontSize: 12, color: "var(--muted)" }}>
                {lang === "uk" ? "Орієнтація переду:" : "Front yaw:"}
              </span>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {[0, 90, 180, 270].map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    className={`pill-btn ${frontYawDeg === deg ? "active" : ""}`}
                    style={{ padding: "4px 10px", fontSize: 11.5 }}
                    onClick={() => setFrontYawDeg(deg)}
                  >
                    {deg}°
                  </button>
                ))}
                <button
                  type="button"
                  className="pill-btn"
                  style={{ padding: "4px 10px", fontSize: 11.5 }}
                  onClick={() => setFrontYawDeg((d) => (d + 90) % 360)}
                >
                  ⟲ +90°
                </button>
              </div>
            </div>

            <form onSubmit={handleSaveMiniature}>
              {!editingId && (
                <div className="field">
                  <label>Slug</label>
                  <input className="input" placeholder="black-dragon-young" value={slug} onChange={(e) => setSlug(e.target.value)} required />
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
              <div className="admin-form-grid-2">
                <div className="field">
                  <label>Опис (UA)</label>
                  <input className="input" value={descUk} onChange={(e) => setDescUk(e.target.value)} />
                </div>
                <div className="field">
                  <label>Description (EN)</label>
                  <input className="input" value={descEn} onChange={(e) => setDescEn(e.target.value)} />
                </div>
              </div>
              <div className="field">
                <label>.STL Source</label>
                <select className="select" value={stlUrl} onChange={(e) => setStlUrl(e.target.value)}>
                  {selectableStls.map((f) => (
                    <option key={f} value={f}>{f.split("/").pop()}</option>
                  ))}
                </select>
              </div>
              <div className="admin-form-grid-3">
                <div className="field">
                  <label>Category</label>
                  <select className="select" value={category} onChange={(e) => setCategory(e.target.value as MiniatureCategory)}>
                    <option value="heroes">heroes</option>
                    <option value="mages">mages</option>
                    <option value="monsters">monsters</option>
                    <option value="dice_towers">dice_towers</option>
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
                <div className="field">
                  <label>Ціна (₴)</label>
                  <input className="input" type="number" value={priceUah} onChange={(e) => setPriceUah(Number(e.target.value))} />
                </div>
              </div>

              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, marginBottom: 14, cursor: "pointer" }}>
                <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
                <span>{lang === "uk" ? "Показувати на головній (Featured)" : "Feature on Home Workshop"}</span>
              </label>

              {saveError && <div className="form-alert-error" role="alert">{saveError}</div>}

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button className="btn-primary" type="submit" disabled={uploadingStl}>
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
                      {lang === "uk" ? m.name_uk : m.name_en} {m.featured ? "★" : ""}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>
                      {m.scale_mm}mm · {m.price_uah} ₴ · {m.category} · {m.front_yaw_deg ?? 180}°
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 10 }}>
                    <button className="btn-quiet" style={{ fontSize: 12.5, color: "var(--brass)" }} onClick={() => startEdit(m)}>
                      ✎
                    </button>
                    <button type="button" className="btn-danger-quiet" onClick={() => handleDelete(m.id)}>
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
