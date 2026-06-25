import { isTextDocument, isSpreadsheet } from "./docHelpers";
import { inferDocumentProfile, getProfileLabel } from "./documentProfiles";
import { getDocumentAnalysis } from "./analysisCache";
import { buildChatSuggestions } from "./chatSuggestions";

const PROFILE_QUESTIONS = {
  edital: [
    "Quais são as regras e prazos do edital de licitação?",
    "Quais documentos de habilitação o edital exige?",
    "Há prazo para impugnação ou esclarecimentos no edital?",
  ],
  termo_referencia: [
    "Quais são os requisitos obrigatórios do termo de referência?",
    "O objeto e o escopo da contratação estão bem definidos no TR?",
    "Quais critérios de julgamento o TR estabelece?",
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
    "O EIA avalia impactos no meio físico, biótico e socioeconômico?",
    "Quais medidas mitigadoras e compensatórias estão previstas?",
    "O RIMA possui sumário executivo acessível ao público?",
  ],
  texto: [
    "Resuma os pontos principais deste documento.",
    "Há informações incompletas ou ambíguas no texto?",
  ],
};

const TOPIC_COMPLETIONS = [
  { keys: ["prazo", "prazos", "cronograma", "dias"], text: "Quais prazos e cronogramas são citados nos documentos?" },
  { keys: ["supress", "veget", "desmat"], text: "Qual o prazo e método de supressão vegetal?" },
  { keys: ["frota", "sinapi", "maquin"], text: "Como a frota e o maquinário são tratados na proposta?" },
  { keys: ["ruido", "ruído", "acust", "nbr"], text: "Como o monitoramento de ruído (NBR 10.151) está previsto?" },
  { keys: ["emerg", "pae", "pgr", "descarr"], text: "Quais cenários de emergência e PAE estão descritos?" },
  { keys: ["eia", "rima", "impacto", "licenci"], text: "O EIA/RIMA avalia impactos e medidas de proteção ambiental?" },
  { keys: ["uhe", "pch", "hidro", "barragem"], text: "Quais impactos do reservatório e da barragem estão avaliados?" },
  { keys: ["ufv", "fotovolt", "solar"], text: "Como a usina fotovoltaica trata solo e fauna local?" },
  { keys: ["ferrov", "rodov", "ponte", "aeroport", "porto"], text: "Quais impactos do empreendimento de infraestrutura estão mapeados?" },
  { keys: ["indigen", "funai", "pcib"], text: "O componente indígena e a consulta à FUNAI estão contemplados?" },
  { keys: ["mitiga", "compensa", "monitor"], text: "Quais medidas mitigadoras e de monitoramento ambiental estão previstas?" },
  { keys: ["respons", "art", "crea", "engenhe"], text: "Quem é o responsável técnico e há ART ou CREA citados?" },
  { keys: ["lacuna", "falta", "ausent", "omiss"], text: "Quais lacunas ou omissões foram detectadas nos documentos?" },
  { keys: ["contrad", "diverg", "inconsist"], text: "Existem contradições ou inconsistências entre os documentos?" },
  { keys: ["eros", "sediment", "bacia", "drenag"], text: "Como erosão, sedimentação e drenagem são tratadas?" },
  { keys: ["aprov", "chance", "risco"], text: "Quais fatores mais prejudicam a chance de aprovação?" },
];

const SOURCE_LABELS = {
  document: "Documento",
  profile: "Perfil",
  lacuna: "Lacuna",
  revisão: "Revisão",
  preditivo: "Preditivo",
  redação: "Redação",
  cenário: "Cenário",
  tópico: "Tópico",
  geral: "Geral",
};

export function getSuggestionSourceLabel(source) {
  return SOURCE_LABELS[source] || "Sugestão";
}

