import { Pool } from "pg";
import type { CreateMiniatureInput } from "@forgemini/shared";
import { hashPassword } from "./auth.js";

export const pool = new Pool({
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || "forgemini",
  user: process.env.DB_USER || "forgemini",
  password: process.env.DB_PASSWORD || "forgemini_pass",
  max: 10,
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
      id SERIAL PRIMARY KEY,
      email VARCHAR(160) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      name VARCHAR(160) NOT NULL,
      role VARCHAR(20) NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS miniatures (
      id SERIAL PRIMARY KEY,
      slug VARCHAR(100) NOT NULL UNIQUE,
      name_uk VARCHAR(160) NOT NULL,
      name_en VARCHAR(160) NOT NULL,
      desc_uk TEXT NOT NULL,
      desc_en TEXT NOT NULL,
      category VARCHAR(20) NOT NULL DEFAULT 'heroes' CHECK (category IN ('heroes', 'mages', 'monsters')),
      scale_mm INT NOT NULL DEFAULT 32,
      price_uah INT NOT NULL DEFAULT 340,
      price_usd INT NOT NULL DEFAULT 14,
      stl_url VARCHAR(255) NOT NULL,
      default_school VARCHAR(40) NOT NULL DEFAULT 'none',
      front_yaw_deg INT NOT NULL DEFAULT 0,
      featured BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      user_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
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
      items_json JSONB NULL,
      total_uah INT NOT NULL,
      total_usd INT NOT NULL,
      email_sent BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  const adminEmail = (process.env.ADMIN_EMAIL || "admin@forgemini.local").trim().toLowerCase();
  const envAdminPass = process.env.ADMIN_PASSWORD?.trim() || "";
  const effectiveAdminPass = envAdminPass && !envAdminPass.startsWith("change_me_") ? envAdminPass : "";

  const userCountRes = await pool.query<{ cnt: string }>("SELECT COUNT(*) AS cnt FROM users");
  if (Number(userCountRes.rows[0]?.cnt ?? 0) === 0) {
    await pool.query(
      "INSERT INTO users (email, password_hash, name, role) VALUES ($1, $2, $3, $4)",
      [adminEmail, hashPassword(effectiveAdminPass || "ForgeAdmin2026!"), "Майстер Кузні", "admin"]
    );
    await pool.query(
      "INSERT INTO users (email, password_hash, name, role) VALUES ($1, $2, $3, $4)",
      ["hero@forgemini.local", hashPassword("HeroPass2026!"), "Олександр Гравець", "customer"]
    );
  } else if (effectiveAdminPass) {
    await pool.query(
      `UPDATE users SET email = $1, password_hash = $2
       WHERE id = (SELECT id FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1)`,
      [adminEmail, hashPassword(effectiveAdminPass)]
    );
  }

  // Safely remove deprecated built-in models while preserving custom /api/uploads/ items
  const activeStlUrls = SEED_MINIATURES.map((m) => m.stl_url);
  await pool.query(
    `DELETE FROM miniatures WHERE stl_url LIKE '/models/%' AND NOT (stl_url = ANY($1::text[]))`,
    [activeStlUrls]
  );

  for (const m of SEED_MINIATURES) {
    await pool.query(
      `INSERT INTO miniatures
         (slug, name_uk, name_en, desc_uk, desc_en, category, scale_mm, price_uah, price_usd, stl_url, default_school, front_yaw_deg, featured)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       ON CONFLICT (slug) DO UPDATE SET
         name_uk = EXCLUDED.name_uk,
         name_en = EXCLUDED.name_en,
         desc_uk = EXCLUDED.desc_uk,
         desc_en = EXCLUDED.desc_en,
         category = EXCLUDED.category,
         scale_mm = EXCLUDED.scale_mm,
         price_uah = EXCLUDED.price_uah,
         price_usd = EXCLUDED.price_usd,
         stl_url = EXCLUDED.stl_url,
         default_school = EXCLUDED.default_school,
         front_yaw_deg = EXCLUDED.front_yaw_deg,
         featured = EXCLUDED.featured`,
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
        Boolean(m.featured),
      ]
    );
  }
}
