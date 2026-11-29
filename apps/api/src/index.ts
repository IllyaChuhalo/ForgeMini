import fs from "node:fs";
import path from "node:path";
import Fastify from "fastify";
import cors from "@fastify/cors";
import type {
  AdminStats,
  AuthUser,
  CreateMiniatureInput,
  Generate3DRequest,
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

const PORT = Number(process.env.PORT || 4000);
const VALID_STATUSES: OrderStatus[] = ["new", "printing", "cured", "shipped", "completed"];
const UPLOADS_DIR = process.env.UPLOADS_DIR || "/app/uploads";
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const app = Fastify({
  logger: false,
  bodyLimit: 84 * 1024 * 1024, // up to ~80MB raw .stl uploads
});

await app.register(cors, { origin: true });

// Raw binary parser for .STL uploads
for (const mime of ["application/octet-stream", "model/stl", "application/sla", "application/vnd.ms-pki.stl"]) {
  app.addContentTypeParser(mime, { parseAs: "buffer" }, (_req, body, done) => {
    done(null, body);
  });
}

function parseOrderRow(r: Record<string, unknown>) {
  let parsedItems: OrderLineItem[] = [];
  if (Array.isArray(r.items_json)) {
    parsedItems = r.items_json as OrderLineItem[];
  } else if (typeof r.items_json === "string" && r.items_json.trim()) {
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
        characterSummary: (r.character_summary as string | null) ?? undefined,
      },
    ];
  }
  const st = String(r.status || "new") as OrderStatus;
  return {
    ...r,
    status: VALID_STATUSES.includes(st) ? st : "new",
    delivery_method: r.delivery_method || "nova_poshta",
    payment_method: r.payment_method || "cod",
    items_json: parsedItems,
    email_sent: Boolean(r.email_sent),
  };
}

/* ---------------- HEALTH ---------------- */
app.get("/api/health", async (_req, reply) => {
  try {
    await pool.query("SELECT 1");
    return { status: "ok", db: "connected" };
  } catch (err) {
    return reply.code(500).send({ status: "error", db: String(err) });
  }
});

/* ---------------- AUTH ---------------- */
app.post<{ Body: { name?: string; email?: string; password?: string } }>("/api/auth/register", async (req, reply) => {
  try {
    const { name, email, password } = req.body || {};
    const cleanName = name?.trim() || "";
    const cleanEmail = email?.trim().toLowerCase() || "";
    if (cleanName.length < 2) {
      return reply.code(400).send({ error: "Name must be at least 2 characters" });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return reply.code(400).send({ error: "Valid email is required" });
    }
    if (!password || password.length < 6) {
      return reply.code(400).send({ error: "Password must be at least 6 characters" });
    }

    const existing = await pool.query("SELECT id FROM users WHERE email = $1", [cleanEmail]);
    if (existing.rows.length > 0) {
      return reply.code(409).send({ error: "Email is already registered" });
    }

    const inserted = await pool.query<{ id: number }>(
      "INSERT INTO users (email, password_hash, name, role) VALUES ($1, $2, $3, 'customer') RETURNING id",
      [cleanEmail, hashPassword(password), cleanName]
    );
    const user: AuthUser = { id: inserted.rows[0].id, email: cleanEmail, name: cleanName, role: "customer" };
    return reply.code(201).send({ token: signToken(user), user });
  } catch (err) {
    return reply.code(500).send({ error: String(err) });
  }
});

app.post<{ Body: { email?: string; password?: string } }>("/api/auth/login", async (req, reply) => {
  try {
    const { email, password } = req.body || {};
    const cleanEmail = email?.trim().toLowerCase() || "";
    if (!cleanEmail || !password) {
      return reply.code(400).send({ error: "Email and password required" });
    }
    const { rows } = await pool.query(
      "SELECT id, email, password_hash, name, role FROM users WHERE email = $1 LIMIT 1",
      [cleanEmail]
    );
    const row = rows[0];
    if (!row || !verifyPassword(password, String(row.password_hash))) {
      return reply.code(401).send({ error: "Invalid email or password" });
    }
    const user: AuthUser = {
      id: Number(row.id),
      email: String(row.email),
      name: String(row.name),
      role: row.role === "admin" ? "admin" : "customer",
    };
    return { token: signToken(user), user };
  } catch (err) {
    return reply.code(500).send({ error: String(err) });
  }
});

app.get("/api/auth/me", { preHandler: requireAuth }, async (req) => {
  return { user: req.user };
});

