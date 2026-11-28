import React, { useEffect, useRef } from "react";
import { AppProvider, PRIMARY_TABS, useApp } from "./context/AppContext";
import { Header } from "./components/Header";
import { MobileBottomNav } from "./components/MobileBottomNav";
import { HomePage } from "./pages/HomePage";
import { CatalogPage } from "./pages/CatalogPage";
import { AnvilPage } from "./pages/AnvilPage";
import { OrderPage } from "./pages/OrderPage";
import { AuthPage } from "./pages/AuthPage";
import { AdminPage } from "./pages/AdminPage";

function hasHorizontalScroller(target: HTMLElement, boundary: HTMLElement): boolean {
  let node: HTMLElement | null = target;
  while (node && node !== boundary) {
    if (node.scrollWidth > node.clientWidth + 4) {
      const ox = window.getComputedStyle(node).overflowX;
      if (ox === "auto" || ox === "scroll") {
        return true;
      }
    }
    node = node.parentElement;
  }
  return false;
}

const Shell: React.FC = () => {
  const { page, navDirection, setPage } = useApp();
  const swipeHostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = swipeHostRef.current;
    if (!host) return;

    const gesture = {
      active: false,
      locked: "unknown" as "unknown" | "horizontal" | "aborted",
      startX: 0,
      startY: 0,
      startTime: 0,
      lastDx: 0,
    };

    const getBottomTrack = () => document.querySelector<HTMLElement>(".bottom-nav-track");

    const resetVisuals = () => {
      host.style.transition = "";
      host.style.transform = "";
      const track = getBottomTrack();
      if (track) {
        track.classList.remove("is-scrubbing");
        track.style.removeProperty("--drag-delta");
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (window.innerWidth > 860 || e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;

      // Never intercept interactive 3D canvases, form inputs, popovers, or horizontal scrollers
      if (
        target.closest(
          '.stl-viewer-wrap, input, textarea, select, option, label, [contenteditable="true"], [data-no-swipe], [popover]'
        )
      ) {
        return;
      }
      if (hasHorizontalScroller(target, host)) {
        return;
      }

      const touch = e.touches[0];
      gesture.active = true;
      gesture.locked = "unknown";
      gesture.startX = touch.clientX;
      gesture.startY = touch.clientY;
      gesture.startTime = performance.now();
      gesture.lastDx = 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!gesture.active || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - gesture.startX;
      const dy = touch.clientY - gesture.startY;
      gesture.lastDx = dx;

      if (gesture.locked === "unknown") {
        if (Math.hypot(dx, dy) < 14) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.45) {
          gesture.locked = "horizontal";
          host.style.transition = "none";
          const track = getBottomTrack();
          track?.classList.add("is-scrubbing");
        } else {
          gesture.locked = "aborted";
          gesture.active = false;
          return;
        }
      }

      if (gesture.locked !== "horizontal") return;

      const idx = PRIMARY_TABS.indexOf(page === "admin" ? "account" : page);
      if (idx === -1) return;

      const atEdge = (idx === 0 && dx > 0) || (idx === PRIMARY_TABS.length - 1 && dx < 0);
      const dampedDx = atEdge ? dx * 0.22 : dx;
      host.style.transform = `translate3d(${(dampedDx * 0.16).toFixed(1)}px, 0, 0)`;

      const track = getBottomTrack();
      if (track) {
        const dragSpan = Math.max(window.innerWidth * 0.65, 180);
        const rawDelta = -dampedDx / dragSpan;
        const clampedDelta = Math.max(-idx, Math.min(PRIMARY_TABS.length - 1 - idx, rawDelta));
        track.style.setProperty("--drag-delta", String(clampedDelta));
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!gesture.active) return;
      const wasHorizontal = gesture.locked === "horizontal";
      const dx = gesture.lastDx;
      const elapsed = performance.now() - gesture.startTime;
      gesture.active = false;
      gesture.locked = "unknown";
      resetVisuals();

      if (!wasHorizontal || e.type === "touchcancel") return;

      const idx = PRIMARY_TABS.indexOf(page === "admin" ? "account" : page);
      if (idx === -1) return;

      const shouldCommit = Math.abs(dx) >= 62 || (Math.abs(dx) >= 34 && elapsed < 240);
      if (!shouldCommit) return;

      if (dx < 0 && idx < PRIMARY_TABS.length - 1) {
        setPage(PRIMARY_TABS[idx + 1]);
        window.scrollTo({ top: 0, behavior: "auto" });
      } else if (dx > 0 && idx > 0) {
        setPage(PRIMARY_TABS[idx - 1]);
        window.scrollTo({ top: 0, behavior: "auto" });
      }
    };

    host.addEventListener("touchstart", onTouchStart, { passive: true });
    host.addEventListener("touchmove", onTouchMove, { passive: true });
    host.addEventListener("touchend", onTouchEnd, { passive: true });
    host.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return () => {
      resetVisuals();
      host.removeEventListener("touchstart", onTouchStart);
      host.removeEventListener("touchmove", onTouchMove);
      host.removeEventListener("touchend", onTouchEnd);
      host.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [page, setPage]);

  return (
    <div className="app-shell">
      <Header />
      <div ref={swipeHostRef} className="page-swipe-host">
        <div key={page} className={`page-stage page-enter-${navDirection}`}>
          {page === "home" && <HomePage />}
          {page === "catalog" && <CatalogPage />}
          {page === "anvil" && <AnvilPage />}
          {page === "order" && <OrderPage />}
          {page === "account" && <AuthPage />}
          {page === "admin" && <AdminPage />}
        </div>
      </div>
      <MobileBottomNav />
    </div>
  );
};

export const App: React.FC = () => (
  <AppProvider>
    <Shell />
  </AppProvider>
);
