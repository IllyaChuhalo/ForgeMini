import mysql from "mysql2/promise";
import type { CreateMiniatureInput } from "@forgemini/shared";
import { hashPassword } from "./auth.js";

export const pool = mysql.createPool({
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 3306),
  database: process.env.DB_NAME || "forgemini",
  user: process.env.DB_USER || "forgemini",
  password: process.env.DB_PASSWORD || "forgemini_pass",
  waitForConnections: true,
  connectionLimit: 10,
});

const SEED_MINIATURES: CreateMiniatureInput[] = [
  {
    slug: "oathsworn-paladin",
    name_uk: "Паладин Рогатого Шолома",
    name_en: "Horned Helm Paladin",
    desc_uk: "Деталізований паладин у латах із високим щитом та бойовим списом (MZ4250).",
    desc_en: "Plate-armored paladin in horned helm wielding tower shield and spear (MZ4250).",
    category: "heroes",
    scale_mm: 32,
    price_uah: 390,
    price_usd: 15,
    stl_url: "/models/01_mz_paladin.stl",
    default_school: "none",
    front_yaw_deg: 0,
    featured: true,
  },
  {
    slug: "greatsword-champion",
    name_uk: "Лицар Дворучного Меча",
    name_en: "Greatsword Champion",
    desc_uk: "Воїн у шоломі та листовому плащі з важким дворучним клеймором (MZ4250).",
    desc_en: "Helmed great-weapon fighter in flowing cloak armed with a claymore (MZ4250).",
    category: "heroes",
    scale_mm: 32,
    price_uah: 380,
    price_usd: 14,
    stl_url: "/models/02_mz_champion.stl",
    default_school: "none",
    front_yaw_deg: 0,
    featured: false,
  },
  {
    slug: "war-cleric",
    name_uk: "Клірик Війни з Молотом",
    name_en: "Hammer War Cleric",
    desc_uk: "Бойовий жрець у кольчузі зі святим бойовим молотом та щитом (MZ4250).",
    desc_en: "Armored human war cleric in chainmail wielding a sacred warhammer (MZ4250).",
    category: "heroes",
    scale_mm: 32,
    price_uah: 360,
    price_usd: 14,
    stl_url: "/models/03_mz_cleric.stl",
    default_school: "none",
    front_yaw_deg: 0,
    featured: false,
  },
  {
    slug: "halforc-berserker",
    name_uk: "Напіворк-Берсерк у Люті",
    name_en: "Half-Orc Raging Berserker",
    desc_uk: "Могутній напіворк-варвар із величезною сокирою у бойовій люті (MZ4250).",
    desc_en: "Furious half-orc barbarian mid-charge with a heavy battleaxe (MZ4250).",
    category: "heroes",
    scale_mm: 32,
    price_uah: 410,
    price_usd: 16,
    stl_url: "/models/04_mz_berserker.stl",
    default_school: "none",
    front_yaw_deg: 0,
    featured: false,
  },
  {
    slug: "shadowblade-rogue",
    name_uk: "Тіньовий Асасин",
    name_en: "Shadowblade Rogue",
    desc_uk: "Спритний розбійник у плащі та капюшоні зі схованими клинками (MZ4250).",
    desc_en: "Cloaked human rogue poised for a stealth ambush with twin daggers (MZ4250).",
    category: "heroes",
    scale_mm: 28,
    price_uah: 340,
    price_usd: 13,
    stl_url: "/models/05_mz_rogue.stl",
    default_school: "none",
    front_yaw_deg: 0,
    featured: false,
  },
  {
    slug: "twilight-ranger",
    name_uk: "Слідопит Сутінків",
    name_en: "Twilight Woods Ranger",
    desc_uk: "Лісовий розвідник із луком, сагайдаком та плащем-накидкою (MZ4250).",
    desc_en: "Wilderness ranger equipped with longbow, quiver, and traveling cloak (MZ4250).",
    category: "heroes",
    scale_mm: 28,
    price_uah: 350,
    price_usd: 13,
    stl_url: "/models/06_mz_ranger.stl",
    default_school: "none",
    front_yaw_deg: 0,
    featured: false,
  },
  {
    slug: "tiefling-archmage",
    name_uk: "Тіфлінг-Архімаг",
    name_en: "Tiefling Archmage",
    desc_uk: "Маг-тіфлінг у розшитій мантії архімага з жезлом щупалець (MZ4250).",
    desc_en: "Tiefling wizard in ornate archmage robes holding an eldritch staff (MZ4250).",
    category: "mages",
    scale_mm: 32,
    price_uah: 420,
    price_usd: 16,
    stl_url: "/models/07_mz_archmage.stl",
    default_school: "none",
    front_yaw_deg: 0,
    featured: true,
  },
  {
    slug: "grimoire-wizard",
    name_uk: "Чарівник із Гримуаром",
    name_en: "Grimoire Sage Wizard",
    desc_uk: "Старший маг із розкритою книгою заклять та високим посохом (MZ4250).",
    desc_en: "Arcane scholar wizard reading spells from an open grimoire (MZ4250).",
    category: "mages",
    scale_mm: 32,
    price_uah: 370,
    price_usd: 14,
    stl_url: "/models/08_mz_wizard.stl",
    default_school: "none",
    front_yaw_deg: 0,
    featured: false,
  },
  {
    slug: "glaive-warlock",
    name_uk: "Сліпий Чаклун із Глефою",
    name_en: "Blind Glaive Warlock",
    desc_uk: "Таємничий ворлок пакту з проклятою глефою та пов'язкою на очах (MZ4250).",
    desc_en: "Blindfolded pact warlock wielding a cursed hexblade glaive (MZ4250).",
    category: "mages",
    scale_mm: 32,
    price_uah: 430,
    price_usd: 17,
    stl_url: "/models/09_mz_warlock.stl",
    default_school: "none",
    front_yaw_deg: 0,
    featured: false,
  },
  {
    slug: "chimera-boss",
    name_uk: "Крилата Химера (Бос)",
    name_en: "Winged Chimera Boss",
    desc_uk: "Триголовий монстр-бос із драконячими крилами, левом та козлом (MZ4250).",
    desc_en: "Tri-headed winged Chimera boss miniature ready for resin casting (MZ4250).",
    category: "monsters",
    scale_mm: 75,
    price_uah: 840,
    price_usd: 32,
    stl_url: "/models/10_mz_chimera.stl",
    default_school: "none",
    front_yaw_deg: 0,
    featured: true,
  },
  {
    slug: "death-tyrant-beholder",
    name_uk: "Тиран Смерті (Бехолдер)",
    name_en: "Death Tyrant Beholder Boss",
    desc_uk: "Летючий череп-бехолдер з масивним оком та роєм очних стебел (MZ4250).",
    desc_en: "Floating undead Beholder Death Tyrant with skull crown and eyestalks (MZ4250).",
    category: "monsters",
    scale_mm: 75,
    price_uah: 780,
    price_usd: 29,
    stl_url: "/models/11_mz_death_tyrant.stl",
    default_school: "none",
    front_yaw_deg: 0,
    featured: true,
  },
  {
    slug: "chain-devil",
    name_uk: "Ланцюговий Диявол Дев'яти Пекл",
    name_en: "Chain Devil Kyton",
    desc_uk: "Пекельний диявол, обплетений шипованими бойовими ланцюгами (MZ4250).",
    desc_en: "Fiendish Chain Devil wrapped in animated spiked iron chains (MZ4250).",
    category: "monsters",
    scale_mm: 32,
    price_uah: 490,
    price_usd: 19,
    stl_url: "/models/12_mz_chain_devil.stl",
    default_school: "none",
    front_yaw_deg: 0,
    featured: false,
  },
  {
    slug: "skeleton-minotaur",
    name_uk: "Скелет-Мінотавр Склепу",
    name_en: "Skeletal Minotaur",
    desc_uk: "Величезний нежитній мінотавр із кістяною сокирою катакомб (MZ4250).",
    desc_en: "Hulking undead skeletal minotaur wielding a massive dungeon cleaver (MZ4250).",
    category: "monsters",
    scale_mm: 32,
    price_uah: 520,
    price_usd: 20,
    stl_url: "/models/13_mz_skeleton_minotaur.stl",
    default_school: "none",
    front_yaw_deg: 0,
    featured: false,
  },
  {
    slug: "goblin-chief",
    name_uk: "Ватажок Гоблінів",
    name_en: "Goblin War Chief",
    desc_uk: "Хитрий ватажок гоблінської зграї з трофейним клинком та бронею (MZ4250).",
    desc_en: "Cunning goblin war chief leading the ambush in cobbled armor (MZ4250).",
    category: "monsters",
    scale_mm: 28,
    price_uah: 310,
    price_usd: 12,
    stl_url: "/models/14_mz_goblin_chief.stl",
    default_school: "none",
    front_yaw_deg: 0,
    featured: false,
  },
  {
    slug: "rakshasa-fiend",
    name_uk: "Ракшаса Повелитель Ілюзій",
    name_en: "Rakshasa Tiger Fiend",
    desc_uk: "Тигроголовий диявол-аристократ у розкішній мантії з вивернутими долонями (MZ4250).",
    desc_en: "Noble tiger-headed rakshasa fiend in ornate robes (MZ4250).",
    category: "monsters",
    scale_mm: 32,
    price_uah: 480,
    price_usd: 18,
    stl_url: "/models/15_mz_rakshasa.stl",
    default_school: "none",
    front_yaw_deg: 0,
    featured: false,
  },
];