/* ---------------- STL UPLOADS ---------------- */
app.post("/api/uploads/stl", { preHandler: requireAdmin }, async (req, reply) => {
  try {
    const buf = req.body as Buffer;
    if (!Buffer.isBuffer(buf) || buf.length < 84) {
      return reply.code(400).send({ error: "Invalid or empty .stl payload (min 84 bytes)" });
    }
    const rawName = String(req.headers["x-filename"] || "model.stl").replace(/\.stl$/i, "");
    const safeSlug =
      rawName
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 64) || "model";
    const fileName = `${Date.now()}_${safeSlug}.stl`;
    fs.writeFileSync(path.join(UPLOADS_DIR, fileName), buf);
    return reply.code(201).send({
      url: `/api/uploads/${fileName}`,
      filename: fileName,
      sizeBytes: buf.length,
    });
  } catch (err) {
    return reply.code(500).send({ error: String(err) });
  }
});

app.get<{ Params: { filename: string } }>("/api/uploads/:filename", async (req, reply) => {
  const filename = String(req.params.filename || "");
  if (!/^[a-zA-Z0-9._-]+\.stl$/i.test(filename)) {
    return reply.code(400).send({ error: "Invalid filename" });
  }
  const fullPath = path.join(UPLOADS_DIR, filename);
  if (!fs.existsSync(fullPath)) {
    return reply.code(404).send({ error: "File not found" });
  }
  reply.header("Content-Type", "model/stl");
  reply.header("Cache-Control", "public, max-age=604800, immutable");
  return reply.send(fs.createReadStream(fullPath));
});

/* ---------------- MINIATURES ---------------- */
app.get<{ Querystring: { category?: string; scale?: string } }>("/api/miniatures", async (req, reply) => {
  try {
    const category = req.query.category;
    const scale = req.query.scale ? Number(req.query.scale) : undefined;
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (category && category !== "all") {
      params.push(category);
      clauses.push(`category = $${params.length}`);
    }
    if (scale && !Number.isNaN(scale)) {
      params.push(scale);
      clauses.push(`scale_mm = $${params.length}`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const { rows } = await pool.query(
      `SELECT * FROM miniatures ${where} ORDER BY featured DESC, id ASC`,
      params
    );
    return rows.map((r) => ({ ...r, featured: Boolean(r.featured) }));
  } catch (err) {
    return reply.code(500).send({ error: String(err) });
  }
});

app.post<{ Body: CreateMiniatureInput }>("/api/miniatures", { preHandler: requireAdmin }, async (req, reply) => {
  try {
    const m = req.body;
    if (!m?.slug || !m.name_uk || !m.name_en || !m.stl_url) {
      return reply.code(400).send({ error: "Missing required fields: slug, name_uk, name_en, stl_url" });
    }
    const inserted = await pool.query<{ id: number }>(
      `INSERT INTO miniatures
         (slug, name_uk, name_en, desc_uk, desc_en, category, scale_mm, price_uah, price_usd, stl_url, default_school, front_yaw_deg, featured)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING id`,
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
        Boolean(m.featured),
      ]
    );
    return reply.code(201).send({ id: inserted.rows[0].id, ...m });
  } catch (err) {
    return reply.code(500).send({ error: String(err) });
  }
});

app.put<{ Params: { id: string }; Body: Partial<CreateMiniatureInput> }>(
  "/api/miniatures/:id",
  { preHandler: requireAdmin },
  async (req, reply) => {
    try {
      const id = Number(req.params.id);
      const m = req.body || {};
      await pool.query(
        `UPDATE miniatures SET
           name_uk = COALESCE($1, name_uk),
           name_en = COALESCE($2, name_en),
           desc_uk = COALESCE($3, desc_uk),
           desc_en = COALESCE($4, desc_en),
           category = COALESCE($5, category),
           price_uah = COALESCE($6, price_uah),
           price_usd = COALESCE($7, price_usd),
           scale_mm = COALESCE($8, scale_mm),
           stl_url = COALESCE($9, stl_url),
           default_school = COALESCE($10, default_school),
           front_yaw_deg = COALESCE($11, front_yaw_deg),
           featured = COALESCE($12, featured)
         WHERE id = $13`,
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
          typeof m.featured === "boolean" ? m.featured : null,
          id,
        ]
      );
      return { updated: true, id };
    } catch (err) {
      return reply.code(500).send({ error: String(err) });
    }
  }
);

app.delete<{ Params: { id: string } }>("/api/miniatures/:id", { preHandler: requireAdmin }, async (req, reply) => {
  try {
    const id = Number(req.params.id);
    await pool.query("DELETE FROM miniatures WHERE id = $1", [id]);
    return { deleted: true, id };
  } catch (err) {
    return reply.code(500).send({ error: String(err) });
  }
});

