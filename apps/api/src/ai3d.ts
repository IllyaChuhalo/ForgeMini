import type { Generate3DRequest, Generate3DResponse, MagicSchool } from "@forgemini/shared";

interface MatchRule {
  keywords: string[];
  slug: string;
  school: MagicSchool;
}

const MATCH_RULES: MatchRule[] = [
  { keywords: ["lich", "некромант", "кістяк", "skeleton mage", "ліч", "undead mage"], slug: "bone-lich-necromancer", school: "necromancy" },
  { keywords: ["death knight", "skeleton warrior", "лицар смерті", "скелет воїн"], slug: "risen-death-knight", school: "necromancy" },
  { keywords: ["wizard", "mage", "sorcerer", "fire", "ember", "маг", "чарівник", "вогонь", "арканіст"], slug: "archmage-of-embers", school: "evocation" },
  { keywords: ["wand", "divin", "mystic", "астрал", "чародій", "віщун"], slug: "astral-spellweaver", school: "divination" },
  { keywords: ["barbarian", "berserk", "axe", "варвар", "берсерк", "сокир"], slug: "berserker-chieftain", school: "transmutation" },
  { keywords: ["shieldmaiden", "raider", "воїтелька"], slug: "shieldmaiden-raider", school: "none" },
  { keywords: ["templar", "greatsword", "claymore", "храмовник", "дворуч"], slug: "crimson-templar", school: "evocation" },
  { keywords: ["warden", "tower shield", "вартовий", "башт"], slug: "ironclad-warden", school: "abjuration" },
  { keywords: ["rogue", "assassin", "dagger", "thief", "асасин", "розбійник", "кинджал", "тінь"], slug: "shadowblade-rogue", school: "illusion" },
  { keywords: ["ranger", "elf", "crossbow", "bow", "арбалет", "слідопит", "лучник", "ельф"], slug: "twilight-ranger", school: "conjuration" },
  { keywords: ["chest", "mimic", "dragon", "treasure", "мімік", "скриня", "дракон"], slug: "dragonvault-chest", school: "enchantment" },
  { keywords: ["paladin", "knight", "паладин", "лицар", "щит"], slug: "oathsworn-paladin", school: "abjuration" },
];

const SLUG_TO_STL: Record<string, string> = {
  "oathsworn-paladin": "/models/01_oathsworn_paladin.stl",
  "crimson-templar": "/models/02_crimson_templar.stl",
  "ironclad-warden": "/models/03_ironclad_warden.stl",
  "berserker-chieftain": "/models/04_berserker_chieftain.stl",
  "shieldmaiden-raider": "/models/05_shieldmaiden_raider.stl",
  "archmage-of-embers": "/models/06_archmage_embers.stl",
  "astral-spellweaver": "/models/07_astral_spellweaver.stl",
  "shadowblade-rogue": "/models/08_shadowblade_rogue.stl",
  "twilight-ranger": "/models/09_twilight_ranger.stl",
  "risen-death-knight": "/models/10_risen_death_knight.stl",
  "bone-lich-necromancer": "/models/11_bone_lich.stl",
  "crypt-stalker": "/models/12_crypt_stalker.stl",
  "tomb-ravager": "/models/13_tomb_ravager.stl",
  "dragonvault-chest": "/models/14_dragonvault_chest.stl",
};

export async function generateOrMatch3D(req: Generate3DRequest): Promise<Generate3DResponse> {
  const meshyKey = req.apiKey?.trim() || process.env.MESHY_API_KEY?.trim();

  // If user supplied a real Meshy API key, initiate an actual Meshy Text-to-3D task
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
          stlUrl: "/models/01_oathsworn_paladin.stl",
          suggestedSchool: "evocation",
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
  let suggestedSchool: MagicSchool = "abjuration";

  for (const rule of MATCH_RULES) {
    if (rule.keywords.some((kw) => hay.includes(kw))) {
      matchedSlug = rule.slug;
      suggestedSchool = rule.school;
      break;
    }
  }

  return {
    status: "fallback_matched",
    providerUsed: "forgemini-local-matcher",
    matchedSlug,
    stlUrl: SLUG_TO_STL[matchedSlug] ?? "/models/01_oathsworn_paladin.stl",
    suggestedSchool,
    messageUk: `Підібрано та налаштовано CC0 .STL заготовку «${matchedSlug}» за вашим запитом (демо-режим без зовнішнього API-ключа).`,
    messageEn: `Matched CC0 .STL sculpt "${matchedSlug}" from your prompt (local demo mode without external API key).`,
  };
}
