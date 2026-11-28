import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import type {
  AuthUser,
  Lang,
  MagicSchool,
  Miniature,
  OrderLineItem,
  PrintScale,
  ResinType,
  Theme,
} from "@forgemini/shared";

export type PageId = "home" | "catalog" | "anvil" | "order" | "account" | "admin";

export interface SelectedForgeConfig {
  miniatureSlug: string;
  miniatureTitleUk: string;
  miniatureTitleEn: string;
  stlUrl: string;
  frontYawDeg: number;
  customStlName?: string;
  customStlBuffer?: ArrayBuffer;
  scaleMm: PrintScale;
  resinType: ResinType;
  magicSchool: MagicSchool;
  characterSummary?: string;
}

export interface CartItem extends OrderLineItem {
  id: string;
  titleUk: string;
  titleEn: string;
}

export function computeForgePrice(scale: PrintScale, resin: ResinType, school: MagicSchool): { uah: number; usd: number } {
  if (resin === "stl_only") return { uah: 150, usd: 6 };
  const baseUah = scale === 75 ? 780 : scale === 28 ? 310 : 340;
  const baseUsd = scale === 75 ? 29 : scale === 28 ? 12 : 14;
  const resinAdd = resin === "abs_like" ? 50 : 0;
  const schoolAdd = school !== "none" ? 35 : 0;
  return {
    uah: baseUah + resinAdd + schoolAdd,
    usd: baseUsd + (resin === "abs_like" ? 2 : 0) + (school !== "none" ? 2 : 0),
  };
}

interface AppContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  theme: Theme;
  toggleTheme: (target?: Theme) => void;
  page: PageId;
  setPage: (p: PageId) => void;
  miniatures: Miniature[];
  refreshMiniatures: () => Promise<void>;
  forge: SelectedForgeConfig;
  setForge: React.Dispatch<React.SetStateAction<SelectedForgeConfig>>;
  selectMiniatureFor: (m: Miniature, targetPage: "anvil" | "order") => void;
  authToken: string | null;
  user: AuthUser | null;
  login: (token: string, user: AuthUser) => void;
  logout: () => void;
  cart: CartItem[];
  cartCount: number;
  addToCart: (item: Omit<CartItem, "id">) => void;
  addMiniatureToCart: (m: Miniature) => void;
  updateCartQty: (id: string, delta: number) => void;
  removeFromCart: (id: string) => void;
  clearCart: () => void;
}

