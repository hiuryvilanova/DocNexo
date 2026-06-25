/** Perfis de documento — espelha backend/utils/document_profiles.py */

export const PROFILE_IDS = ["edital", "termo_referencia", "proposta", "planilha", "plano", "licenciamento", "texto"];

/** Perfis que definem exigências para matriz (edital ou TR). */
export const EXIGENCIA_PROFILES = ["edital", "termo_referencia"];

export const PROFILE_META = {
  edital: {
    label: "Edital",
    description: "Edital de licitação — regras, prazos e condições do certame.",
    badgeClass: "badge-profile-edital",
    workflows: ["matrix", "chat", "research"],
  },
  termo_referencia: {
    label: "Termo de Referência",
    description: "TR — objeto, escopo, especificações e critérios da contratação.",
    badgeClass: "badge-profile-termo",
    workflows: ["matrix", "chat", "research"],
  },
  proposta: {
    label: "Proposta técnica",
    description: "Proposta ou relatório do proponente.",
    badgeClass: "badge-profile-proposta",
    workflows: ["auditor", "gaps", "writer", "predictive", "compare", "matrix"],
  },
  planilha: {
    label: "Planilha operacional",
    description: "Dados tabulares — incidentes, custos, cenários PAE.",
    badgeClass: "badge-profile-planilha",
    workflows: ["spreadsheets", "writer"],
  },
  plano: {
    label: "Plano técnico",
    description: "PAE, PRAD, PCA ou plano ambiental.",
    badgeClass: "badge-profile-plano",
    workflows: ["auditor", "gaps", "writer", "chat"],
  },
  licenciamento: {
    label: "Licenciamento ambiental",
    description: "EIA e RIMA — avaliação de impactos e medidas de proteção ao meio ambiente.",
    badgeClass: "badge-profile-licenciamento",
    workflows: ["auditor", "gaps", "writer", "chat", "research"],
  },
  texto: {
    label: "Documento técnico",
    description: "Texto genérico sem classificação específica.",
    badgeClass: "badge-profile-texto",
    workflows: ["chat", "auditor"],
  },
};

/** @deprecated use inferDocumentProfile */
export function inferDocumentRole(filename) {
  return inferDocumentProfile(filename);
}

export function inferDocumentProfile(filename, mimeType = "") {
  const name = (filename || "").toLowerCase();
  const mime = (mimeType || "").toLowerCase();

  if (
    mime.includes("sheet") ||
    mime.includes("csv") ||
    mime.includes("excel") ||
    mime.includes("spreadsheet") ||
    /\.(csv|xlsx|xls)$/i.test(name)
  ) {
    return "planilha";
  }
  if (/termo[_\s-]?de[_\s-]?refer|termo[_\s-]?referencia|termo[_\s-]?referência|referencia[_\s-]?tecnica|referência[_\s-]?t[eé]cnica|\btr\b|tr[_\s\-.]/i.test(name)) {
    return "termo_referencia";
  }
  if (/edital|licita|preg[aã]o|concorr[eê]ncia|dispensa|inexigibilidade/i.test(name)) return "edital";
  if (/proposta|tecnica|técnica|revisad/i.test(name)) return "proposta";
  if (/eia|rima|licenciamento|impacto.?ambiental|estudo.?impacto/i.test(name)) return "licenciamento";
  if (/pae|emergencia|emergência|prad|pca/i.test(name)) return "plano";
  return "texto";
}

function check(name, ok, message) {
  return { name, ok, message };
}

