import React from "react";
import { Layers } from "lucide-react";
import { categoryTone, formatModelConfidence, modelList } from "../utils/textModels";

export default function TextModelBadges({ textModels, max = 3, compact = false }) {
  const models = modelList(textModels, max);
  if (!models.length) return null;

  return (
    <span className="text-model-badges" title="Tipos e modelos de texto identificados no conteúdo">
      {!compact && <Layers size={10} aria-hidden className="text-model-badges-icon" />}
      {models.map((m) => (
        <span
          key={m.id}
          className={`badge badge-text-model badge-text-model--${categoryTone(m.category)}`}
          title={[m.label, m.description, m.signals?.join(" · "), formatModelConfidence(m.confidence)]
            .filter(Boolean)
            .join(" — ")}
        >
          {m.short_label || m.label}
          <span className="badge-text-model-conf">{formatModelConfidence(m.confidence)}</span>
        </span>
      ))}
    </span>
  );
}

export function TextModelDetailList({ textModels }) {
  const models = textModels?.models || [];
  if (!models.length) {
    return <p className="text-models-empty-detail">Nenhum tipo específico identificado no conteúdo.</p>;
  }

  return (
    <div className="text-models-detail">
      <p className="text-models-detail-title">Tipos e modelos identificados</p>
      <ul className="text-models-detail-list">
        {models.map((m) => (
          <li key={m.id} className="text-models-detail-item">
            <div className="text-models-detail-head">
              <span className={`badge badge-text-model badge-text-model--${categoryTone(m.category)}`}>
                {m.category}
              </span>
              <strong>{m.label}</strong>
              <span className="text-models-detail-conf">{formatModelConfidence(m.confidence)}</span>
            </div>
            <p className="text-models-detail-desc">{m.description}</p>
            {m.signals?.length > 0 && (
              <ul className="text-models-signals">
                {m.signals.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      {textModels?.categories?.length > 1 && (
        <p className="text-models-categories">
          Categorias presentes: {textModels.categories.join(", ")}
        </p>
      )}
    </div>
  );
}
