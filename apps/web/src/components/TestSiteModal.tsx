import React, { useEffect } from "react";
import { useApp } from "../context/AppContext";

export const TestSiteModal: React.FC = () => {
  const { lang, demoModalOpen, closeDemoModal } = useApp();

  useEffect(() => {
    if (!demoModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDemoModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [demoModalOpen, closeDemoModal]);

  if (!demoModalOpen) return null;

  const isUk = lang === "uk";

  return (
    <div
      className="demo-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeDemoModal();
      }}
    >
      <div className="demo-modal-card">
        <div className="demo-modal-badge">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <span>{isUk ? "Тестовий режим" : "Demo Preview"}</span>
        </div>

        <h2 id="demo-modal-title" className="serif demo-modal-title">
          {isUk ? "ForgeMini — демонстраційний проєкт" : "ForgeMini — Demo Sandbox"}
        </h2>

        <p className="demo-modal-text">
          {isUk
            ? "Цей сайт зараз працює як інтерактивна 3D-демонстрація та не є діючим інтернет-магазином. Замовлення й оплата мають тестовий характер — реальний друк і відправка наразі не виконуються."
            : "This site is currently an interactive 3D showcase and does not operate as a live store. Checkout and orders are for demonstration only — real printing and shipping are not active."}
        </p>

        <button type="button" className="btn-primary demo-modal-btn" onClick={closeDemoModal} autoFocus>
          {isUk ? "Зрозуміло, перейти в майстерню" : "Got it, enter workshop"}
        </button>
      </div>
    </div>
  );
};
