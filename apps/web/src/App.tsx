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
      <MobileBottomNav />
    </div>
  );
};

export const App: React.FC = () => (
  <AppProvider>
    <Shell />
  </AppProvider>
);
