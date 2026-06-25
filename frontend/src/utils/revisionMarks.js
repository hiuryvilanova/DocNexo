/**
 * Trechos do documento que precisam revisão — destaque amarelo + sublinhado na UI.
 * Usa revision_marks da análise ou recalcula no cliente.
 */

const SEVERITY_ORDER = { alta: 0, media: 1, média: 1, baixa: 2 };

function norm(s) {
  return (s || "").toLowerCase();
}

function hasText(text, phrase) {
  return norm(text).includes(norm(phrase));
}

function addMark(list, seen, text, phrase, reason, severity, type) {
  if (!phrase || phrase.trim().length < 4) return;
  const key = phrase.toLowerCase().trim();
  if (seen.has(key)) return;
  if (!hasText(text, phrase)) return;
  seen.add(key);
  list.push({ text: phrase, reason, severity: severity === "média" ? "media" : severity, type });
}

/** Recalcula marcas no cliente (espelha backend para modo offline). */
export function computeRevisionMarks(docText, analysis) {
  if (analysis?.revision_marks?.length) {
    return analysis.revision_marks;
  }
  if (!docText?.trim()) return [];

  const audit = analysis?.audit || "";
  const gaps = analysis?.gaps || [];
  const marks = [];
  const seen = new Set();
  const tl = norm(docText);

  if (hasText(docText, "15 dias") && hasText(docText, "45 dias")) {
    addMark(marks, seen, docText, "15 dias", "Prazo divergente com o cronograma (15 vs 45 dias).", "alta", "contradiction");
  } else if (hasText(docText, "15 dias")) {
    addMark(marks, seen, docText, "15 dias", "Confirme alinhamento com o cronograma geral.", "media", "contradiction");
  }

  if (hasText(docText, "frota própria") && (tl.includes("sinapi") || tl.includes("locação") || tl.includes("locacao"))) {
    addMark(marks, seen, docText, "frota própria", "Contradição: frota própria vs locação Sinapi.", "alta", "contradiction");
  }

  const weak = [
    ["inspeções visuais quinzenais", "Monitoramento apenas visual — falta instrumentação.", "media"],
    ["será feito o monitoramento", "Monitoramento sem metodologia detalhada.", "media"],
    ["conforme as normas da ABNT", "Referência genérica — cite a norma (ex. NBR 10.151).", "media"],
    ["combate a incêndios de pequenas proporções", "PAE simplificado — revisar emergência ferroviária.", "alta"],
    ["gramíneas hidrossemeadas", "Controle erosivo possivelmente insuficiente.", "media"],
    ["plantio de gramíneas", "Metodologia erosiva pode não atender o edital.", "media"],
  ];
  weak.forEach(([p, r, s]) => addMark(marks, seen, docText, p, r, s, "evidence"));

  gaps.forEach((gap) => {
    const st = norm(gap.status);
    if (st !== "ausente" && st !== "incompleto") return;
    const sev = norm(gap.severidade) === "alta" ? "alta" : "media";
    const modulo = gap.modulo || "Módulo";
    const desc = gap.descricao || "Revisar trecho relacionado.";
    ["descarrilamento", "ruído", "ruido", "monitoramento", "cronograma", "matriz", "relatório", "relatorio"].forEach((kw) => {
      if (norm(modulo).includes(kw) || norm(desc).includes(kw)) {
        const re = new RegExp(`[^.!?]*${kw}[^.!?]*[.!?]?`, "i");
        const m = docText.match(re);
        if (m?.[0]?.trim().length > 15) {
          const snippet = m[0].trim().slice(0, 90);
          addMark(marks, seen, docText, snippet, `${modulo}: ${desc}`, sev, "gap");
        }
      }
    });
  });

  if (audit && (norm(audit).includes("divergência") || norm(audit).includes("contradi"))) {
    addMark(marks, seen, docText, "supressão de vegetação", "Auditoria: divergência de prazos neste tema.", "alta", "audit");
  }

  marks.sort((a, b) => {
    const sa = SEVERITY_ORDER[a.severity] ?? 9;
    const sb = SEVERITY_ORDER[b.severity] ?? 9;
    if (sa !== sb) return sa - sb;
    return b.text.length - a.text.length;
  });

  return marks.slice(0, 25);
}

/** Divide o texto em segmentos para renderização com <mark>. */
export function buildHighlightSegments(text, marks) {
  const MAX_PREVIEW = 80_000;
  if (!text) {
    return [{ text: "", mark: null }];
  }
  const displayText =
    text.length > MAX_PREVIEW
      ? `${text.slice(0, MAX_PREVIEW)}\n\n[… visualização limitada a ${MAX_PREVIEW.toLocaleString("pt-BR")} caracteres …]`
      : text;

  if (!marks?.length) {
    return [{ text: displayText, mark: null }];
  }

  const occurrences = [];
  const tl = displayText.toLowerCase();

  marks.forEach((mark) => {
    const needle = mark.text;
    if (!needle) return;
    const nl = needle.toLowerCase();
    let from = 0;
    while (from < tl.length) {
      const idx = tl.indexOf(nl, from);
      if (idx === -1) break;
      occurrences.push({
        start: idx,
        end: idx + needle.length,
        mark,
        len: needle.length,
      });
      from = idx + 1;
    }
  });

  if (!occurrences.length) {
    return [{ text: displayText, mark: null }];
  }

  occurrences.sort((a, b) => a.start - b.start || b.len - a.len);

  const merged = [];
  for (const occ of occurrences) {
    const last = merged[merged.length - 1];
    if (last && occ.start < last.end) {
      if (occ.len > last.len) merged[merged.length - 1] = occ;
      continue;
    }
    merged.push(occ);
  }

  const segments = [];
  let cursor = 0;
  merged.forEach((occ) => {
    if (occ.start > cursor) {
      segments.push({ text: displayText.slice(cursor, occ.start), mark: null });
    }
    segments.push({ text: displayText.slice(occ.start, occ.end), mark: occ.mark });
    cursor = occ.end;
  });
  if (cursor < displayText.length) {
    segments.push({ text: displayText.slice(cursor), mark: null });
  }
  return segments;
}

export function revisionSummary(marks) {
  if (!marks?.length) return null;
  const alta = marks.filter((m) => m.severity === "alta").length;
  return {
    total: marks.length,
    alta,
    message:
      alta > 0
        ? `${marks.length} trecho(s) precisam de revisão (${alta} crítico(s)).`
        : `${marks.length} trecho(s) destacados para revisão.`,
  };
}
