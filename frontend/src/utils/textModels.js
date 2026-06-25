/** Tipos e modelos de texto — espelha backend/utils/text_models.py */

export const TEXT_MODEL_CATEGORIES = [
  "Licitação",
  "Técnico",
  "Engenharia",
  "ABNT acadêmico",
  "Ambiental",
  "Administrativo",
  "Jurídico",
  "Dados",
];

export function formatModelConfidence(confidence) {
  if (confidence == null) return "";
  return `${confidence}%`;
}

export function primaryModelLabel(textModels) {
  return textModels?.primary?.label || null;
}

export function modelList(textModels, limit = 4) {
  return (textModels?.models || []).slice(0, limit);
}

export function categoryTone(category) {
  const map = {
    Licitação: "licitacao",
    Técnico: "tecnico",
    Engenharia: "engenharia",
    "ABNT acadêmico": "abnt",
    Ambiental: "ambiental",
    Administrativo: "admin",
    Jurídico: "juridico",
    Dados: "dados",
  };
  return map[category] || "default";
}

export function modelsFromAnalysis(analysis) {
  return analysis?.text_models || null;
}

export function mergeTextModels(summaryItem, analysis) {
  if (summaryItem?.text_models?.models?.length) return summaryItem.text_models;
  return analysis?.text_models || summaryItem?.text_models || null;
}