function normalize(text) {
  return (text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

function tokens(text) {
  return normalize(text).split(/\s+/).filter((t) => t.length > 1);
}

function shortFilename(filename) {
  return (filename || "").replace(/\.[^.]+$/, "");
}

function addItem(list, seen, item) {
  const text = (item.text || "").trim();
  if (text.length < 10 || seen.has(text)) return;
  seen.add(text);
  list.push({
    keywords: tokens(`${text} ${item.filename || ""} ${item.category || ""}`),
    priority: 0,
    ...item,
    text,
  });
}

/**
 * Índice de perguntas possíveis derivadas dos documentos e análises do projeto.
 */
export function buildChatQuestionCorpus(documents = []) {
  const items = [];
  const seen = new Set();

  for (const doc of documents) {
    if (isSpreadsheet(doc)) {
      const filename = doc.filename;
      const short = shortFilename(filename);
      const analysis = getDocumentAnalysis(filename);
      const label = getProfileLabel("planilha");

      addItem(items, seen, {
        text: `Quais os principais incidentes registrados em ${short}?`,
        filename,
        category: label,
        source: "document",
        priority: 2,
      });

      for (const scen of analysis?.spreadsheet?.scenarios || []) {
        const name = scen.cenario || scen.name || scen.tipo;
        if (!name) continue;
        addItem(items, seen, {
          text: `Descreva o cenário de emergência: ${name}`,
          filename,
          category: label,
          source: "cenário",
          priority: 4,
          keywords: tokens(name),
        });
      }
      continue;
    }

    if (!isTextDocument(doc)) continue;

    const filename = doc.filename;
    const short = shortFilename(filename);
    const profile = inferDocumentProfile(filename, doc.mime_type);
    const label = getProfileLabel(profile);
    const analysis = getDocumentAnalysis(filename);

    addItem(items, seen, {
      text: `Resuma os pontos principais de ${short}`,
      filename,
      category: label,
      source: "document",
      priority: 3,
      keywords: tokens(`${short} resumo principais`),
    });

    addItem(items, seen, {
      text: `Quais pendências ou lacunas existem em ${short}?`,
      filename,
      category: label,
      source: "document",
      priority: 4,
    });

    for (const q of PROFILE_QUESTIONS[profile] || []) {
      addItem(items, seen, {
        text: q,
        filename,
        category: label,
        source: "profile",
        priority: 2,
      });
      addItem(items, seen, {
        text: q.replace(/\?$/, ` em ${short}?`),
        filename,
        category: label,
        source: "document",
        priority: 3,
      });
    }

    if (!analysis) continue;

    for (const gap of analysis.gaps || []) {
      const modulo = (gap.modulo || "").trim();
      const desc = (gap.descricao || "").trim();
      const sev = gap.severidade || "";
      const priority = /alta/i.test(sev) ? 8 : /média|media/i.test(sev) ? 5 : 3;

      if (modulo) {
        addItem(items, seen, {
          text: `Como ${short} trata: ${modulo}?`,
          filename,
          category: label,
          source: "lacuna",
          priority,
          keywords: tokens(`${modulo} ${sev} ${gap.status}`),
        });
        addItem(items, seen, {
          text: `A lacuna "${modulo}" foi endereçada em ${short}?`,
          filename,
          category: label,
          source: "lacuna",
          priority: priority - 1,
          keywords: tokens(modulo),
        });
      }

      if (desc && desc.length > 20) {
        const excerpt = desc.length > 72 ? `${desc.slice(0, 72)}…` : desc;
        addItem(items, seen, {
          text: `O documento explica: ${excerpt}`,
          filename,
          category: label,
          source: "lacuna",
          priority: priority - 2,
          keywords: tokens(desc),
        });
      }
    }

    for (const mark of analysis.revision_marks || []) {
      const priority = /alta/i.test(mark.severity) ? 9 : 5;
      if (mark.reason) {
        addItem(items, seen, {
          text: `Por que precisa revisar: ${mark.reason}`,
          filename,
          category: label,
          source: "revisão",
          priority,
          keywords: tokens(`${mark.reason} ${mark.text || ""}`),
        });
      }
      if (mark.text && mark.text.length > 4) {
        const excerpt =
          mark.text.length > 48 ? `${mark.text.slice(0, 48)}…` : mark.text;
        addItem(items, seen, {
          text: `O que o texto diz sobre "${excerpt}"?`,
          filename,
          category: label,
          source: "revisão",
          priority: priority - 1,
          keywords: tokens(mark.text),
        });
      }
    }

    for (const driver of (analysis.predictive?.drivers || []).filter((d) => !d.positive)) {
      if (!driver.name) continue;
      addItem(items, seen, {
        text: `Como mitigar o risco: ${driver.name}?`,
        filename,
        category: label,
        source: "preditivo",
        priority: 6,
        keywords: tokens(`${driver.name} ${driver.reason || ""}`),
      });
    }

    for (const liab of analysis.predictive?.liabilities || []) {
      if (!liab.risk) continue;
      addItem(items, seen, {
        text: `Qual o risco de ${liab.risk} e como evitá-lo?`,
        filename,
        category: label,
        source: "preditivo",
        priority: 5,
        keywords: tokens(`${liab.risk} ${liab.reason || ""}`),
      });
    }

    for (const ws of (analysis.writing_suggestions || []).slice(0, 4)) {
      if (!ws.title) continue;
      addItem(items, seen, {
        text: `Como redigir ou melhorar: ${ws.title}?`,
        filename,
        category: label,
        source: "redação",
        priority: 4,
        keywords: tokens(ws.title),
      });
    }
  }

  for (const sug of buildChatSuggestions(documents)) {
    addItem(items, seen, {
      text: sug.text,
      category: sug.category,
      source: "geral",
      priority: 1,
    });
  }

  for (const topic of TOPIC_COMPLETIONS) {
    addItem(items, seen, {
      text: topic.text,
      category: "Geral",
      source: "tópico",
      priority: 2,
      keywords: topic.keys,
    });
  }

  return items;
}

function scoreItem(query, item) {
  const q = normalize(query);
  const text = normalize(item.text);
  const qTokens = tokens(query);

  if (!q) return (item.priority || 0) + (item.source === "lacuna" || item.source === "revisão" ? 2 : 0);

  let score = 0;

  if (text.startsWith(q)) score += 120;
  else if (text.includes(q)) score += 90;

  for (const t of qTokens) {
    if (text.includes(t)) score += 28;
    if ((item.keywords || []).some((k) => k.includes(t) || t.includes(k))) score += 22;
    if (normalize(item.filename || "").includes(t)) score += 35;
    if (normalize(item.category || "").includes(t)) score += 12;
  }

  if (score > 0) score += item.priority || 0;
  return score;
}

/** Filtra e ordena sugestões conforme o que o usuário está digitando. */
export function filterChatTypingSuggestions(corpus, query, limit = 6) {
  if (!corpus?.length) return [];

  const q = (query || "").trim();
  const ranked = corpus
    .map((item) => ({ ...item, score: scoreItem(q, item) }))
    .filter((item) => (q ? item.score > 0 : item.score >= 0))
    .sort((a, b) => b.score - a.score);

  return ranked.slice(0, limit);
}

/** Destaca o trecho que bate com a busca (para exibição na lista). */
export function splitSuggestionHighlight(text, query) {
  const q = (query || "").trim();
  if (!q || q.length < 2) return [{ match: false, part: text }];

  const normText = normalize(text);
  const normQ = normalize(q);
  const idx = normText.indexOf(normQ);
  if (idx === -1) {
    const qTok = tokens(q)[0];
    if (!qTok) return [{ match: false, part: text }];
    const tokIdx = normText.indexOf(qTok);
    if (tokIdx === -1) return [{ match: false, part: text }];
    return [
      { match: false, part: text.slice(0, tokIdx) },
      { match: true, part: text.slice(tokIdx, tokIdx + qTok.length) },
      { match: false, part: text.slice(tokIdx + qTok.length) },
    ].filter((p) => p.part);
  }

  return [
    { match: false, part: text.slice(0, idx) },
    { match: true, part: text.slice(idx, idx + q.length) },
    { match: false, part: text.slice(idx + q.length) },
  ].filter((p) => p.part);
}