/* ---------------- ORDERS & ADMIN STATS ---------------- */
app.get("/api/admin/stats", { preHandler: requireAdmin }, async (_req, reply) => {
  try {
    const [ordersRes, miniCountRes, userCountRes] = await Promise.all([
      pool.query("SELECT status, total_uah, total_usd FROM orders"),
      pool.query<{ cnt: string }>("SELECT COUNT(*) AS cnt FROM miniatures"),
      pool.query<{ cnt: string }>("SELECT COUNT(*) AS cnt FROM users"),
    ]);

    const statusBreakdown: Record<OrderStatus, number> = {
      new: 0,
      printing: 0,
      cured: 0,
      shipped: 0,
      completed: 0,
    };
    let totalRevenueUah = 0;
    let totalRevenueUsd = 0;
    for (const r of ordersRes.rows) {
      const st = VALID_STATUSES.includes(r.status) ? (r.status as OrderStatus) : "new";
      statusBreakdown[st] += 1;
      totalRevenueUah += Number(r.total_uah || 0);
      totalRevenueUsd += Number(r.total_usd || 0);
    }

    const stats: AdminStats = {
      totalOrders: ordersRes.rows.length,
      activeOrders: ordersRes.rows.length - statusBreakdown.completed,
      totalRevenueUah,
      totalRevenueUsd,
      catalogCount: Number(miniCountRes.rows[0]?.cnt ?? 0),
      userCount: Number(userCountRes.rows[0]?.cnt ?? 0),
      statusBreakdown,
    };
    return stats;
  } catch (err) {
    return reply.code(500).send({ error: String(err) });
  }
});

app.get("/api/orders", { preHandler: requireAdmin }, async (_req, reply) => {
  try {
    const { rows } = await pool.query("SELECT * FROM orders ORDER BY id DESC LIMIT 100");
    return rows.map(parseOrderRow);
  } catch (err) {
    return reply.code(500).send({ error: String(err) });
  }
});

app.get("/api/orders/mine", { preHandler: requireAuth }, async (req, reply) => {
  try {
    const u = req.user!;
    const { rows } = await pool.query(
      "SELECT * FROM orders WHERE user_id = $1 OR customer_email = $2 ORDER BY id DESC LIMIT 50",
      [u.id, u.email]
    );
    return rows.map(parseOrderRow);
  } catch (err) {
    return reply.code(500).send({ error: String(err) });
  }
});

app.patch<{ Params: { id: string }; Body: { status?: OrderStatus } }>(
  "/api/orders/:id/status",
  { preHandler: requireAdmin },
  async (req, reply) => {
    try {
      const id = Number(req.params.id);
      const { status } = req.body || {};
      if (!status || !VALID_STATUSES.includes(status)) {
        return reply.code(400).send({ error: `Invalid status. Allowed: ${VALID_STATUSES.join(", ")}` });
      }
      await pool.query("UPDATE orders SET status = $1 WHERE id = $2", [status, id]);
      return { updated: true, id, status };
    } catch (err) {
      return reply.code(500).send({ error: String(err) });
    }
  }
);

app.post<{ Body: OrderRequest }>("/api/orders", { preHandler: optionalAuth }, async (req, reply) => {
  try {
    const order = req.body;
    const hasItems = Array.isArray(order?.items) && order.items.length > 0;
    const firstItem = hasItems ? order.items![0] : null;
    const titleSummary = hasItems
      ? order.items!.length === 1
        ? firstItem!.miniatureTitle
        : `${firstItem!.miniatureTitle} (+${order.items!.length - 1})`
      : order?.miniatureTitle?.trim() || "";

    if (!order?.customerName?.trim() || !order.customerEmail?.includes("@") || !titleSummary) {
      return reply
        .code(400)
        .send({ error: "Invalid order payload: customerName, valid customerEmail, and cart items required." });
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

    const inserted = await pool.query<{ id: number }>(
      `INSERT INTO orders
         (user_id, customer_name, customer_email, customer_phone, delivery_method, payment_method, status,
          miniature_slug, miniature_title, scale_mm, resin_type, magic_school, notes, character_summary, items_json,
          total_uah, total_usd, email_sent)
       VALUES ($1, $2, $3, $4, $5, $6, 'new', $7, $8, $9, $10, $11, $12, $13, $14::jsonb, $15, $16, FALSE)
       RETURNING id`,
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

    const orderId = inserted.rows[0].id;
    const emailSent = await sendOrderEmail(orderId, {
      ...order,
      items: normalizedItems,
      totalUah,
      totalUsd,
      miniatureTitle: titleSummary,
    });
    if (emailSent) {
      await pool.query("UPDATE orders SET email_sent = TRUE WHERE id = $1", [orderId]);
    }

    return reply.code(201).send({ id: orderId, emailSent });
  } catch (err) {
    return reply.code(500).send({ error: String(err) });
  }
});

app.post<{ Body: Generate3DRequest }>("/api/generate-3d", async (req, reply) => {
  try {
    const result = await generateOrMatch3D(req.body);
    return result;
  } catch (err) {
    return reply.code(500).send({ error: String(err) });
  }
});

initDatabase()
  .then(() => app.listen({ port: PORT, host: "0.0.0.0" }))
  .then(() => {
    console.log(`ForgeMini Fastify API running on http://0.0.0.0:${PORT}`);
  })
  .catch((err) => {
    console.error("API startup failed:", err);
    process.exit(1);
  });
