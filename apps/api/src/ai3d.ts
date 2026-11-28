import type { Generate3DRequest, Generate3DResponse, MagicSchool } from "@forgemini/shared";

interface MatchRule {
  keywords: string[];
  slug: string;
  school: MagicSchool;
}

const MATCH_RULES: MatchRule[] = [
  { keywords: ["chimera", "dragon", "boss", "wyrm", "химера", "дракон"], slug: "chimera-boss", school: "none" },
  { keywords: ["beholder", "tyrant", "eye", "death", "бехолдер", "тиран"], slug: "death-tyrant-beholder", school: "none" },
  { keywords: ["rakshasa", "tiger", "illusion", "fiend", "ракшаса", "тигр"], slug: "rakshasa-fiend", school: "none" },
  { keywords: ["devil", "demon", "fiend", "chain", "диявол", "демон", "ланцюг"], slug: "chain-devil", school: "none" },
  { keywords: ["minotaur", "skeleton", "undead", "lich", "necrom", "скелет", "мінотавр", "ліч", "нежить"], slug: "skeleton-minotaur", school: "none" },
  { keywords: ["goblin", "gobbo", "гоблін"], slug: "goblin-chief", school: "none" },
  { keywords: ["tiefling", "archmage", "sorcerer", "tentacle", "архімаг", "тіфлінг"], slug: "tiefling-archmage", school: "none" },
  { keywords: ["wizard", "mage", "book", "spell", "чарівник", "маг", "книга"], slug: "grimoire-wizard", school: "none" },
  { keywords: ["warlock", "glaive", "hexblade", "чаклун", "глеф"], slug: "glaive-warlock", school: "none" },
  { keywords: ["cleric", "priest", "hammer", "клірик", "жрець", "молот"], slug: "war-cleric", school: "none" },
  { keywords: ["barbarian", "berserk", "half-orc", "halforc", "варвар", "берсерк", "орк"], slug: "halforc-berserker", school: "none" },
  { keywords: ["fighter", "champion", "greatsword", "воїн", "чемпіон", "дворуч"], slug: "greatsword-champion", school: "none" },
  { keywords: ["rogue", "assassin", "dagger", "thief", "асасин", "розбійник", "кинджал", "тінь"], slug: "shadowblade-rogue", school: "none" },
  { keywords: ["ranger", "bow", "archer", "слідопит", "лучник"], slug: "twilight-ranger", school: "none" },
  { keywords: ["paladin", "knight", "spear", "shield", "паладин", "лицар", "спис", "щит"], slug: "oathsworn-paladin", school: "none" },
];

const SLUG_TO_STL: Record<string, string> = {
  "oathsworn-paladin": "/models/01_mz_paladin.stl",
  "greatsword-champion": "/models/02_mz_champion.stl",
  "war-cleric": "/models/03_mz_cleric.stl",
  "halforc-berserker": "/models/04_mz_berserker.stl",
  "shadowblade-rogue": "/models/05_mz_rogue.stl",
  "twilight-ranger": "/models/06_mz_ranger.stl",
  "tiefling-archmage": "/models/07_mz_archmage.stl",
  "grimoire-wizard": "/models/08_mz_wizard.stl",
  "glaive-warlock": "/models/09_mz_warlock.stl",
  "chimera-boss": "/models/10_mz_chimera.stl",
  "death-tyrant-beholder": "/models/11_mz_death_tyrant.stl",
  "rakshasa-fiend": "/models/15_mz_rakshasa.stl",
  "chain-devil": "/models/12_mz_chain_devil.stl",
  "skeleton-minotaur": "/models/13_mz_skeleton_minotaur.stl",
  "goblin-chief": "/models/14_mz_goblin_chief.stl",
};

export async function generateOrMatch3D(req: Generate3DRequest): Promise<Generate3DResponse> {
  const meshyKey = req.apiKey?.trim() || process.env.MESHY_API_KEY?.trim();

  if (meshyKey && (req.provider === "meshy" || req.provider === "auto" || !req.provider)) {
    try {
      const resp = await fetch("https://api.meshy.ai/openapi/v2/text-to-3d", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${meshyKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          mode: "preview",
          prompt: `Tabletop D&D miniature sculpture on round base, ${req.prompt}`,
          art_style: "sculpture",
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { result?: string };
        return {
          status: "completed",
          providerUsed: "meshy",
          matchedSlug: "oathsworn-paladin",
          stlUrl: "/models/01_mz_paladin.stl",
          suggestedSchool: "none",
          messageUk: `Запит прийнято Meshy AI (Task ID: ${data.result ?? "ok"}). Показано базовий прев'ю-меш до завершення рендеру.`,
          messageEn: `Meshy AI task created (ID: ${data.result ?? "ok"}). Showing base preview mesh while remote mesh bakes.`,
        };
      }
    } catch (err) {
      console.warn("External 3D API unavailable, falling back to local matcher:", err);
    }
  }

  const hay = `${req.prompt} ${req.imageName ?? ""}`.toLowerCase();
  let matchedSlug = "oathsworn-paladin";
  const suggestedSchool: MagicSchool = "none";

  for (const rule of MATCH_RULES) {
    if (rule.keywords.some((kw) => hay.includes(kw))) {
      matchedSlug = rule.slug;
      break;
    }
  }

  return {
    status: "fallback_matched",
    providerUsed: "forgemini-local-matcher",
    matchedSlug,
    stlUrl: SLUG_TO_STL[matchedSlug] ?? "/models/01_mz_paladin.stl",
    suggestedSchool,
    messageUk: `Підібрано скульптуру MZ4250 «${matchedSlug}» за вашим запитом (демо-режим без зовнішнього API-ключа).`,
    messageEn: `Matched MZ4250 sculpt "${matchedSlug}" from your prompt (local demo mode without external API key).`,
  };
}