async function ensureTableColumn(table: "orders" | "miniatures", columnName: string, alterClause: string): Promise<void> {
  const [rows] = await pool.query<mysql.RowDataPacket[]>(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, columnName]
  );
  if (rows.length === 0) {
    await pool.query(`ALTER TABLE ${table} ADD COLUMN ${alterClause}`);
  }
}

export async function initDatabase(): Promise<void> {
  for (let attempt = 1; attempt <= 20; attempt++) {
    try {
      await pool.query("SELECT 1");
      break;
    } catch (err) {
      if (attempt === 20) throw err;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      email VARCHAR(160) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      name VARCHAR(160) NOT NULL,
      role ENUM('customer', 'admin') NOT NULL DEFAULT 'customer',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS miniatures (
      id INT AUTO_INCREMENT PRIMARY KEY,
      slug VARCHAR(100) NOT NULL UNIQUE,
      name_uk VARCHAR(160) NOT NULL,
      name_en VARCHAR(160) NOT NULL,
      desc_uk TEXT NOT NULL,
      desc_en TEXT NOT NULL,
      category ENUM('heroes', 'mages', 'monsters') NOT NULL DEFAULT 'heroes',
      scale_mm INT NOT NULL DEFAULT 32,
      price_uah INT NOT NULL DEFAULT 340,
      price_usd INT NOT NULL DEFAULT 14,
      stl_url VARCHAR(255) NOT NULL,
      default_school VARCHAR(40) NOT NULL DEFAULT 'none',
      front_yaw_deg INT NOT NULL DEFAULT 180,
      featured TINYINT(1) NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await ensureTableColumn("miniatures", "front_yaw_deg", "front_yaw_deg INT NOT NULL DEFAULT 180 AFTER default_school");

  await pool.query(`
    CREATE TABLE IF NOT EXISTS orders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NULL,
      customer_name VARCHAR(160) NOT NULL,
      customer_email VARCHAR(160) NOT NULL,
      customer_phone VARCHAR(60) NULL,
      delivery_method VARCHAR(40) NOT NULL DEFAULT 'nova_poshta',
      payment_method VARCHAR(40) NOT NULL DEFAULT 'cod',
      status VARCHAR(30) NOT NULL DEFAULT 'new',
      miniature_slug VARCHAR(100) NOT NULL,
      miniature_title VARCHAR(180) NOT NULL,
      scale_mm INT NOT NULL DEFAULT 32,
      resin_type VARCHAR(40) NOT NULL DEFAULT 'grey_8k',
      magic_school VARCHAR(40) NOT NULL DEFAULT 'none',
      notes TEXT NULL,
      character_summary TEXT NULL,
      items_json TEXT NULL,
      total_uah INT NOT NULL,
      total_usd INT NOT NULL,
      email_sent TINYINT(1) NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await ensureTableColumn("orders", "user_id", "user_id INT NULL AFTER id");
  await ensureTableColumn("orders", "customer_phone", "customer_phone VARCHAR(60) NULL AFTER customer_email");
  await ensureTableColumn("orders", "delivery_method", "delivery_method VARCHAR(40) NOT NULL DEFAULT 'nova_poshta' AFTER customer_phone");
  await ensureTableColumn("orders", "payment_method", "payment_method VARCHAR(40) NOT NULL DEFAULT 'cod' AFTER delivery_method");
  await ensureTableColumn("orders", "status", "status VARCHAR(30) NOT NULL DEFAULT 'new' AFTER payment_method");
  await ensureTableColumn("orders", "items_json", "items_json TEXT NULL AFTER character_summary");

  const adminEmail = (process.env.ADMIN_EMAIL || "admin@forgemini.local").trim().toLowerCase();
  const envAdminPass = process.env.ADMIN_PASSWORD?.trim() || "";
  const effectiveAdminPass = envAdminPass && !envAdminPass.startsWith("change_me_") ? envAdminPass : "";

  const [userRows] = await pool.query<mysql.RowDataPacket[]>("SELECT COUNT(*) AS cnt FROM users");
  if (Number(userRows[0]?.cnt ?? 0) === 0) {
    await pool.query(
      "INSERT INTO users (email, password_hash, name, role) VALUES (?, ?, ?, ?)",
      [adminEmail, hashPassword(effectiveAdminPass || "ForgeAdmin2026!"), "Майстер Кузні", "admin"]
    );
    await pool.query(
      "INSERT INTO users (email, password_hash, name, role) VALUES (?, ?, ?, ?)",
      ["hero@forgemini.local", hashPassword("HeroPass2026!"), "Олександр Гравець", "customer"]
    );
  } else if (effectiveAdminPass) {
    await pool.query(
      "UPDATE users SET email = ?, password_hash = ? WHERE role = 'admin' LIMIT 1",
      [adminEmail, hashPassword(effectiveAdminPass)]
    );
  }

  // Safely remove deprecated built-in KayKit models (never touch custom /api/uploads/ items) and sync MZ4250 catalog
  const activeStlUrls = SEED_MINIATURES.map((m) => m.stl_url);
  const placeholders = activeStlUrls.map(() => "?").join(",");
  await pool.query(
    `DELETE FROM miniatures WHERE stl_url LIKE '/models/%' AND stl_url NOT IN (${placeholders})`,
    activeStlUrls
  );

  for (const m of SEED_MINIATURES) {
    await pool.query(
      `INSERT INTO miniatures (slug, name_uk, name_en, desc_uk, desc_en, category, scale_mm, price_uah, price_usd, stl_url, default_school, front_yaw_deg, featured)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         name_uk = VALUES(name_uk),
         name_en = VALUES(name_en),
         desc_uk = VALUES(desc_uk),
         desc_en = VALUES(desc_en),
         category = VALUES(category),
         scale_mm = VALUES(scale_mm),
         price_uah = VALUES(price_uah),
         price_usd = VALUES(price_usd),
         stl_url = VALUES(stl_url),
         default_school = VALUES(default_school),
         front_yaw_deg = VALUES(front_yaw_deg),
         featured = VALUES(featured)`,
      [
        m.slug,
        m.name_uk,
        m.name_en,
        m.desc_uk,
        m.desc_en,
        m.category,
        m.scale_mm,
        m.price_uah,
        m.price_usd,
        m.stl_url,
        m.default_school ?? "none",
        m.front_yaw_deg ?? 0,
        m.featured ? 1 : 0,
      ]
    );
  }
}
