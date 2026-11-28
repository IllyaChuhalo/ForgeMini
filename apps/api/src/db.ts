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
    name_uk: "Паладин Клятви",
    name_en: "Oathsworn Paladin",
    desc_uk: "Броньований лицар із мечем і геральдичним щитом на ступінчастій підставці.",
    desc_en: "Plate-armored knight wielding a longsword and crested heater shield.",
    category: "heroes",
    scale_mm: 32,
    price_uah: 360,
    price_usd: 14,
    stl_url: "/models/01_oathsworn_paladin.stl",
    default_school: "abjuration",
    featured: true,
  },
  {
    slug: "crimson-templar",
    name_uk: "Багряний Храмовник",
    name_en: "Crimson Templar",
    desc_uk: "Паладин Ордену в стійці з дворучним клеймором і плащем.",
    desc_en: "Templar champion poised with a heavy two-handed greatsword and cloak.",
    category: "heroes",
    scale_mm: 32,
    price_uah: 380,
    price_usd: 15,
    stl_url: "/models/02_crimson_templar.stl",
    default_school: "evocation",
    featured: false,
  },
  {
    slug: "ironclad-warden",
    name_uk: "Залізний Вартовий",
    name_en: "Ironclad Warden",
    desc_uk: "Захисник передової за баштовим щитом у глухій обороні.",
    desc_en: "Frontline bastion defender braced behind a rectangular tower shield.",
    category: "heroes",
    scale_mm: 32,
    price_uah: 350,
    price_usd: 13,
    stl_url: "/models/03_ironclad_warden.stl",
    default_school: "abjuration",
    featured: false,
  },
  {
    slug: "berserker-chieftain",
    name_uk: "Вождь-Берсерк",
    name_en: "Berserker Chieftain",
    desc_uk: "Могутній північний воїн із дворучною бойовою сокирою та рогатим шоломом.",
    desc_en: "Fierce northern warlord armed with a massive two-handed battleaxe.",
    category: "heroes",
    scale_mm: 32,
    price_uah: 390,
    price_usd: 15,
    stl_url: "/models/04_berserker_chieftain.stl",
    default_school: "transmutation",
    featured: false,
  },
  {
    slug: "shieldmaiden-raider",
    name_uk: "Воїтелька Скель",
    name_en: "Shieldmaiden Raider",
    desc_uk: "Стрімка воїтелька в діагональному випаді з сокирою й круглим щитом.",
    desc_en: "Dynamic shieldmaiden captured mid-slash with handaxe and round shield.",
    category: "heroes",
    scale_mm: 32,
    price_uah: 350,
    price_usd: 13,
    stl_url: "/models/05_shieldmaiden_raider.stl",
    default_school: "none",
    featured: false,
  },
  {
    slug: "archmage-of-embers",
    name_uk: "Арканіст Вогню",
    name_en: "Archmage of Embers",
    desc_uk: "Майстер рун із довгим посохом та розкритим гримуаром заклять.",
    desc_en: "Arcane master channeling spells from a rune staff and open grimoire.",
    category: "mages",
    scale_mm: 32,
    price_uah: 340,
    price_usd: 12,
    stl_url: "/models/06_archmage_embers.stl",
    default_school: "evocation",
    featured: true,
  },
  {
    slug: "astral-spellweaver",
    name_uk: "Астральний Чародій",
    name_en: "Astral Spellweaver",
    desc_uk: "Маг-віщун із жезлом та закритим томом таємниць на поясі.",
    desc_en: "Diviner caster aiming an arcane wand while clutching a sealed spellbook.",
    category: "mages",
    scale_mm: 32,
    price_uah: 330,
    price_usd: 12,
    stl_url: "/models/07_astral_spellweaver.stl",
    default_school: "divination",
    featured: false,
  },
  {
    slug: "shadowblade-rogue",
    name_uk: "Тіньовий Асасин",
    name_en: "Shadowblade Assassin",
    desc_uk: "Розбійник у капюшоні з парними кинджалами для раптової атаки.",
    desc_en: "Hooded infiltrator dual-wielding twin daggers in combat crouch.",
    category: "heroes",
    scale_mm: 28,
    price_uah: 320,
    price_usd: 12,
    stl_url: "/models/08_shadowblade_rogue.stl",
    default_school: "illusion",
    featured: false,
  },
  {
    slug: "twilight-ranger",
    name_uk: "Сутінковий Слідопит",
    name_en: "Twilight Ranger",
    desc_uk: "Влучний розвідник із важким дворучним арбалетом на позиції.",
    desc_en: "Precision scout aiming a heavy two-handed crossbow from ambush.",
    category: "heroes",
    scale_mm: 28,
    price_uah: 340,
    price_usd: 12,
    stl_url: "/models/09_twilight_ranger.stl",
    default_school: "conjuration",
    featured: false,
  },
  {
    slug: "risen-death-knight",
    name_uk: "Лицар Смерті",
    name_en: "Risen Death Knight",
    desc_uk: "Проклятий воїн-скелет із зазубреним клинком та масивним щитом склепу.",
    desc_en: "Undead champion bearing a notched bone blade and ancient crypt shield.",
    category: "monsters",
    scale_mm: 32,
    price_uah: 410,
    price_usd: 16,
    stl_url: "/models/10_risen_death_knight.stl",
    default_school: "necromancy",
    featured: true,
  },
  {
    slug: "bone-lich-necromancer",
    name_uk: "Кістяний Ліч",
    name_en: "Bone Lich Necromancer",
    desc_uk: "Володар нежиті у мантії та капелюсі з черепним посохом.",
    desc_en: "Dread sovereign of undeath channeling dark power through a skull staff.",
    category: "mages",
    scale_mm: 32,
    price_uah: 420,
    price_usd: 16,
    stl_url: "/models/11_bone_lich.stl",
    default_school: "necromancy",
    featured: false,
  },
  {
    slug: "crypt-stalker",
    name_uk: "Мисливець Склепу",
    name_en: "Crypt Stalker",
    desc_uk: "Безшумний скелет-стрілець у плащі з кістяним арбалетом.",
    desc_en: "Cloaked skeletal marksman stalking dungeon corridors with a bone crossbow.",
    category: "monsters",
    scale_mm: 28,
    price_uah: 310,
    price_usd: 11,
    stl_url: "/models/12_crypt_stalker.stl",
    default_school: "necromancy",
    featured: false,
  },
  {
    slug: "tomb-ravager",
    name_uk: "Громила Катакомб",
    name_en: "Tomb Ravager",
    desc_uk: "Агресивний кістяний берсерк із важкою сікачем-сокирою.",
    desc_en: "Relentless skeletal brute swinging a jagged crypt cleaver axe.",
    category: "monsters",
    scale_mm: 28,
    price_uah: 290,
    price_usd: 11,
    stl_url: "/models/13_tomb_ravager.stl",
    default_school: "necromancy",
    featured: false,
  },
  {
    slug: "dragonvault-chest",
    name_uk: "Скриня Скарбів Боса",
    name_en: "Dragonvault Treasure Chest",
    desc_uk: "Деталізований настільний об'єкт (мімік або скарбниця) на базі 34 мм.",
    desc_en: "Ornate tabletop dungeon centerpiece for treasure vaults or mimic encounters.",
    category: "monsters",
    scale_mm: 75,
    price_uah: 580,
    price_usd: 22,
    stl_url: "/models/14_dragonvault_chest.stl",
    default_school: "enchantment",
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

  const [rows] = await pool.query<mysql.RowDataPacket[]>("SELECT COUNT(*) AS cnt FROM miniatures");
  if (Number(rows[0]?.cnt ?? 0) === 0) {
    for (const m of SEED_MINIATURES) {
      await pool.query(
        `INSERT INTO miniatures (slug, name_uk, name_en, desc_uk, desc_en, category, scale_mm, price_uah, price_usd, stl_url, default_school, featured)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
          m.featured ? 1 : 0,
        ]
      );
    }
  }
}
