import { getDocumentAnalysis } from "./analysisCache";
import { isSpreadsheet, isTextDocument } from "./docHelpers";
import { inferDocumentProfile, getProfileLabel, isExigenciaProfile } from "./documentProfiles";
import { getTextStandardMeta } from "./textStandards";

/** @deprecated use inferDocumentProfile from documentProfiles */
export { inferDocumentProfile as inferDocumentRole } from "./documentProfiles";

function gapStats(gaps) {
  const list = gaps || [];
  const alta = list.filter((g) => /alta/i.test(g.severidade || "")).length;
  const ausente = list.filter((g) => /ausente/i.test(g.status || "")).length;
  return { total: list.length, alta, ausente };
}

/** Próximos passos para um único arquivo após análise automática. */
export function getDocumentWorkflowSteps(analysis, filename) {
  if (!analysis) return [];

  const isSheet =
    analysis.doc_type === "spreadsheet" || isSpreadsheet({ filename, mime_type: "" });

  if (isSheet) {
    const incidents = analysis.spreadsheet?.total_incidents ?? 0;
    const scenarios = analysis.spreadsheet?.scenarios?.length ?? 0;
    const writing = analysis.writing_suggestions?.length ?? 0;
    return [
      {
        order: 1,
        id: "spreadsheets",
        label: "Explorar dados e cenários",
        description:
          incidents > 0
            ? `${incidents} ocorrência(s) e ${scenarios} cenário(s) de emergência mapeados.`
            : "Revise estatísticas e mapa de risco da planilha.",
        path: "/spreadsheets",
        state: { filename },
        primary: true,
      },
      ...(writing > 0
        ? [
            {
              order: 2,
              id: "writer",
              label: "Redigir trechos do PAE",
              description: `${writing} sugestão(ões) de redação com base nos cenários.`,
              path: "/writer",
              state: { filename },
            },
          ]
        : []),
    ];
  }

  const { total: gapCount, alta, ausente } = gapStats(analysis.gaps);
  const writing = analysis.writing_suggestions?.length ?? 0;
  const winProb = analysis.predictive?.win_probability;

  const steps = [];

  if (analysis.audit) {
    steps.push({
      order: 1,
      id: "auditor",
      label: "Revisar auditoria",
      description: "Contradições, evidências fracas e recomendações prioritárias.",
      path: "/auditor",
      state: { filename },
      primary: gapCount === 0 && !writing,
    });
  }

  if (gapCount > 0) {
    steps.push({
      order: steps.length + 1,
      id: "gaps",
      label: "Ver lacunas técnicas",
      description: `${gapCount} lacuna(s)${alta ? ` — ${alta} de alta severidade` : ""}${ausente ? `, ${ausente} ausente(s)` : ""}.`,
      path: "/gaps",
      state: { filename },
      primary: alta > 0 || ausente > 0,
    });
  }

  if (writing > 0) {
    steps.push({
      order: steps.length + 1,
      id: "writer",
      label: "Redigir correções",
      description: `${writing} trecho(s) sugerido(s) para complementar o documento.`,
      path: "/writer",
      state: { filename },
      primary: alta > 0 || ausente > 0,
    });
  }

  if (analysis.predictive && winProb != null) {
    steps.push({
      order: steps.length + 1,
      id: "predictive",
      label: "Simular chance de aprovação",
      description: `Probabilidade estimada atual: ${winProb}%.`,
      path: "/predictive",
      state: { filename },
    });
  }

  if (!steps.some((s) => s.primary) && steps.length) {
    steps[0].primary = true;
  }

  return steps;
}

/** Etapas exibidas durante o processamento (pipeline padrão). */
export const ANALYSIS_PIPELINE_STEPS = [
  { id: "extract", label: "Extrair e indexar o conteúdo", detail: "Leitura do arquivo e preparação do texto." },
  { id: "precision", label: "Cruzar evidências no documento", detail: "Prazos, contradições e trechos com evidência literal." },
  { id: "gaps", label: "Detectar lacunas e riscos", detail: "Conformidade regulatória e itens ausentes." },
  { id: "sequence", label: "Montar sequência de tarefas", detail: "Prioridades, alertas e próximas ações." },
];

