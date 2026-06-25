import React, { createContext, useCallback, useContext, useState, useEffect } from "react";
import { registerTaskToast } from "../utils/taskCompleteNotify";

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = "info") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  useEffect(() => {
    registerTaskToast(showToast);
    return () => registerTaskToast(null);
  }, [showToast]);

  const colors = {
    info: "hsl(var(--accent-cyan))",
    success: "hsl(var(--status-success))",
    error: "hsl(var(--status-error))",
    warning: "hsl(var(--status-warning))",
  };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div style={{
        position: "fixed",
        bottom: "24px",
        right: "24px",
        zIndex: 9999,
        display: "flex",
        flexDirection: "column",
        gap: "8px",
        maxWidth: "380px",
      }}>
        {toasts.map((t) => (
          <div
            key={t.id}
            role="alert"
            style={{
              background: "hsl(var(--bg-card))",
              border: `1px solid ${colors[t.type] || colors.info}`,
              borderLeft: `4px solid ${colors[t.type] || colors.info}`,
              borderRadius: "8px",
              padding: "12px 16px",
              fontSize: "13px",
              color: "hsl(var(--text-primary))",
              boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
            }}
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
