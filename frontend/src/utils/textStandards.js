/** Catálogo de normas de texto — espelha backend/utils/text_standards.py */

export const TEXT_STANDARD_IDS = [
  "auto",
  "none",
  "abnt_14724",
  "abnt_6024",
  "abnt_10520",
  "abnt_nbr_10151",
  "licitacao_in",
  "pae_conama",
  "prad_ibama",
  "eia_rima_conama",
  "redacao_tecnica",
];

export const TEXT_STANDARDS = {
  auto: {
    id: "auto",
    label: "Automático (por perfil)",
    short_label: "Auto",
    category: "Sistema",
    description: "Sugestão conforme o tipo do documento (edital, proposta, PAE…).",
  },
  none: {
    id: "none",
    label: "Sem norma",
    short_label: "—",
    category: "Sistema",
    description: "Nenhuma norma de formatação aplicada.",
  },
  abnt_14724: {
    id: "abnt_14724",
    label: "ABNT NBR 14724",
    short_label: "ABNT 14724",
    category: "ABNT",
    description: "Estrutura de relatórios técnicos e trabalhos acadêmicos.",
    requirements: [
      "Elementos pré-textuais e sumário quando aplicável",
      "Seções numeradas progressivamente",
      "Introdução, desenvolvimento e conclusão",
      "Referências bibliográficas",
    ],
  },
  abnt_6024: {
    id: "abnt_6024",
    label: "ABNT NBR 6024",
    short_label: "ABNT 6024",
    category: "ABNT",
    description: "Numeração progressiva das seções.",
    requirements: ["Numeração 1, 1.1, 1.1.1…", "Títulos sem ponto final"],
  },
  abnt_10520: {
    id: "abnt_10520",
    label: "ABNT NBR 10520",
    short_label: "ABNT 10520",
    category: "ABNT",
    description: "Citações e referências.",
    requirements: ["Citações identificadas", "Lista de referências completa"],
  },
  abnt_nbr_10151: {
    id: "abnt_nbr_10151",
    label: "ABNT NBR 10.151",
    short_label: "NBR 10.151",
    category: "ABNT",
    description: "Monitoramento de ruído em comunidades.",
    requirements: ["Metodologia de medição", "Pontos e periodicidade definidos"],
  },
  licitacao_in: {
    id: "licitacao_in",
    label: "Licitação / TR",
    short_label: "Licitação",
    category: "Público",
    description: "Edital e termo de referência.",
    requirements: ["Objeto e escopo claros", "Critérios mensuráveis", "Prazos e obrigações"],
  },
  pae_conama: {
    id: "pae_conama",
    label: "PAE / CONAMA",
    short_label: "PAE",
    category: "Ambiental",
    description: "Plano de Atendimento a Emergências.",
    requirements: ["Cenários e acionamento", "Recursos e comunicação"],
  },
  prad_ibama: {
    id: "prad_ibama",
    label: "PRAD",
    short_label: "PRAD",
    category: "Ambiental",
    description: "Recuperação de áreas degradadas.",
    requirements: ["Diagnóstico e metas", "Cronograma e responsável técnico"],
  },
  eia_rima_conama: {
    id: "eia_rima_conama",
    label: "EIA / RIMA — Licenciamento ambiental",
    short_label: "EIA/RIMA",
    category: "Ambiental",
    description:
      "Estudo e Relatório de Impacto Ambiental para obras com potencial de significativa degradação (CONAMA 01/86).",
    requirements: [
      "Diagnóstico: meio físico, biótico e socioeconômico",
      "Avaliação de impactos ambientais",
      "Medidas mitigadoras, compensatórias e de controle",
      "Programa de monitoramento e condicionantes",
      "RIMA com sumário executivo acessível",
    ],
  },
  redacao_tecnica: {
    id: "redacao_tecnica",
    label: "Redação técnica",
    short_label: "Redação",
    category: "Público",
    description: "Clareza e objetividade em textos técnicos.",
    requirements: ["Linguagem impessoal", "Metodologia explícita"],
  },
};

export const PROFILE_SUGGESTED_STANDARD = {
  edital: "licitacao_in",
  termo_referencia: "licitacao_in",
  proposta: "abnt_14724",
  planilha: "none",
  plano: "pae_conama",
  licenciamento: "eia_rima_conama",
  texto: "redacao_tecnica",
};

export function suggestTextStandard(profile) {
  return PROFILE_SUGGESTED_STANDARD[profile] || "redacao_tecnica";
}

export function resolveEffectiveStandard(stored, profile) {
  if (!stored || stored === "auto") return suggestTextStandard(profile);
  return TEXT_STANDARDS[stored] ? stored : suggestTextStandard(profile);
}

export function getTextStandardMeta(stored, profile) {
  const effectiveId = resolveEffectiveStandard(stored, profile);
  const meta = TEXT_STANDARDS[effectiveId] || TEXT_STANDARDS.redacao_tecnica;
  return {
    ...meta,
    effectiveId,
    storedId: stored || "auto",
    isSuggested: !stored || stored === "auto",
  };
}

export function listSelectableStandards() {
  return TEXT_STANDARD_IDS.filter((id) => id !== "none").map((id) => TEXT_STANDARDS[id]);
}

export function standardsByCategory() {
  const groups = {};
  for (const id of TEXT_STANDARD_IDS) {
    if (id === "auto" || id === "none") continue;
    const s = TEXT_STANDARDS[id];
    if (!groups[s.category]) groups[s.category] = [];
    groups[s.category].push(s);
  }
  return groups;
}
