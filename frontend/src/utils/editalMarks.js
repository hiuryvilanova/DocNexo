/**
 * Destaques no preview para exigências do edital não atendidas ou parciais.
 */

function norm(s) {
  return (s || "").toLowerCase().trim();
}

function hasText(text, phrase) {
  if (!phrase || phrase.length < 4) return false;
  return norm(text).includes(norm(phrase));
}

function addMark(list, seen, text, phrase, reason, severity, type) {
  if (!phrase || phrase.trim().length < 4) return;
  const key = phrase.toLowerCase().trim();
  if (seen.has(key)) return;
  if (!hasText(text, phrase)) return;
  seen.add(key);
  list.push({ text: phrase, reason, severity, type });
}

export function computeEditalMarks(docText, analysis) {
  const compliance = analysis?.edital_compliance;
  const annotations = compliance?.annotations || [];
  if (!docText?.trim() || !annotations.length) return [];

  const marks = [];
  const seen = new Set();

  for (const ann of annotations) {
    if (ann.type === "ok") continue;
    const severity = ann.type === "non_compliant" ? "alta" : "media";
    const reason = [ann.exigencia, ann.nota || ann.evidencia].filter(Boolean).join(" — ");
    const candidates = [ann.local, ann.evidencia]
      .filter((p) => p && p !== "Não Localizado" && p.length >= 4);

    for (const phrase of candidates) {
      addMark(marks, seen, docText, phrase.slice(0, 120), reason, severity, "edital");
    }

    if (ann.exigencia && ann.exigencia.length >= 8) {
      const words = ann.exigencia.split(/\s+/).slice(0, 6).join(" ");
      if (words.length >= 10) {
        addMark(marks, seen, docText, words, reason, severity, "edital");
      }
    }
  }

  return marks.slice(0, 20);
}

export function editalMarksSummary(marks) {
  if (!marks?.length) return null;
  const alta = marks.filter((m) => m.severity === "alta").length;
  return {
    total: marks.length,
    alta,
    message:
      alta > 0
        ? `${marks.length} trecho(s) ligados a pendências do edital (${alta} crítico(s)).`
        : `${marks.length} trecho(s) destacados por conformidade com o edital.`,
  };
}
