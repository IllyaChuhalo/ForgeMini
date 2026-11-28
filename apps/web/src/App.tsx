import React from "react";
import { AppProvider, useApp } from "./context/AppContext";
import { Header } from "./components/Header";
import { MobileBottomNav } from "./components/MobileBottomNav";
import { HomePage } from "./pages/HomePage";
import { CatalogPage } from "./pages/CatalogPage";
import { AnvilPage } from "./pages/AnvilPage";
import { OrderPage } from "./pages/OrderPage";
import { AuthPage } from "./pages/AuthPage";
import { AdminPage } from "./pages/AdminPage";

const Shell: React.FC = () => {
  const { page } = useApp();

  return (
    <div className="app-shell">
      <Header />
      <div style={{ flex: 1 }}>
        {page === "home" && <HomePage />}
        {page === "catalog" && <CatalogPage />}
        {page === "anvil" && <AnvilPage />}
        {page === "order" && <OrderPage />}
        {page === "account" && <AuthPage />}
        {page === "admin" && <AdminPage />}
      </div>
      <footer className="site-footer">
        <div className="container footer-inner">
          <span>© 2026 ForgeMini · Miniatures by MZ4250 (CC BY / CC BY-NC) · 8K SLA Printing</span>
          <span>React + TypeScript + Three.js + Node.js + MySQL</span>
        </div>
      </footer>
      <MobileBottomNav />
    </div>
  );
};

export const App: React.FC = () => (
  <AppProvider>
    <Shell />
  </AppProvider>
);
