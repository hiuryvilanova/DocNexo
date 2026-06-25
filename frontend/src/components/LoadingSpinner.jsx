import React from "react";

export default function LoadingSpinner({ message = "Carregando...", size = 40 }) {
  return (
    <div className="loading-state">
      <div className="loading-spinner" style={{ width: size, height: size }} />
      {message && <p className="loading-message">{message}</p>}
    </div>
  );
}
