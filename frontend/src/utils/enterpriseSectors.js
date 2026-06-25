/** Tipos de empreendimento — espelha backend/utils/enterprise_sectors.py */

export const ENTERPRISE_SECTOR_IDS = [
  "rodovia",
  "ferrovia",
  "ponte",
  "aeroporto",
  "porto",
  "uhe",
  "pch",
  "termoeletrica",
  "ufv",
  "lt_se",
  "datacenter",
  "componente_indigena",
];

export const SECTOR_CATEGORY_TONE = {
  Transporte: "transporte",
  Energia: "energia",
  "Infraestrutura digital": "digital",
  Social: "social",
};

export function sectorList(detection, limit = 4) {
  return (detection?.sectors || []).slice(0, limit);
}

export function primarySectorLabel(detection) {
  return detection?.primary?.label || null;
}

export function categoryTone(category) {
  return SECTOR_CATEGORY_TONE[category] || "default";
}

export function mergeEnterpriseSectors(summaryItem, analysis) {
  if (summaryItem?.enterprise_sectors?.sectors?.length) return summaryItem.enterprise_sectors;
  return analysis?.enterprise_sectors || summaryItem?.enterprise_sectors || null;
}