/**
 * Sequência completa pós-análise: essencial → atenção → ações.
 * Baseada no estado atual do documento (precision, gaps, marcas, preditiva).
 */
export function buildAnalysisTaskSequence(analysis, filename, docMeta = {}) {
  if (!analysis) {
    return { essential: [], attention: [], actions: [], all: [], filename };
  }

  const tasks = [];
  let order = 1;
  const push = (task) => {
    tasks.push({ ...task, order: order++ });
  };

  const isSheet =
    analysis.doc_type === "spreadsheet" ||
    isSpreadsheet({ filename, mime_type: docMeta.mime_type || "" });

  const profile = inferDocumentProfile(filename, docMeta.mime_type);
  const profileLabel = getProfileLabel(profile);

  push({
    phase: "essential",
    status: "info",
    id: "profile",
    title: "Perfil identificado",
    detail: `${profileLabel} — critérios de análise ajustados a este tipo de documento.`,
  });

  const editalCompliance = analysis.edital_compliance || docMeta.edital_compliance;
  if (!isSheet && editalCompliance) {
    if (editalCompliance.needs_edital) {
      push({
        phase: "essential",
        status: "alert",
        id: "edital-missing",
        title: "Associe o Edital ou TR",
        detail:
          "Envie ou selecione o Edital/Termo de Referência para verificar se este documento atende às exigências.",
        path: "/documents",
        primary: true,
      });
    } else if (editalCompliance.linked_exigencia) {
      const issues = (editalCompliance.non_compliant_count || 0) + (editalCompliance.partial_count || 0);
      push({
        phase: issues > 0 ? "attention" : "essential",
        status: issues > 0 ? "warning" : "ok",
        id: "edital-compliance",
        title: `Conformidade com ${editalCompliance.linked_label || "edital"}`,
        detail: editalCompliance.message || `Comparado com «${editalCompliance.linked_exigencia}».`,
        path: "/documents",
      });
      (editalCompliance.annotations || [])
        .filter((a) => a.type === "non_compliant")
        .slice(0, 3)
        .forEach((a, i) => {
          push({
            phase: "attention",
            status: "alert",
            id: `edital-gap-${i}`,
            title: "Não atende ao edital",
            detail: `${a.exigencia}${a.nota ? ` — ${a.nota}` : ""}`,
          });
        });
      (editalCompliance.annotations || [])
        .filter((a) => a.type === "partial")
        .slice(0, 2)
        .forEach((a, i) => {
          push({
            phase: "attention",
            status: "warning",
            id: `edital-partial-${i}`,
            title: "Atendimento parcial",
            detail: `${a.exigencia}${a.sugestao ? ` — ${a.sugestao}` : ""}`,
          });
        });
    }
  } else if (!isSheet && !isExigenciaProfile(profile) && profile !== "planilha") {
    // Sem bloco edital_compliance: análise antiga ou ainda não processada — não alarmar se edital pode existir no projeto
  }

  if (!isSheet) {
    const stdMeta = getTextStandardMeta(docMeta.text_standard, profile);
    const compliance = docMeta.text_standard_compliance;
    const score = compliance?.score;
    const pending = compliance?.pending;
    if (stdMeta.effectiveId !== "none") {
      push({
        phase: "essential",
        status: pending ? "warning" : score != null && score >= 70 ? "ok" : "info",
        id: "text-standard",
        title: `Norma de texto: ${stdMeta.label}`,
        detail: [
          stdMeta.isSuggested ? "Sugerida automaticamente pelo perfil do documento." : "Norma definida manualmente.",
          score != null ? `Conformidade estimada: ${score}%.` : "Revise estrutura e formatação conforme a norma.",
          pending ? "Itens pendentes — abra Normas de texto no gerenciador." : null,
        ]
          .filter(Boolean)
          .join(" "),
        path: "/documents",
      });
    }

    const tm = docMeta.text_models || analysis?.text_models;
    if (tm?.models?.length) {
      const labels = tm.models.slice(0, 3).map((m) => `${m.label} (${m.confidence}%)`).join(", ");
      push({
        phase: "essential",
        status: "info",
        id: "text-models",
        title: "Tipos de texto identificados",
        detail: `O conteúdo corresponde a: ${labels}.${tm.categories?.length > 1 ? ` Categorias: ${tm.categories.join(", ")}.` : ""}`,
        path: "/documents",
      });
    }

    const es = docMeta.enterprise_sectors || analysis?.enterprise_sectors;
    if (es?.sectors?.length) {
      const labels = es.sectors.slice(0, 3).map((s) => `${s.label} (${s.confidence}%)`).join(", ");
      push({
        phase: "essential",
        status: "info",
        id: "enterprise-sector",
        title: "Tipo de empreendimento",
        detail: `Setor identificado: ${labels}. Critérios de EIA/RIMA ajustados a este empreendimento.`,
        path: "/documents",
      });
    }
  }

  if (analysis.analyzed_at) {
    const when = new Date(analysis.analyzed_at);
    const whenStr = Number.isNaN(when.getTime())
      ? "agora"
      : when.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
    push({
      phase: "essential",
      status: "info",
      id: "freshness",
      title: "Análise atualizada",
      detail: `Resultados gerados em ${whenStr}, refletindo o conteúdo vigente do arquivo.`,
    });
  }

  if (analysis.precision?.overall_confidence != null) {
    const conf = Math.round(analysis.precision.overall_confidence * 100);
    const critical = analysis.precision.high_severity_count || 0;
    push({
      phase: "essential",
      status: critical > 0 ? "warning" : "ok",
      id: "confidence",
      title: "Confiança da análise",
      detail: `${conf}% de confiança · ${analysis.precision.findings_count || 0} achado(s) com evidência no texto${critical ? ` (${critical} crítico(s))` : ""}.`,
    });
  } else if (analysis.summary) {
    push({
      phase: "essential",
      status: "info",
      id: "summary",
      title: "Resumo da análise",
      detail: analysis.summary,
    });
  }

  if (!isSheet && analysis.predictive?.win_probability != null) {
    const wp = analysis.predictive.win_probability;
    push({
      phase: "essential",
      status: wp < 50 ? "alert" : wp < 70 ? "warning" : "ok",
      id: "approval",
      title: "Chance estimada de aprovação",
      detail: `${wp}% com base no conteúdo atual${wp < 60 ? " — priorize correções antes do envio." : "."}`,
    });
  }

  if (isSheet) {
    const inc = analysis.spreadsheet?.total_incidents ?? 0;
    const scen = analysis.spreadsheet?.scenarios?.length ?? 0;
    push({
      phase: "essential",
      status: inc > 5 ? "warning" : "info",
      id: "sheet-stats",
      title: "Dados da planilha",
      detail: `${inc} ocorrência(s) registrada(s) · ${scen} cenário(s) de emergência mapeado(s).`,
    });
  } else {
    const { total: gapCount, alta } = gapStats(analysis.gaps);
    if (gapCount > 0) {
      push({
        phase: "essential",
        status: alta > 0 ? "warning" : "info",
        id: "gaps-count",
        title: "Lacunas detectadas",
        detail: `${gapCount} lacuna(s) no documento${alta ? `, sendo ${alta} de alta severidade` : ""}.`,
      });
    }
  }

  const marks = analysis.revision_marks || [];
  const altaMarks = marks.filter((m) => /alta/i.test(m.severity || ""));
  altaMarks.slice(0, 4).forEach((m, i) => {
    push({
      phase: "attention",
      status: "alert",
      id: `mark-${i}`,
      title: "Revisar no texto",
      detail: m.reason || "Trecho precisa de correção.",
      excerpt: m.text?.length > 70 ? `${m.text.slice(0, 70)}…` : m.text,
    });
  });

  (analysis.gaps || [])
    .filter((g) => /alta/i.test(g.severidade || ""))
    .slice(0, 3)
    .forEach((g, i) => {
      const key = (g.modulo || "") + (g.descricao || "");
      if (tasks.some((t) => t.id === `gap-att-${key}`)) return;
      push({
        phase: "attention",
        status: "alert",
        id: `gap-att-${i}`,
        title: g.modulo || "Lacuna crítica",
        detail: g.descricao || g.solucao || "Complementar este módulo no documento.",
      });
    });

  (analysis.predictive?.drivers || [])
    .filter((d) => d.positive === false && Math.abs(d.impact || 0) >= 10)
    .slice(0, 2)
    .forEach((d, i) => {
      push({
        phase: "attention",
        status: "warning",
        id: `driver-${i}`,
        title: d.name || "Fator de risco",
        detail: d.reason || "Impacto negativo na aprovação.",
      });
    });

  if (marks.length > 0) {
    push({
      phase: "attention",
      status: "warning",
      id: "marks-total",
      title: `${marks.length} trecho(s) marcados para revisão`,
      detail: "Abra o preview do documento — destaques em amarelo e sublinhado.",
    });
  }

  getDocumentWorkflowSteps(analysis, filename).forEach((step) => {
    push({
      phase: "action",
      status: "todo",
      id: `action-${step.id}`,
      title: step.label,
      detail: step.description,
      path: step.path,
      state: step.state,
      primary: step.primary,
    });
  });

  if (!tasks.some((t) => t.phase === "action")) {
    push({
      phase: "action",
      status: "todo",
      id: "action-documents",
      title: "Abrir documento",
      detail: "Revise o conteúdo e as marcações de atenção no preview.",
      path: "/documents",
      primary: true,
    });
  }

  const essential = tasks.filter((t) => t.phase === "essential");
  const attention = tasks.filter((t) => t.phase === "attention");
  const actions = tasks.filter((t) => t.phase === "action");
  const all = tasks.slice(0, 12);

  return { essential, attention, actions, all, filename };
}

