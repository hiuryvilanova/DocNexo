/** Formatação de datas e rótulos para o painel de atividade. */

export function formatDocDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export function formatDocDateShort(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}

export function activitySortKey(item) {
  const t = item.last_edited_at || item.analyzed_at || item.created_at;
  return t ? new Date(t).getTime() : 0;
}

export function buildActivityBadges(item) {
  const badges = [];
  if (item.is_altered) badges.push({ label: "Alterado", tone: "warning" });
  if (item.has_analysis) badges.push({ label: "Analisado", tone: "success" });
  if (item.is_reference_standard) badges.push({ label: "Padrão", tone: "reference" });
  if (item.gaps_alta_count > 0) badges.push({ label: `${item.gaps_alta_count} lacuna(s) alta`, tone: "alert" });
  if (item.revision_marks_count > 0) badges.push({ label: `${item.revision_marks_count} revisão(ões)`, tone: "warning" });
  return badges;
}

export function activityHeadline(item) {
  const parts = [];
  if (item.is_altered && item.version_count > 1) {
    parts.push(`${item.version_count} versões`);
  }
  if (item.last_edited_at) {
    parts.push(`editado em ${formatDocDateShort(item.last_edited_at)}`);
  } else if (item.analyzed_at) {
    parts.push(`analisado em ${formatDocDateShort(item.analyzed_at)}`);
  }
  if (item.win_probability != null) {
    parts.push(`${item.win_probability}% aprovação`);
  }
  return parts.join(" · ") || "Sem alterações registradas";
}
