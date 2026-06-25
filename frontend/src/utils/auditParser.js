/**
 * Extrai seções estruturadas de um relatório de auditoria em markdown.
 */

function extractBullets(sectionText) {
  const items = [];
  const lines = sectionText.split("\n");
  let current = null;

  for (const line of lines) {
    const bulletMatch = line.match(/^\*\s+\*\*(.+?)\*\*[:\s]*(.*)$/);
    const numberedMatch = line.match(/^\d+\.\s+\*\*(.+?)\*\*[:\s]*(.*)$/);
    const simpleBullet = line.match(/^\*\s+(.+)$/);

    if (bulletMatch) {
      if (current) items.push(current);
      current = { title: bulletMatch[1].trim(), body: bulletMatch[2].trim() };
    } else if (numberedMatch) {
      if (current) items.push(current);
      current = { title: numberedMatch[1].trim(), body: numberedMatch[2].trim() };
    } else if (simpleBullet && current) {
      current.body += (current.body ? " " : "") + simpleBullet[1].trim();
    } else if (line.trim() && current && !line.startsWith("#")) {
      current.body += (current.body ? " " : "") + line.trim();
    }
  }
  if (current) items.push(current);
  return items;
}

function splitSections(markdown) {
  const text = markdown || "";
  const sections = { contradictions: "", evidence: "", recommendations: "", raw: text };

  const parts = text.split(/(?=####\s+\d+\.)/);
  for (const part of parts) {
    const lower = part.toLowerCase();
    if (lower.includes("inconsist") || lower.includes("contradi")) {
      sections.contradictions = part;
    } else if (lower.includes("evidência") || lower.includes("evidencia") || lower.includes("metodologia")) {
      sections.evidence = part;
    } else if (lower.includes("recomend") || lower.includes("ajuste") || lower.includes("corretiv")) {
      sections.recommendations = part;
    }
  }

  if (!sections.contradictions && !sections.evidence && !sections.recommendations) {
    sections.contradictions = text;
  }

  return sections;
}

export function parseAuditReport(markdown) {
  const sections = splitSections(markdown);
  const contradictions = extractBullets(sections.contradictions);
  const evidence = extractBullets(sections.evidence);
  const recommendations = extractBullets(sections.recommendations);

  const critical = /crític|critico|grave|reprov|desclassif/i.test(markdown);
  const hasIssues = contradictions.length + evidence.length > 0;

  return {
    contradictions,
    evidence,
    recommendations,
    status: hasIssues ? (critical ? "critical" : "warning") : "ok",
    statusLabel: hasIssues
      ? critical
        ? "Auditoria concluída: atenção necessária"
        : "Auditoria concluída: revisar pontos identificados"
      : "Auditoria concluída: sem alertas críticos",
    summary:
      contradictions.length || evidence.length
        ? `${contradictions.length} inconsistência(s) e ${evidence.length} ponto(s) de evidência fraca identificados.`
        : "Revise o parecer completo abaixo para detalhes.",
    raw: markdown,
  };
}

export function gapsToGraph(gaps) {
  if (!gaps?.length) {
    return { reqNodes: [], propNodes: [], links: [] };
  }

  const spacing = Math.min(55, Math.max(42, 280 / gaps.length));
  const reqNodes = gaps.map((gap, i) => {
    const status =
      gap.status === "Ausente" ? "gap" : gap.status === "Incompleto" ? "partial" : "matched";
    const score =
      gap.severidade === "Alta" ? 15 : gap.severidade === "Média" || gap.severidade === "Media" ? 45 : 75;
    return {
      id: `gap-${i}`,
      label: (gap.modulo || "Módulo").slice(0, 28),
      x: 60,
      y: 35 + i * spacing,
      status,
      desc: gap.descricao || "",
      match: gap.solucao || gap.status || "",
      score,
      gap,
    };
  });

  const centerY = 35 + ((gaps.length - 1) * spacing) / 2;
  const propNodes = [
    {
      id: "doc",
      label: "Documento analisado",
      x: 440,
      y: centerY,
      desc: "Proposta ou relatório verificado nesta análise.",
    },
  ];

  const links = reqNodes.map((node) => ({
    from: node.id,
    to: "doc",
    status: node.status,
  }));

  return { reqNodes, propNodes, links };
}

export function computeComplianceScore(gaps) {
  if (!gaps?.length) return 100;
  const weights = { Alta: 3, Média: 2, Media: 2, Baixa: 1 };
  const penalty = gaps.reduce((sum, g) => sum + (weights[g.severidade] || 2), 0);
  const maxPenalty = gaps.length * 3;
  return Math.max(0, Math.min(100, Math.round(100 - (penalty / maxPenalty) * 100)));
}