/** Fluxo do projeto após adicionar um ou mais arquivos. */
export function getProjectWorkflowSteps(documents, addedFilenames = []) {
  const all = documents || [];
  const textDocs = all.filter(isTextDocument);
  const sheets = all.filter(isSpreadsheet);

  const exigenciaDocs = textDocs.filter((d) => isExigenciaProfile(inferDocumentProfile(d.filename, d.mime_type)));
  const propostas = textDocs.filter((d) => inferDocumentProfile(d.filename, d.mime_type) === "proposta");

  const addedSet = new Set(addedFilenames);
  const addedText = textDocs.filter((d) => addedSet.has(d.filename));
  const addedSheets = sheets.filter((d) => addedSet.has(d.filename));

  const steps = [];
  let order = 1;

  const push = (step) => {
    steps.push({ ...step, order: order++ });
  };

  const compareDocs = textDocs.filter(
    (d) => !isExigenciaProfile(inferDocumentProfile(d.filename, d.mime_type))
  );

  if (exigenciaDocs.length === 0 && compareDocs.length > 0) {
    const justAdded = compareDocs.some((d) => addedSet.has(d.filename));
    push({
      id: "add-edital",
      label: "Enviar ou vincular Edital / TR",
      description: "O edital é a base para verificar se os documentos atendem às exigências.",
      path: "/documents",
      primary: justAdded,
    });
  }

  // Cruzamento TR/edital × proposta
  if (exigenciaDocs.length >= 1 && propostas.length >= 1) {
    const tr = exigenciaDocs.find((d) => inferDocumentProfile(d.filename, d.mime_type) === "termo_referencia");
    const edital = exigenciaDocs.find((d) => inferDocumentProfile(d.filename, d.mime_type) === "edital");
    const exigencia = (tr || edital || exigenciaDocs[0]).filename;
    const proposta = propostas[propostas.length - 1].filename;
    const exigenciaLabel = tr ? "termo de referência" : edital ? "edital" : "documento exigente";
    const justAddedPair =
      addedSet.has(exigencia) || addedSet.has(proposta) || addedText.length >= 2;

    push({
      id: "matrix",
      label: `Cruzar ${exigenciaLabel} e proposta`,
      description: "Gere a matriz de atendimento exigência por exigência.",
      path: "/matrix",
      state: { edital: exigencia, proposta },
      primary: justAddedPair && addedSheets.length === 0,
    });
  }

  // Duas versões de proposta
  if (propostas.length >= 2) {
    const v1 = propostas.find((p) => /v1|_v1/i.test(p.filename))?.filename || propostas[0].filename;
    const v2 =
      propostas.find((p) => /v2|revisad/i.test(p.filename))?.filename ||
      propostas[propostas.length - 1].filename;

    if (v1 !== v2) {
      push({
        id: "compare",
        label: "Comparar versões da proposta",
        description: "Veja o que mudou entre as revisões e o impacto das alterações.",
        path: "/compare",
        state: { fileA: v1, fileB: v2 },
      });
    }
  }

  // Foco na proposta mais recente ou no texto recém-adicionado
  const focusText =
    addedText.find((d) => inferDocumentProfile(d.filename, d.mime_type) === "proposta") ||
    addedText.find((d) => isTextDocument(d)) ||
    propostas[propostas.length - 1] ||
    textDocs[textDocs.length - 1];

  if (focusText) {
    const cached = getDocumentAnalysis(focusText.filename);
    if (cached) {
      getDocumentWorkflowSteps(cached, focusText.filename).forEach((s) => {
        if (!steps.some((x) => x.id === s.id)) {
          push({ ...s, primary: s.primary && addedSet.has(focusText.filename) });
        }
      });
    }
  }

  // Planilha recém-adicionada
  const focusSheet = addedSheets[addedSheets.length - 1] || sheets[sheets.length - 1];
  if (focusSheet && (addedSet.has(focusSheet.filename) || addedFilenames.length === 0)) {
    const cached = getDocumentAnalysis(focusSheet.filename);
    if (cached && !steps.some((s) => s.id === "spreadsheets")) {
      getDocumentWorkflowSteps(cached, focusSheet.filename).forEach((s) => {
        if (!steps.some((x) => x.id === s.id)) {
          push({ ...s, primary: addedSet.has(focusSheet.filename) && textDocs.length === 0 });
        }
      });
    }
  }

  if (!steps.some((s) => s.primary) && steps.length) {
    steps[0].primary = true;
  }

  return steps;
}

