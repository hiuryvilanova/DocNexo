import React from "react";
import { FileText, Upload, Sparkles } from "lucide-react";

export default function EmptyState({
  icon: Icon = FileText,
  title = "Nenhum documento disponível",
  description = "Envie arquivos ou carregue a demonstração para usar esta funcionalidade.",
  steps,
  onGoDocuments,
  onSeedDemo,
  seeding = false,
}) {
  return (
    <div className="card empty-state">
      <div className="empty-state-icon">
        <Icon size={26} />
      </div>
      <h3 className="empty-state-title">{title}</h3>
      <p className="empty-state-desc">{description}</p>
      {steps?.length > 0 && (
        <ol className="empty-state-steps">
          {steps.map((s, i) => <li key={i}>{s}</li>)}
        </ol>
      )}
      <div className="empty-state-actions">
        {onGoDocuments && (
          <button className="btn btn-primary" onClick={onGoDocuments}>
            <Upload size={14} /> Ir para Documentos
          </button>
        )}
        {onSeedDemo && (
          <button className="btn btn-secondary" onClick={onSeedDemo} disabled={seeding}>
            <Sparkles size={14} /> {seeding ? "Carregando..." : "Carregar Demonstração"}
          </button>
        )}
      </div>
    </div>
  );
}
