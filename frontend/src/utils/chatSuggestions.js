import { isTextDocument } from "./docHelpers";
import { inferDocumentProfile, getProfileLabel, PROFILE_META } from "./documentProfiles";

const QUESTIONS_BY_PROFILE = {
  edital: [
    "Quais são as regras e prazos do edital de licitação?",
    "Quais documentos de habilitação o edital exige?",
    "Há prazo para impugnação ou esclarecimentos no edital?",
  ],
  termo_referencia: [
    "Quais são os requisitos obrigatórios do termo de referência?",
    "O objeto e o escopo da contratação estão bem definidos no TR?",
    "Quais critérios de julgamento e especificações o TR exige?",
    "Qual o prazo para entrega da documentação ambiental no TR?",
  ],
  proposta: [
    "A proposta atende todos os itens do termo de referência?",
    "Existe contradição de prazos na proposta técnica?",
    "Quais riscos ou pendências aparecem na proposta?",
  ],
  plano: [
    "Qual o plano de emergência para descarrilamento?",
    "Quem é o responsável técnico pelo PRAD ou PAE?",
    "Quais cenários de emergência estão previstos?",
  ],
  licenciamento: [
    "O EIA avalia os impactos no meio físico, biótico e socioeconômico?",
    "Quais medidas mitigadoras e compensatórias estão previstas?",
    "O RIMA possui sumário executivo em linguagem acessível?",
    "O programa de monitoramento ambiental está completo?",
  ],
  texto: [
    "Resuma os pontos principais deste documento.",
    "Há informações incompletas ou ambíguas no texto?",
  ],
};

const GENERAL_QUESTIONS = [
  "Existem contradições entre o termo de referência e a proposta?",
  "A proposta atende todas as exigências do edital ou do TR?",
  "Quais prazos ambientais são mencionados nos documentos?",
  "O EIA/RIMA atende às exigências do licenciamento ambiental?",
  "Quais impactos ambientais e medidas de proteção estão descritos?",
];

/** Perguntas rápidas adaptadas aos tipos de arquivo do projeto. */
export function buildChatSuggestions(documents = []) {
  const textDocs = documents.filter(isTextDocument);
  const profiles = [
    ...new Set(textDocs.map((d) => inferDocumentProfile(d.filename, d.mime_type))),
  ];
  const seen = new Set();
  const out = [];

  const push = (text, profile) => {
    if (seen.has(text) || out.length >= 6) return;
    seen.add(text);
    out.push({
      text,
      category: profile ? getProfileLabel(profile) : "Geral",
    });
  };

  for (const profile of profiles) {
    for (const q of QUESTIONS_BY_PROFILE[profile] || []) {
      push(q, profile);
    }
  }
  for (const q of GENERAL_QUESTIONS) {
    push(q, null);
  }

  return out;
}

/** Resumo do que o chat pode consultar neste projeto. */
export function summarizeChatContext(documents = []) {
  const textDocs = documents.filter(isTextDocument);
  const byProfile = {};
  const files = [];

  for (const doc of textDocs) {
    const profile = inferDocumentProfile(doc.filename, doc.mime_type);
    byProfile[profile] = (byProfile[profile] || 0) + 1;
    files.push({
      filename: doc.filename,
      profile,
      label: PROFILE_META[profile]?.label || getProfileLabel(profile),
      badgeClass: PROFILE_META[profile]?.badgeClass || "badge-profile-texto",
    });
  }

  return {
    total: textDocs.length,
    byProfile,
    files,
  };
}
