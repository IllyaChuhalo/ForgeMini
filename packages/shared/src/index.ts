export type Lang = "uk" | "en";
export type Theme = "day" | "night";

export type UserRole = "customer" | "admin";

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export type MiniatureCategory = "heroes" | "mages" | "monsters" | "dice_towers";
export type PrintScale = 28 | 32 | 75;
export type ResinType = "grey_8k" | "abs_like" | "stl_only";

export type MagicSchool =
  | "none"
  | "evocation"
  | "conjuration"
  | "divination"
  | "abjuration"
  | "enchantment"
  | "transmutation"
  | "illusion"
  | "necromancy";

export type OrderStatus = "new" | "printing" | "cured" | "shipped" | "completed";
export type DeliveryMethod = "nova_poshta" | "workshop_pickup" | "digital_stl";
export type PaymentMethod = "cod" | "invoice_email";

export interface Miniature {
  id: number;
  slug: string;
  name_uk: string;
  name_en: string;
  desc_uk: string;
  desc_en: string;
  category: MiniatureCategory;
  scale_mm: PrintScale;
  price_uah: number;
  price_usd: number;
  stl_url: string;
  default_school: MagicSchool;
  front_yaw_deg: number;
  featured: boolean;
}

export interface CreateMiniatureInput {
  slug: string;
  name_uk: string;
  name_en: string;
  desc_uk: string;
  desc_en: string;
  category: MiniatureCategory;
  scale_mm: PrintScale;
  price_uah: number;
  price_usd: number;
  stl_url: string;
  default_school?: MagicSchool;
  front_yaw_deg?: number;
  featured?: boolean;
}

export interface ParsedCharacterSheet {
  source: "dndbeyond" | "longstoryshort" | "foundry" | "custom";
  name: string;
  race: string;
  characterClass: string;
  level: number;
  equipment: string[];
  suggestedSchool: MagicSchool;
  suggestedMiniatureSlug: string;
}

export interface OrderLineItem {
  miniatureSlug: string;
  miniatureTitle: string;
  stlUrl?: string;
  frontYawDeg?: number;
  scaleMm: PrintScale;
  resinType: ResinType;
  magicSchool: MagicSchool;
  quantity: number;
  unitPriceUah: number;
  unitPriceUsd: number;
  characterSummary?: string;
  dimensionsText?: string;
}

export interface OrderRequest {
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  additionalRecipients?: string[];
  deliveryMethod?: DeliveryMethod;
  paymentMethod?: PaymentMethod;
  items?: OrderLineItem[];
  miniatureSlug?: string;
  miniatureTitle?: string;
  scaleMm?: PrintScale;
  resinType?: ResinType;
  magicSchool?: MagicSchool;
  notes?: string;
  characterSummary?: string;
  totalUah: number;
  totalUsd: number;
  lang: Lang;
}

export interface OrderRecord {
  id: number;
  user_id: number | null;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  delivery_method: DeliveryMethod;
  payment_method: PaymentMethod;
  status: OrderStatus;
  miniature_slug: string;
  miniature_title: string;
  scale_mm: number;
  resin_type: string;
  magic_school: string;
  notes: string | null;
  character_summary: string | null;
  items_json: OrderLineItem[];
  total_uah: number;
  total_usd: number;
  email_sent: boolean;
  created_at: string;
}

export interface AdminStats {
  totalOrders: number;
  activeOrders: number;
  totalRevenueUah: number;
  totalRevenueUsd: number;
  catalogCount: number;
  userCount: number;
  statusBreakdown: Record<OrderStatus, number>;
}

export interface Generate3DRequest {
  mode: "text" | "image";
  prompt: string;
  imageName?: string;
  provider?: "auto" | "meshy" | "tripo";
  apiKey?: string;
}

export interface Generate3DResponse {
  status: "completed" | "fallback_matched";
  providerUsed: "meshy" | "tripo" | "forgemini-local-matcher";
  matchedSlug: string;
  stlUrl: string;
  suggestedSchool: MagicSchool;
  messageUk: string;
  messageEn: string;
}

export * from "./schemas.js";
