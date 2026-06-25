/** Normaliza linhas de planilha vindas da API para exibição na grade. */

const SEV_KEYS = ["severidade", "gravidade", "impacto", "classe", "categoria"];
const LOC_KEYS = ["local", "pátio", "patio", "trecho", "km", "rodovia", "ferrovia", "localização", "localizacao"];
const TYPE_KEYS = ["tipo", "acidente", "incidente", "evento", "descrição", "descricao", "causa"];

function findCol(columns, keys) {
  if (!columns?.length) return null;
  const lower = columns.map((c) => ({ raw: c, n: String(c).toLowerCase() }));
  for (const key of keys) {
    const hit = lower.find((c) => c.n.includes(key));
    if (hit) return hit.raw;
  }
  return null;
}

export function normalizeSpreadsheetRows(stats) {
  if (!stats?.rows?.length) return { rows: [], columns: [] };
  const columns = stats.columns || Object.keys(stats.rows[0] || {});
  return { rows: stats.rows, columns };
}

export function getSpreadsheetMetrics(stats, rows) {
  const bySev = stats?.by_severity || [];
  const alta = bySev.find((s) => /alta/i.test(s.severity))?.count;
  const severeCount =
    alta ??
    rows.filter((r) =>
      Object.values(r).some((v) => /alta|crític|critica|catastr/i.test(String(v)))
    ).length;

  const topLocation = stats?.by_location?.[0]?.location || "—";
  const topLocationCount = stats?.by_location?.[0]?.count || 0;

  return {
    total: stats?.total_incidents ?? rows.length,
    severeCount,
    topLocation,
    topLocationCount,
  };
}

export function rowMatchesSearch(row, term, columns) {
  if (!term) return true;
  const t = term.toLowerCase();
  const vals = columns?.length ? columns.map((c) => row[c]) : Object.values(row);
  return vals.some((v) => String(v ?? "").toLowerCase().includes(t));
}

export function inferSpreadsheetColumns(columns) {
  return {
    severity: findCol(columns, SEV_KEYS),
    location: findCol(columns, LOC_KEYS),
    type: findCol(columns, TYPE_KEYS),
  };
}