export function describeUploadSession(filenames, documents) {
  const n = filenames.length;
  if (n === 0) return "Documentos processados.";

  const roles = filenames.map((f) => inferDocumentProfile(f));
  const hasExigencia = roles.some((r) => isExigenciaProfile(r));
  const hasProposta = roles.includes("proposta");
  const hasSheet = roles.includes("planilha");

  if (hasExigencia && hasProposta) {
    const hasTr = roles.includes("termo_referencia");
    return `${n} arquivo(s) adicionado(s). ${hasTr ? "Termo de referência" : "Edital"} e proposta detectados — o próximo passo é cruzar os documentos.`;
  }
  if (hasSheet && !hasProposta && !hasExigencia) {
    return `${n} planilha(s) adicionada(s). Revise cenários de emergência e redija trechos do PAE.`;
  }
  if (hasProposta) {
    return `${n} proposta(s) adicionada(s). Lacunas e sugestões de redação já estão disponíveis.`;
  }
  if (n === 1) {
    const analysis = getDocumentAnalysis(filenames[0]);
    if (analysis?.summary) return analysis.summary;
  }
  return `${n} arquivo(s) enviado(s) e analisado(s). Siga os passos abaixo.`;
}

export function navigateWorkflowStep(navigate, step) {
  if (!step?.path) return;
  navigate(step.path, { state: step.state || {} });
}