export function certifyProfile(profile, analysis) {
  if (!PROFILE_META[profile]) {
    return {
      profile,
      certified: false,
      checks: [check("perfil", false, `Perfil desconhecido: ${profile}`)],
    };
  }

  if (!analysis) {
    return {
      profile,
      label: PROFILE_META[profile].label,
      certified: false,
      checks: [check("análise", false, "Documento ainda não analisado.")],
    };
  }

  const checks = [];

  if (profile === "planilha") {
    checks.push(check("tipo planilha", analysis.doc_type === "spreadsheet", "doc_type spreadsheet"));
    const rows = analysis.spreadsheet?.rows || [];
    const scenarios = analysis.spreadsheet?.scenarios || [];
    const writing = analysis.writing_suggestions || [];
    checks.push(check("dados tabulares", rows.length > 0, `${rows.length} linha(s)`));
    checks.push(check("cenários PAE", scenarios.length > 0, `${scenarios.length} cenário(s)`));
    checks.push(check("sugestões de redação", writing.length > 0, `${writing.length} sugestão(ões)`));
  } else if (profile === "edital") {
    checks.push(check("documento de texto", analysis.doc_type === "text", "texto extraído"));
    checks.push(check("auditoria", (analysis.audit || "").trim().length > 50, "parecer disponível"));
    checks.push(check("resumo", !!analysis.summary, "resumo gerado"));
  } else if (profile === "termo_referencia") {
    checks.push(check("documento de texto", analysis.doc_type === "text", "texto extraído"));
    checks.push(check("auditoria", (analysis.audit || "").trim().length > 50, "parecer disponível"));
    checks.push(check("resumo", !!analysis.summary, "resumo gerado"));
    const models = analysis.text_models?.models || [];
    checks.push(
      check(
        "modelo TR/licitação",
        models.some((m) => ["termo_referencia", "edital_licitacao"].includes(m.id)) || !!analysis.text_models?.primary,
        "tipo exigente no conteúdo"
      )
    );
  } else if (profile === "proposta") {
    checks.push(check("documento de texto", analysis.doc_type === "text", "texto extraído"));
    checks.push(check("lacunas", Array.isArray(analysis.gaps), `${(analysis.gaps || []).length} lacuna(s)`));
    checks.push(
      check(
        "análise preditiva",
        analysis.predictive?.win_probability != null,
        `probabilidade ${analysis.predictive?.win_probability ?? "—"}%`
      )
    );
    checks.push(check("auditoria", (analysis.audit || "").trim().length > 50, "parecer disponível"));
    checks.push(
      check("sugestões de redação", (analysis.writing_suggestions || []).length > 0, "sugestões geradas")
    );
  } else if (profile === "plano") {
    checks.push(check("documento de texto", analysis.doc_type === "text", "texto extraído"));
    checks.push(check("auditoria", (analysis.audit || "").trim().length > 50, "parecer disponível"));
    checks.push(check("lacunas", Array.isArray(analysis.gaps), `${(analysis.gaps || []).length} lacuna(s)`));
  } else if (profile === "licenciamento") {
    checks.push(check("documento de texto", analysis.doc_type === "text", "texto extraído"));
    checks.push(check("auditoria", (analysis.audit || "").trim().length > 50, "parecer disponível"));
    checks.push(check("lacunas", Array.isArray(analysis.gaps), `${(analysis.gaps || []).length} lacuna(s)`));
    const models = analysis.text_models?.models || [];
    const eiaIds = new Set(["eia_estudo", "rima_relatorio", "eia_rima", "licenciamento_ambiental"]);
    checks.push(
      check(
        "tipo EIA/RIMA",
        models.some((m) => eiaIds.has(m.id)) || !!analysis.text_models?.primary,
        "modelo de licenciamento no conteúdo"
      )
    );
    checks.push(check("resumo", !!analysis.summary, "resumo gerado"));
  } else {
    checks.push(check("documento de texto", analysis.doc_type === "text", "texto extraído"));
    checks.push(check("resumo", !!analysis.summary, "resumo gerado"));
    checks.push(
      check(
        "auditoria ou lacunas",
        !!analysis.audit || Array.isArray(analysis.gaps),
        "análise estruturada"
      )
    );
  }

  return {
    profile,
    label: PROFILE_META[profile].label,
    certified: checks.every((c) => c.ok),
    checks,
  };
}

export function getProfileLabel(profile) {
  return PROFILE_META[profile]?.label || "Documento";
}

export function isExigenciaProfile(profile) {
  return EXIGENCIA_PROFILES.includes(profile);
}

export function findExigenciaDocument(documents = []) {
  const tr = documents.find((d) => inferDocumentProfile(d.filename, d.mime_type) === "termo_referencia");
  if (tr) return tr;
  return documents.find((d) => inferDocumentProfile(d.filename, d.mime_type) === "edital") || null;
}
