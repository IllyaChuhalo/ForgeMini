import type { MagicSchool, ParsedCharacterSheet } from "@forgemini/shared";

function inferSchoolAndModel(cls: string, eq: string[]): { school: MagicSchool; slug: string } {
  const hay = `${cls} ${eq.join(" ")}`.toLowerCase();
  if (hay.includes("necrom") || hay.includes("lich") || hay.includes("death") || hay.includes("undead")) {
    return { school: "none", slug: "skeleton-minotaur" };
  }
  if (hay.includes("warlock") || hay.includes("glaive")) {
    return { school: "none", slug: "glaive-warlock" };
  }
  if (hay.includes("wizard") || hay.includes("sorcer") || hay.includes("evocation")) {
    return { school: "none", slug: "tiefling-archmage" };
  }
  if (hay.includes("bard") || hay.includes("divin")) {
    return { school: "none", slug: "grimoire-wizard" };
  }
  if (hay.includes("cleric") || hay.includes("priest")) {
    return { school: "none", slug: "war-cleric" };
  }
  if (hay.includes("barbarian") || hay.includes("berserk") || hay.includes("greataxe")) {
    return { school: "none", slug: "halforc-berserker" };
  }
  if (hay.includes("rogue") || hay.includes("assassin") || hay.includes("dagger")) {
    return { school: "none", slug: "shadowblade-rogue" };
  }
  if (hay.includes("ranger") || hay.includes("bow") || hay.includes("crossbow")) {
    return { school: "none", slug: "twilight-ranger" };
  }
  if (hay.includes("fighter") || hay.includes("greatsword")) {
    return { school: "none", slug: "greatsword-champion" };
  }
  return { school: "none", slug: "oathsworn-paladin" };
}

export function parseCharacterSheetJson(raw: string): ParsedCharacterSheet {
  const json = JSON.parse(raw) as Record<string, any>;

  // 1. D&D Beyond JSON (/character/v5/character or raw /json)
  const ddb = json.data && typeof json.data === "object" && json.data.classes ? json.data : json;
  if (Array.isArray(ddb.classes) && ddb.race) {
    const name = String(ddb.name || "Unnamed Hero");
    const race = String(ddb.race?.fullName || ddb.race?.baseName || "Human");
    const cls = ddb.classes
      .map((c: any) => c.definition?.name || c.subclassDefinition?.name || "")
      .filter(Boolean)
      .join(" / ") || "Fighter";
    const level = ddb.classes.reduce((acc: number, c: any) => acc + Number(c.level || 1), 0);
    const equipment: string[] = Array.isArray(ddb.inventory)
      ? ddb.inventory
          .filter((i: any) => i.equipped || i.definition?.name)
          .slice(0, 6)
          .map((i: any) => String(i.definition?.name || ""))
          .filter(Boolean)
      : [];
    const { school, slug } = inferSchoolAndModel(cls, equipment);
    return { source: "dndbeyond", name, race, characterClass: cls, level, equipment, suggestedSchool: school, suggestedMiniatureSlug: slug };
  }

  // 2. Long Story Short JSON (has nested JSON string in `data` or direct `info.charClass`)
  let lss = json;
  if (typeof json.data === "string") {
    try {
      lss = JSON.parse(json.data);
    } catch {
      /* keep raw */
    }
  }
  if (lss.info?.charClass || lss.name?.value) {
    const name = String(lss.name?.value || lss.name || "Hero");
    const race = String(lss.info?.race?.value || lss.race || "Human");
    const cls = String(lss.info?.charClass?.value || lss.charClass || "Adventurer");
    const level = Number(lss.info?.level?.value || lss.level || 1);
    const eqText = String(lss.text?.equipment?.value || "");
    const equipment = eqText ? eqText.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean).slice(0, 5) : [];
    const { school, slug } = inferSchoolAndModel(cls, equipment);
    return { source: "longstoryshort", name, race, characterClass: cls, level, equipment, suggestedSchool: school, suggestedMiniatureSlug: slug };
  }

  // 3. Foundry VTT / Custom JSON
  if (json.system || Array.isArray(json.items)) {
    const name = String(json.name || "Foundry Hero");
    const race = String(json.system?.details?.race || "Fantasy Race");
    const classItem = Array.isArray(json.items) ? json.items.find((x: any) => x.type === "class") : null;
    const cls = String(classItem?.name || json.system?.details?.class || "Hero");
    const level = Number(classItem?.system?.levels || json.system?.details?.level || 1);
    const equipment = Array.isArray(json.items)
      ? json.items.filter((x: any) => ["weapon", "equipment"].includes(x.type)).map((x: any) => String(x.name)).slice(0, 5)
      : [];
    const { school, slug } = inferSchoolAndModel(cls, equipment);
    return { source: "foundry", name, race, characterClass: cls, level, equipment, suggestedSchool: school, suggestedMiniatureSlug: slug };
  }

  throw new Error("Unsupported JSON format. Expected D&D Beyond, Long Story Short, or Foundry VTT character JSON.");
}

export const DEMO_SHEETS: { id: string; labelUk: string; labelEn: string; json: string }[] = [
  {
    id: "ddb-paladin",
    labelUk: "D&D Beyond: Паладин Клятви (Lvl 5)",
    labelEn: "D&D Beyond: Oath Paladin (Lvl 5)",
    json: JSON.stringify({
      name: "Ser Alistair Vane",
      race: { fullName: "Human" },
      classes: [{ level: 5, definition: { name: "Paladin" }, subclassDefinition: { name: "Oath of Devotion" } }],
      inventory: [
        { equipped: true, definition: { name: "Longsword" } },
        { equipped: true, definition: { name: "Shield" } },
        { equipped: true, definition: { name: "Plate Armor" } },
      ],
    }),
  },
  {
    id: "lss-wizard",
    labelUk: "Long Story Short: Ельф-Арканіст (Lvl 7)",
    labelEn: "Long Story Short: Evocation Mage (Lvl 7)",
    json: JSON.stringify({
      name: { value: "Thalion Emberwind" },
      info: {
        race: { value: "High Elf" },
        charClass: { value: "Wizard (School of Evocation)" },
        level: { value: 7 },
      },
      text: { equipment: { value: "Staff of Fire, Spellbook, Arcane Robes" } },
    }),
  },
  {
    id: "foundry-rogue",
    labelUk: "Foundry VTT: Тіфлінг-Асасин (Lvl 4)",
    labelEn: "Foundry VTT: Tiefling Rogue (Lvl 4)",
    json: JSON.stringify({
      name: "Kaelith Dusk",
      system: { details: { race: "Tiefling", level: 4 } },
      items: [
        { type: "class", name: "Rogue", system: { levels: 4 } },
        { type: "weapon", name: "Twin Daggers" },
        { type: "equipment", name: "Hooded Cloak" },
      ],
    }),
  },
];
