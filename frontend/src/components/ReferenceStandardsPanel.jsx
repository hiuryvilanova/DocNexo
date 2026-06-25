import React from "react";
import { ShieldCheck, FileText, Sparkles, X } from "lucide-react";
import { getProfileLabel } from "../utils/documentProfiles";

export default function ReferenceStandardsPanel({ documents = [], onToggleReference, embedded = false, filesBelow = false }) {
  const references = documents.filter((d) => d.is_reference_standard);

  if (!documents.length) return null;

  const wrapperClass = embedded ? "reference-standards-panel reference-standards-panel--embedded" : "card reference-standards-panel";

  return (
    <div className={wrapperClass}>
      {!embedded && (
        <h3 className="card-title">
          <ShieldCheck size={16} /> Modelos aprovados
        </h3>
      )}
      <p className="reference-standards-desc">
        Exemplo de boa redação para a IA seguir — <strong>não é o edital</strong> nem a norma ABNT.
        Marque com o ícone <ShieldCheck size={12} style={{ verticalAlign: "-2px" }} /> na lista de arquivos{filesBelow ? " abaixo" : ""}.
      </p>

      {references.length === 0 ? (
        <div className="reference-standards-empty">
          <Sparkles size={14} aria-hidden />
          <span>
            Nenhum modelo definido. Clique no ícone <ShieldCheck size={12} style={{ verticalAlign: "-2px" }} /> na lista
            de arquivos para marcar um documento aprovado.
          </span>
        </div>
      ) : (
        <ul className="reference-standards-list">
          {references.map((doc) => (
            <li key={doc.filename} className="reference-standards-item">
              <FileText size={14} aria-hidden />
              <div className="reference-standards-item-body">
                <span className="reference-standards-name">{doc.filename}</span>
                <span className="reference-standards-meta">
                  {getProfileLabel(doc.profile)} · modelo ativo
                </span>
                {doc.reference_note && (
                  <p className="reference-standards-note">{doc.reference_note}</p>
                )}
                <button
                  type="button"
                  className="btn btn-secondary btn-xs reference-standards-remove"
                  onClick={() => onToggleReference?.(doc, false)}
                >
                  <X size={12} /> Remover modelo
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