const DEFAULT_FORGE: SelectedForgeConfig = {
  miniatureSlug: "oathsworn-paladin",
  miniatureTitleUk: "Паладин Рогатого Шолома",
  miniatureTitleEn: "Horned Helm Paladin",
  stlUrl: "/models/01_mz_paladin.stl",
  frontYawDeg: 0,
  scaleMm: 32,
  resinType: "grey_8k",
  magicSchool: "none",
};

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem("fg_lang") === "en" ? "en" : "uk"));
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem("fg_theme") === "night" ? "night" : "day"));
  const [page, setPage] = useState<PageId>("home");
  const [miniatures, setMiniatures] = useState<Miniature[]>([]);
  const [forge, setForge] = useState<SelectedForgeConfig>(DEFAULT_FORGE);

  const [authToken, setAuthToken] = useState<string | null>(() => localStorage.getItem("fg_token"));
  const [user, setUser] = useState<AuthUser | null>(null);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem("fg_cart");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      /* ignore corrupt cart */
    }
    return [];
  });

  useEffect(() => {
    localStorage.setItem("fg_lang", lang);
  }, [lang]);

  useEffect(() => {
    localStorage.setItem("fg_theme", theme);
    const isNight = theme === "night";
    document.documentElement.classList.toggle("night", isNight);
    document.body.classList.toggle("night", isNight);
    document.documentElement.style.colorScheme = isNight ? "dark" : "light";
  }, [theme]);

  useEffect(() => {
    localStorage.setItem("fg_cart", JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    if (!authToken) {
      setUser(null);
      return;
    }
    fetch("/api/auth/me", {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data: { user: AuthUser }) => setUser(data.user))
      .catch(() => {
        localStorage.removeItem("fg_token");
        setAuthToken(null);
        setUser(null);
      });
  }, [authToken]);

  const refreshMiniatures = async () => {
    try {
      const res = await fetch("/api/miniatures");
      if (res.ok) {
        const data = (await res.json()) as Miniature[];
        setMiniatures(data);
      }
    } catch (err) {
      console.error("Failed to fetch miniatures:", err);
    }
  };

  useEffect(() => {
    refreshMiniatures();
  }, []);

  const toggleTheme = (target?: Theme) => {
    setTheme((prev) => (target ? target : prev === "day" ? "night" : "day"));
  };

  const login = (token: string, nextUser: AuthUser) => {
    localStorage.setItem("fg_token", token);
    setAuthToken(token);
    setUser(nextUser);
  };

  const logout = () => {
    localStorage.removeItem("fg_token");
    setAuthToken(null);
    setUser(null);
    if (page === "admin") setPage("home");
  };

  const addToCart = (item: Omit<CartItem, "id">) => {
    setCart((prev) => {
      const idx = prev.findIndex(
        (existing) =>
          existing.miniatureSlug === item.miniatureSlug &&
          existing.miniatureTitle === item.miniatureTitle &&
          existing.scaleMm === item.scaleMm &&
          existing.resinType === item.resinType &&
          existing.magicSchool === item.magicSchool &&
          (existing.characterSummary || "") === (item.characterSummary || "")
      );
      if (idx >= 0) {
        return prev.map((entry, i) =>
          i === idx ? { ...entry, quantity: entry.quantity + item.quantity } : entry
        );
      }
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      return [...prev, { ...item, id }];
    });
  };

  const addMiniatureToCart = (m: Miniature) => {
    const fallback = computeForgePrice(m.scale_mm, "grey_8k", "none");
    addToCart({
      miniatureSlug: m.slug,
      miniatureTitle: lang === "uk" ? m.name_uk : m.name_en,
      titleUk: m.name_uk,
      titleEn: m.name_en,
      stlUrl: m.stl_url,
      frontYawDeg: m.front_yaw_deg ?? 180,
      scaleMm: m.scale_mm,
      resinType: "grey_8k",
      magicSchool: "none",
      quantity: 1,
      unitPriceUah: m.price_uah || fallback.uah,
      unitPriceUsd: m.price_usd || fallback.usd,
    });
  };

  const updateCartQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => (item.id === id ? { ...item, quantity: item.quantity + delta } : item))
        .filter((item) => item.quantity > 0)
    );
  };

  const removeFromCart = (id: string) => {
    setCart((prev) => prev.filter((item) => item.id !== id));
  };

  const clearCart = () => setCart([]);

  const cartCount = useMemo(() => cart.reduce((acc, item) => acc + item.quantity, 0), [cart]);

  const selectMiniatureFor = (m: Miniature, targetPage: "anvil" | "order") => {
    if (targetPage === "order") {
      addMiniatureToCart(m);
      setPage("order");
      return;
    }
    setForge((prev) => ({
      ...prev,
      miniatureSlug: m.slug,
      miniatureTitleUk: m.name_uk,
      miniatureTitleEn: m.name_en,
      stlUrl: m.stl_url,
      frontYawDeg: m.front_yaw_deg ?? 180,
      customStlBuffer: undefined,
      customStlName: undefined,
      scaleMm: m.scale_mm,
      magicSchool: "none",
    }));
    setPage("anvil");
  };

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        theme,
        toggleTheme,
        page,
        setPage,
        miniatures,
        refreshMiniatures,
        forge,
        setForge,
        selectMiniatureFor,
        authToken,
        user,
        login,
        logout,
        cart,
        cartCount,
        addToCart,
        addMiniatureToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
