import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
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
export const PRIMARY_TABS: PageId[] = ["home", "catalog", "anvil", "order", "account"];
const VALID_PAGES: ReadonlySet<string> = new Set([...PRIMARY_TABS, "admin"]);
export type NavDirection = "forward" | "backward" | "none";

function readPageFromHash(): PageId {
  if (typeof window === "undefined") return "home";
  const raw = window.location.hash.replace(/^#\/?/, "").trim().toLowerCase();
  return VALID_PAGES.has(raw) ? (raw as PageId) : "home";
}

function writePageToHash(nextPage: PageId): void {
  if (typeof window === "undefined") return;
  const targetHash = `#/${nextPage}`;
  if (window.location.hash !== targetHash) {
    window.history.replaceState(null, "", targetHash);
  }
}

export interface ThemeTransitionOrigin {
  x: number;
  y: number;
}

export type BaseShape = "round" | "square" | "hex" | "none";
export type BaseDiameterMm = 25 | 32 | 50 | 75;

export interface SelectedForgeConfig {
  miniatureSlug: string;
  miniatureTitleUk: string;
  miniatureTitleEn: string;
  stlUrl: string;
  frontYawDeg: number;
  customStlName?: string;
  customStlBuffer?: ArrayBuffer;
  scaleMm: PrintScale;
  scaleFactor: number;
  resinType: ResinType;
  magicSchool: MagicSchool;
  baseShape: BaseShape;
  baseDiameterMm: BaseDiameterMm;
  yawOffsetDeg: number;
  offsetX: number;
  offsetZ: number;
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

function getSystemTheme(): Theme {
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
    return "night";
  }
  return "day";
}

function getStoredThemeOverride(): Theme | null {
  try {
    const val = localStorage.getItem("fg_theme");
    return val === "day" || val === "night" ? val : null;
  } catch {
    return null;
  }
}

function detectDefaultLang(): Lang {
  try {
    const stored = localStorage.getItem("fg_lang");
    if (stored === "uk" || stored === "en") return stored;
  } catch {
    /* ignore */
  }
  if (typeof navigator !== "undefined") {
    const langs =
      Array.isArray(navigator.languages) && navigator.languages.length > 0
        ? navigator.languages
        : [navigator.language];
    const primary = (langs[0] || "").toLowerCase();
    if (primary === "uk" || primary.startsWith("uk-")) {
      return "uk";
    }
  }
  return "en";
}

function syncDocumentTheme(effectiveTheme: Theme, override: Theme | null): void {
  const isNight = effectiveTheme === "night";
  document.documentElement.classList.toggle("night", isNight);
  document.body.classList.toggle("night", isNight);
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", override === "night" ? "dark" : override === "day" ? "light" : "light dark");
  }
}

interface AppContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  theme: Theme;
  toggleTheme: (target?: Theme, origin?: ThemeTransitionOrigin) => void;
  page: PageId;
  navDirection: NavDirection;
  setPage: (p: PageId) => void;
  miniatures: Miniature[];
  miniaturesLoading: boolean;
  miniaturesError: boolean;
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
  setCartQty: (id: string, qty: number) => void;
  removeFromCart: (id: string) => void;
  clearCart: () => void;
  demoModalOpen: boolean;
  openDemoModal: () => void;
  closeDemoModal: () => void;
}

