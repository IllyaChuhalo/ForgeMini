import fs from "node:fs";
import path from "node:path";
import express from "express";
import cors from "cors";
import mysql from "mysql2/promise";
import type {
  AdminStats,
  AuthUser,
  CreateMiniatureInput,
  OrderLineItem,
  OrderRequest,
  OrderStatus,
} from "@forgemini/shared";
import {
  hashPassword,
  optionalAuth,
  requireAdmin,
  requireAuth,
  signToken,
  verifyPassword,
} from "./auth.js";
import { initDatabase, pool } from "./db.js";
import { sendOrderEmail } from "./mailer.js";
import { generateOrMatch3D } from "./ai3d.js";

const app = express();
const PORT = Number(process.env.PORT || 4000);
const VALID_STATUSES: OrderStatus[] = ["new", "printing", "cured", "shipped", "completed"];
const UPLOADS_DIR = process.env.UPLOADS_DIR || "/app/uploads";
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

app.use(cors());
app.use(express.json({ limit: "2mb" }));

function parseOrderRow(r: mysql.RowDataPacket) {
  let parsedItems: OrderLineItem[] = [];
  if (typeof r.items_json === "string" && r.items_json.trim()) {
    try {
      const candidate = JSON.parse(r.items_json);
      if (Array.isArray(candidate)) parsedItems = candidate;
    } catch {
      parsedItems = [];
    }
  }
  if (parsedItems.length === 0) {
    parsedItems = [
      {
        miniatureSlug: String(r.miniature_slug || "custom"),
        miniatureTitle: String(r.miniature_title || "Miniature"),
        scaleMm: (Number(r.scale_mm) || 32) as 28 | 32 | 75,
        resinType: (r.resin_type || "grey_8k") as "grey_8k" | "abs_like" | "stl_only",
        magicSchool: (r.magic_school || "none") as OrderLineItem["magicSchool"],
        quantity: 1,
        unitPriceUah: Number(r.total_uah || 0),
        unitPriceUsd: Number(r.total_usd || 0),
        characterSummary: r.character_summary ?? undefined,
      },
    ];
  }
  return {
    ...r,
    status: VALID_STATUSES.includes(r.status) ? r.status : "new",
    delivery_method: r.delivery_method || "nova_poshta",
    payment_method: r.payment_method || "cod",
    items_json: parsedItems,
    email_sent: Boolean(r.email_sent),
  };
}

app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", db: "connected" });
  } catch (err) {
    res.status(500).json({ status: "error", db: String(err) });
  }
});

/* ---------------- AUTH ---------------- */
app.post("/api/auth/register", async (req, res) => {
  try {
    const { name, email, password } = req.body as { name?: string; email?: string; password?: string };
    const cleanName = name?.trim() || "";
    const cleanEmail = email?.trim().toLowerCase() || "";
    if (cleanName.length < 2) {
      res.status(400).json({ error: "Name must be at least 2 characters" });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: "Valid email is required" });
      return;
    }
    if (!password || password.length < 6) {
      res.status(400).json({ error: "Password must be at least 6 characters" });
      return;
    }

    const [existing] = await pool.query<mysql.RowDataPacket[]>("SELECT id FROM users WHERE email = ?", [cleanEmail]);
    if (existing.length > 0) {
      res.status(409).json({ error: "Email is already registered" });
      return;
    }

    const [result] = await pool.query<mysql.ResultSetHeader>(
      "INSERT INTO users (email, password_hash, name, role) VALUES (?, ?, ?, 'customer')",
      [cleanEmail, hashPassword(password), cleanName]
    );
    const user: AuthUser = { id: result.insertId, email: cleanEmail, name: cleanName, role: "customer" };
    res.status(201).json({ token: signToken(user), user });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body as { email?: string; password?: string };
    const cleanEmail = email?.trim().toLowerCase() || "";
    if (!cleanEmail || !password) {
      res.status(400).json({ error: "Email and password required" });
      return;
    }
    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      "SELECT id, email, password_hash, name, role FROM users WHERE email = ? LIMIT 1",
      [cleanEmail]
    );
    const row = rows[0];
    if (!row || !verifyPassword(password, String(row.password_hash))) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }
    const user: AuthUser = {
      id: Number(row.id),
      email: String(row.email),
      name: String(row.name),
      role: row.role === "admin" ? "admin" : "customer",
    };
    res.json({ token: signToken(user), user });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

/* ---------------- STL UPLOADS ---------------- */
app.post(
  "/api/uploads/stl",
  requireAdmin,
  express.raw({
    type: ["application/octet-stream", "model/stl", "application/sla", "application/vnd.ms-pki.stl", "*/*"],
    limit: "80mb",
  }),
  (req, res) => {
    try {
      const buf = req.body as Buffer;
      if (!Buffer.isBuffer(buf) || buf.length < 84) {
        res.status(400).json({ error: "Invalid or empty .stl payload (min 84 bytes)" });
        return;
      }
      const rawName = String(req.headers["x-filename"] || "model.stl").replace(/\.stl$/i, "");
      const safeSlug = rawName
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 64) || "model";
      const fileName = `${Date.now()}_${safeSlug}.stl`;
      fs.writeFileSync(path.join(UPLOADS_DIR, fileName), buf);
      res.status(201).json({
        url: `/api/uploads/${fileName}`,
        filename: fileName,
        sizeBytes: buf.length,
      });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  }
);

app.get("/api/uploads/:filename", (req, res) => {
  const filename = String(req.params.filename || "");
  if (!/^[a-zA-Z0-9._-]+\.stl$/i.test(filename)) {
    res.status(400).json({ error: "Invalid filename" });
    return;
  }
  const fullPath = path.join(UPLOADS_DIR, filename);
  if (!fs.existsSync(fullPath)) {
    res.status(404).json({ error: "File not found" });
    return;
  }
  res.setHeader("Content-Type", "model/stl");
  res.setHeader("Cache-Control", "public, max-age=604800, immutable");
  res.sendFile(fullPath);
});

/* ---------------- MINIATURES ---------------- */
app.get("/api/miniatures", async (req, res) => {
  try {
    const category = req.query.category as string | undefined;
    const scale = req.query.scale ? Number(req.query.scale) : undefined;
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (category && category !== "all") {
      clauses.push("category = ?");
      params.push(category);
    }
    if (scale && !Number.isNaN(scale)) {
      clauses.push("scale_mm = ?");
      params.push(scale);
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT * FROM miniatures ${where} ORDER BY featured DESC, id ASC`,
      params
    );
    res.json(rows.map((r) => ({ ...r, featured: Boolean(r.featured) })));
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post("/api/miniatures", requireAdmin, async (req, res) => {
  try {
    const m = req.body as CreateMiniatureInput;
    if (!m.slug || !m.name_uk || !m.name_en || !m.stl_url) {
      res.status(400).json({ error: "Missing required fields: slug, name_uk, name_en, stl_url" });
      return;
    }
    const [result] = await pool.query<mysql.ResultSetHeader>(
      `INSERT INTO miniatures (slug, name_uk, name_en, desc_uk, desc_en, category, scale_mm, price_uah, price_usd, stl_url, default_school, front_yaw_deg, featured)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        m.slug.trim(),
        m.name_uk.trim(),
        m.name_en.trim(),
        m.desc_uk || m.name_uk,
        m.desc_en || m.name_en,
        m.category || "heroes",
        Number(m.scale_mm || 32),
        Number(m.price_uah || 350),
        Number(m.price_usd || 14),
        m.stl_url.trim(),
        m.default_school || "none",
        typeof m.front_yaw_deg === "number" ? m.front_yaw_deg : 0,
        m.featured ? 1 : 0,
      ]
    );
    res.status(201).json({ id: result.insertId, ...m });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.put("/api/miniatures/:id", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const m = req.body as Partial<CreateMiniatureInput>;
    await pool.query(
      `UPDATE miniatures SET
         name_uk = COALESCE(?, name_uk),
         name_en = COALESCE(?, name_en),
         desc_uk = COALESCE(?, desc_uk),
         desc_en = COALESCE(?, desc_en),
         category = COALESCE(?, category),
         price_uah = COALESCE(?, price_uah),
         price_usd = COALESCE(?, price_usd),
         scale_mm = COALESCE(?, scale_mm),
         stl_url = COALESCE(?, stl_url),
         default_school = COALESCE(?, default_school),
         front_yaw_deg = COALESCE(?, front_yaw_deg),
         featured = COALESCE(?, featured)
       WHERE id = ?`,
      [
        m.name_uk ?? null,
        m.name_en ?? null,
        m.desc_uk ?? null,
        m.desc_en ?? null,
        m.category ?? null,
        m.price_uah ?? null,
        m.price_usd ?? null,
        m.scale_mm ?? null,
        m.stl_url ?? null,
        m.default_school ?? null,
        typeof m.front_yaw_deg === "number" ? m.front_yaw_deg : null,
        typeof m.featured === "boolean" ? (m.featured ? 1 : 0) : null,
        id,
      ]
    );
    res.json({ updated: true, id });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.delete("/api/miniatures/:id", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    await pool.query("DELETE FROM miniatures WHERE id = ?", [id]);
    res.json({ deleted: true, id });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

/* ---------------- ORDERS & ADMIN STATS ---------------- */
app.get("/api/admin/stats", requireAdmin, async (_req, res) => {
  try {
    const [orderRows] = await pool.query<mysql.RowDataPacket[]>("SELECT status, total_uah, total_usd FROM orders");
    const [miniCountRows] = await pool.query<mysql.RowDataPacket[]>("SELECT COUNT(*) AS cnt FROM miniatures");
    const [userCountRows] = await pool.query<mysql.RowDataPacket[]>("SELECT COUNT(*) AS cnt FROM users");

    const statusBreakdown: Record<OrderStatus, number> = {
      new: 0,
      printing: 0,
      cured: 0,
      shipped: 0,
      completed: 0,
    };
    let totalRevenueUah = 0;
    let totalRevenueUsd = 0;
    for (const r of orderRows) {
      const st = VALID_STATUSES.includes(r.status) ? (r.status as OrderStatus) : "new";
      statusBreakdown[st] += 1;
      totalRevenueUah += Number(r.total_uah || 0);
      totalRevenueUsd += Number(r.total_usd || 0);
    }

    const stats: AdminStats = {
      totalOrders: orderRows.length,
      activeOrders: orderRows.length - statusBreakdown.completed,
      totalRevenueUah,
      totalRevenueUsd,
      catalogCount: Number(miniCountRows[0]?.cnt ?? 0),
      userCount: Number(userCountRows[0]?.cnt ?? 0),
      statusBreakdown,
    };
    res.json(stats);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get("/api/orders", requireAdmin, async (_req, res) => {
  try {
    const [rows] = await pool.query<mysql.RowDataPacket[]>("SELECT * FROM orders ORDER BY id DESC LIMIT 100");
    res.json(rows.map(parseOrderRow));
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get("/api/orders/mine", requireAuth, async (req, res) => {
  try {
    const u = req.user!;
    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      "SELECT * FROM orders WHERE user_id = ? OR customer_email = ? ORDER BY id DESC LIMIT 50",
      [u.id, u.email]
    );
    res.json(rows.map(parseOrderRow));
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.patch("/api/orders/:id/status", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { status } = req.body as { status?: OrderStatus };
    if (!status || !VALID_STATUSES.includes(status)) {
      res.status(400).json({ error: `Invalid status. Allowed: ${VALID_STATUSES.join(", ")}` });
      return;
    }
    await pool.query("UPDATE orders SET status = ? WHERE id = ?", [status, id]);
    res.json({ updated: true, id, status });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post("/api/orders", optionalAuth, async (req, res) => {
  try {
    const order = req.body as OrderRequest;
    const hasItems = Array.isArray(order.items) && order.items.length > 0;
    const firstItem = hasItems ? order.items![0] : null;
    const titleSummary = hasItems
      ? order.items!.length === 1
        ? firstItem!.miniatureTitle
        : `${firstItem!.miniatureTitle} (+${order.items!.length - 1})`
      : order.miniatureTitle?.trim() || "";

    if (!order.customerName?.trim() || !order.customerEmail?.includes("@") || !titleSummary) {
      res.status(400).json({ error: "Invalid order payload: customerName, valid customerEmail, and cart items required." });
      return;
    }

    const totalUah = hasItems
      ? order.items!.reduce((sum, it) => sum + Number(it.unitPriceUah) * Number(it.quantity), 0)
      : Number(order.totalUah || 360);
    const totalUsd = hasItems
      ? order.items!.reduce((sum, it) => sum + Number(it.unitPriceUsd) * Number(it.quantity), 0)
      : Number(order.totalUsd || 14);

    const normalizedItems: OrderLineItem[] = hasItems
      ? order.items!
      : [
          {
            miniatureSlug: order.miniatureSlug || "custom",
            miniatureTitle: titleSummary,
            scaleMm: order.scaleMm || 32,
            resinType: order.resinType || "grey_8k",
            magicSchool: order.magicSchool || "none",
            quantity: 1,
            unitPriceUah: totalUah,
            unitPriceUsd: totalUsd,
            characterSummary: order.characterSummary,
          },
        ];

    const [result] = await pool.query<mysql.ResultSetHeader>(
      `INSERT INTO orders
         (user_id, customer_name, customer_email, customer_phone, delivery_method, payment_method, status,
          miniature_slug, miniature_title, scale_mm, resin_type, magic_school, notes, character_summary, items_json,
          total_uah, total_usd, email_sent)
       VALUES (?, ?, ?, ?, ?, ?, 'new', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        req.user?.id ?? null,
        order.customerName.trim(),
        order.customerEmail.trim(),
        order.customerPhone?.trim() || null,
        order.deliveryMethod || "nova_poshta",
        order.paymentMethod || "cod",
        firstItem?.miniatureSlug || order.miniatureSlug || "custom",
        titleSummary,
        Number(firstItem?.scaleMm || order.scaleMm || 32),
        firstItem?.resinType || order.resinType || "grey_8k",
        firstItem?.magicSchool || order.magicSchool || "none",
        order.notes ?? null,
        firstItem?.characterSummary || order.characterSummary || null,
        JSON.stringify(normalizedItems),
        totalUah,
        totalUsd,
      ]
    );

    const orderId = result.insertId;
    const emailSent = await sendOrderEmail(orderId, {
      ...order,
      items: normalizedItems,
      totalUah,
      totalUsd,
      miniatureTitle: titleSummary,
    });
    if (emailSent) {
      await pool.query("UPDATE orders SET email_sent = 1 WHERE id = ?", [orderId]);
    }

    res.status(201).json({ id: orderId, emailSent });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post("/api/generate-3d", async (req, res) => {
  try {
    const result = await generateOrMatch3D(req.body);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

initDatabase()
  .then(() => {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`ForgeMini API running on http://0.0.0.0:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Database initialization failed:", err);
    process.exit(1);
  });