const DEFAULT_FORGE: SelectedForgeConfig = {
  miniatureSlug: "oathsworn-paladin",
  miniatureTitleUk: "Паладин Рогатого Шолома",
  miniatureTitleEn: "Horned Helm Paladin",
  stlUrl: "/models/01_mz_paladin.stl",
  frontYawDeg: 0,
  scaleMm: 32,
  scaleFactor: 1,
  resinType: "grey_8k",
  magicSchool: "none",
  baseShape: "round",
  baseDiameterMm: 32,
  yawOffsetDeg: 0,
  offsetX: 0,
  offsetZ: 0,
};

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Lang>(detectDefaultLang);
  const [themeOverride, setThemeOverride] = useState<Theme | null>(getStoredThemeOverride);
  const [systemTheme, setSystemTheme] = useState<Theme>(getSystemTheme);
  const theme: Theme = themeOverride ?? systemTheme;

  const [page, setPageState] = useState<PageId>(readPageFromHash);
  const [navDirection, setNavDirection] = useState<NavDirection>("none");
  const pageRef = useRef<PageId>(page);

  const setPage = useCallback((nextPage: PageId) => {
    const prev = pageRef.current;
    if (nextPage === prev) return;
    const prevIdx = PRIMARY_TABS.indexOf(prev === "admin" ? "account" : prev);
    const nextIdx = PRIMARY_TABS.indexOf(nextPage === "admin" ? "account" : nextPage);
    if (prevIdx !== -1 && nextIdx !== -1 && nextIdx !== prevIdx) {
      setNavDirection(nextIdx > prevIdx ? "forward" : "backward");
    } else {
      setNavDirection("none");
    }
    pageRef.current = nextPage;
    setPageState(nextPage);
    writePageToHash(nextPage);
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const target = readPageFromHash();
      if (target !== pageRef.current) {
        pageRef.current = target;
        setNavDirection("none");
        setPageState(target);
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);
  const [miniatures, setMiniatures] = useState<Miniature[]>([]);
  const [miniaturesLoading, setMiniaturesLoading] = useState(true);
  const [miniaturesError, setMiniaturesError] = useState(false);
  const [forge, setForge] = useState<SelectedForgeConfig>(DEFAULT_FORGE);
  const [demoModalOpen, setDemoModalOpen] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem("fg_demo_notice_seen") !== "1";
    } catch {
      return true;
    }
  });

  const openDemoModal = useCallback(() => setDemoModalOpen(true), []);
  const closeDemoModal = useCallback(() => {
    try {
      sessionStorage.setItem("fg_demo_notice_seen", "1");
    } catch {
      /* ignore */
    }
    setDemoModalOpen(false);
  }, []);

  const [authToken, setAuthToken] = useState<string | null>(() => {
    try {
      return localStorage.getItem("fg_token");
    } catch {
      return null;
    }
  });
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

  const setLang = useCallback((nextLang: Lang) => {
    setLangState(nextLang);
    try {
      localStorage.setItem("fg_lang", nextLang);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      lang === "uk"
        ? "ForgeMini — Майстерня 3D-мініатюр для D&D"
        : "ForgeMini — 3D D&D Miniature Workshop";
  }, [lang]);

  useEffect(() => {
    syncDocumentTheme(theme, themeOverride);
  }, [theme, themeOverride]);

  // Track OS color scheme changes live without retroactively wiping an explicit override
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? "night" : "day");
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Keep overrides synchronized across browser tabs
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === "fg_theme") {
        setThemeOverride(e.newValue === "day" || e.newValue === "night" ? e.newValue : null);
      } else if (e.key === "fg_lang" && (e.newValue === "uk" || e.newValue === "en")) {
        setLangState(e.newValue);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("fg_cart", JSON.stringify(cart));
    } catch {
      /* ignore */
    }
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
        try {
          localStorage.removeItem("fg_token");
        } catch {
          /* ignore */
        }
        setAuthToken(null);
        setUser(null);
      });
  }, [authToken]);

  const refreshMiniatures = async () => {
    setMiniaturesLoading(true);
    setMiniaturesError(false);
    try {
      const res = await fetch("/api/miniatures");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as Miniature[];
      setMiniatures(data);
    } catch (err) {
      console.error("Failed to fetch miniatures:", err);
      setMiniaturesError(true);
    } finally {
      setMiniaturesLoading(false);
    }
  };

  useEffect(() => {
    refreshMiniatures();
  }, []);

  const toggleTheme = useCallback(
    (target?: Theme, origin?: ThemeTransitionOrigin) => {
      const nextTheme: Theme = target ?? (theme === "day" ? "night" : "day");
      if (nextTheme === theme) return;

      const currentSys = getSystemTheme();
      const nextOverride: Theme | null = nextTheme === currentSys ? null : nextTheme;
      try {
        if (nextOverride === null) {
          localStorage.removeItem("fg_theme");
        } else {
          localStorage.setItem("fg_theme", nextOverride);
        }
      } catch {
        /* ignore */
      }

      const applyThemeDom = () => {
        flushSync(() => {
          setThemeOverride(nextOverride);
        });
        syncDocumentTheme(nextTheme, nextOverride);
      };

      const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
      const startVt = (document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } })
        .startViewTransition;

      if (prefersReduced || typeof startVt !== "function") {
        applyThemeDom();
        return;
      }

      const x = origin?.x ?? window.innerWidth - 96;
      const y = origin?.y ?? 36;
      const endRadius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

      const root = document.documentElement;
      root.style.setProperty("--theme-x", `${x}px`);
      root.style.setProperty("--theme-y", `${y}px`);
      root.style.setProperty("--theme-r", `${endRadius}px`);
      root.classList.add("theme-transitioning");

      try {
        const transition = startVt.call(document, applyThemeDom);
        transition.finished.finally(() => {
          root.classList.remove("theme-transitioning");
        });
      } catch {
        root.classList.remove("theme-transitioning");
        applyThemeDom();
      }
    },
    [theme]
  );

  const login = (token: string, nextUser: AuthUser) => {
    try {
      localStorage.setItem("fg_token", token);
    } catch {
      /* ignore */
    }
    setAuthToken(token);
    setUser(nextUser);
  };

  const logout = () => {
    try {
      localStorage.removeItem("fg_token");
    } catch {
      /* ignore */
    }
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
      frontYawDeg: m.front_yaw_deg ?? 0,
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

  const setCartQty = (id: string, qty: number) => {
    const clean = Math.max(0, Math.min(99, Math.floor(qty)));
    setCart((prev) =>
      clean <= 0
        ? prev.filter((item) => item.id !== id)
        : prev.map((item) => (item.id === id ? { ...item, quantity: clean } : item))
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
      frontYawDeg: m.front_yaw_deg ?? 0,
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
        navDirection,
        setPage,
        miniatures,
        miniaturesLoading,
        miniaturesError,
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
        setCartQty,
        removeFromCart,
        clearCart,
        demoModalOpen,
        openDemoModal,
        closeDemoModal,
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
