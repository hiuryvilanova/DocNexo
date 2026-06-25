import {
  MOCK_DOCUMENTS,
  MOCK_COMPARE_RESULT,
  MOCK_MATRIX_RESULT,
  MOCK_GAPS_RESULT,
  MOCK_SPREADSHEET_DATA,
  MOCK_AUDIT_REPORT,
  MOCK_WRITING_RESULT,
  buildWritingSuggestions,
} from "./mockData";
import { isSpreadsheet } from "./docHelpers";
import { inferDocumentProfile } from "./documentProfiles";
import { setDocumentAnalysis, setBulkDocumentAnalyses } from "./analysisCache";
import { mapWithConcurrency } from "./concurrency";

const API_BASE_URL = import.meta.env.VITE_API_URL || "/api";

let localSimulatedDocs = [...MOCK_DOCUMENTS];
let appSettings = {
  simulationMode: true,
  ollamaUrl: "http://localhost:11434",
  ollamaModel: "llama3",
  useHuggingFace: false,
  hfToken: "",
  hfModel: "meta-llama/Meta-Llama-3-8B-Instruct",
};

let _backendOnlineCache = null;
let _backendOnlineCacheAt = 0;

export const getAuthToken = () => localStorage.getItem("docnexo_auth_token") || "";
export const setAuthToken = (token) => {
  if (token) localStorage.setItem("docnexo_auth_token", token);
  else localStorage.removeItem("docnexo_auth_token");
};

export const getActiveProjectId = () => localStorage.getItem("docnexo_project_id") || "";
export const setActiveProjectId = (projId) => {
  if (projId) localStorage.setItem("docnexo_project_id", projId);
  else localStorage.removeItem("docnexo_project_id");
};

const getHeaders = (extraHeaders = {}) => {
  const headers = { ...extraHeaders };
  const token = getAuthToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const projId = getActiveProjectId();
  if (projId) headers["X-Project-ID"] = projId;
  return headers;
};

export const getSettings = () => {
  const saved = localStorage.getItem("docnexo_settings");
  if (saved) {
    try {
      appSettings = { ...appSettings, ...JSON.parse(saved) };
    } catch (e) {
      console.error("Error parsing settings", e);
    }
  }
  return appSettings;
};

export const saveSettings = (newSettings) => {
  appSettings = { ...appSettings, ...newSettings };
  localStorage.setItem("docnexo_settings", JSON.stringify(appSettings));
  return appSettings;
};

async function isBackendOnline() {
  const now = Date.now();
  if (_backendOnlineCache !== null && now - _backendOnlineCacheAt < 15000) {
    return _backendOnlineCache;
  }
  try {
    const res = await fetch(`${API_BASE_URL}/health`, { signal: AbortSignal.timeout(4000) });
    _backendOnlineCache = res.ok;
  } catch {
    _backendOnlineCache = false;
  }
  _backendOnlineCacheAt = now;
  return _backendOnlineCache;
}

function useOfflineMocks() {
  return getSettings().simulationMode;
}

async function parseErrorResponse(res) {
  try {
    const data = await res.json();
    if (typeof data.detail === "string") return data.detail;
    if (Array.isArray(data.detail)) return data.detail.map((d) => d.msg || d).join(", ");
    return data.message || `Erro do servidor (${res.status})`;
  } catch {
    return `Erro do servidor (${res.status})`;
  }
}

async function apiFetch(url, options = {}) {
  const res = await fetch(url, options);

  if (res.status === 401) {
    setAuthToken("");
    localStorage.removeItem("docnexo_username");
    throw new Error("Sessão expirada. Faça login novamente.");
  }

  if (!res.ok) {
    throw new Error(await parseErrorResponse(res));
  }

  return res;
}

const mapSimDocs = () =>
  localSimulatedDocs.map((d) => ({
    filename: d.filename,
    mime_type: d.mime_type,
    size: d.size,
    has_data: isSpreadsheet(d),
  }));

export const checkBackendHealth = async () => {
  const online = await isBackendOnline();
  return { online };
};

export const loginUser = async (username, password) => {
  const res = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorResponse(res));
  }
  const data = await res.json();
  setAuthToken(data.token);
  if (data.projects?.length > 0) {
    setActiveProjectId(data.projects[0].id.toString());
  }
  _backendOnlineCache = true;
  _backendOnlineCacheAt = Date.now();
  return data;
};

export const registerUser = async (username, password) => {
  const res = await fetch(`${API_BASE_URL}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return await res.json();
};

export const fetchProjects = async () => {
  if (!(await isBackendOnline())) {
    return [{ id: 1, name: "Projeto Offline", description: "Servidor indisponível" }];
  }
  const res = await apiFetch(`${API_BASE_URL}/projects`, { headers: getHeaders() });
  return await res.json();
};

export const createProject = async (name, description = "") => {
  const res = await apiFetch(`${API_BASE_URL}/projects`, {
    method: "POST",
    headers: getHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ name, description }),
  });
  return await res.json();
};

export const fetchDocuments = async () => {
  const offline = !(await isBackendOnline());
  if (offline) {
    return useOfflineMocks() ? mapSimDocs() : [];
  }
  const res = await apiFetch(`${API_BASE_URL}/documents`, { headers: getHeaders() });
  return await res.json();
};

export const fetchProjectAnalyses = async () => {
  if (!(await isBackendOnline())) return [];
  try {
    const res = await apiFetch(`${API_BASE_URL}/documents/analyses`, { headers: getHeaders() });
    if (!res.ok) return [];
    return await res.json();
  } catch {
    return [];
  }
};

export const hydrateProjectAnalyses = async () => {
  const analyses = await fetchProjectAnalyses();
  if (analyses?.length) setBulkDocumentAnalyses(analyses);
  return analyses;
};

export const fetchProfileCertification = async () => {
  if (!(await isBackendOnline())) return null;
  try {
    const res = await apiFetch(`${API_BASE_URL}/documents/profiles/certify`, { headers: getHeaders() });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
};

export const fetchThemeProgress = async () => {
  if (!(await isBackendOnline())) return { themes: [], documents: [], total_themes: 0 };
  const res = await apiFetch(`${API_BASE_URL}/documents/theme-progress`, { headers: getHeaders() });
  if (!res.ok) throw new Error("Não foi possível carregar o progresso por tema.");
  return await res.json();
};

export const fetchDocumentsActivity = async () => {
  if (!(await isBackendOnline())) {
    return { items: [], altered: [], altered_count: 0, total: 0 };
  }
  const res = await apiFetch(`${API_BASE_URL}/documents/activity`, { headers: getHeaders() });
  if (!res.ok) throw new Error("Não foi possível carregar a atividade dos documentos.");
  return await res.json();
};

export const fetchReferenceStandards = async () => {
  if (!(await isBackendOnline())) {
    return { items: [], total: 0 };
  }
  const res = await apiFetch(`${API_BASE_URL}/documents/reference-standards`, { headers: getHeaders() });
  if (!res.ok) throw new Error("Não foi possível carregar os padrões de referência.");
  return await res.json();
};

export const setDocumentReferenceStandard = async (filename, { is_reference = true, reference_note = null } = {}) => {
  const res = await apiFetch(
    `${API_BASE_URL}/documents/${encodeURIComponent(filename)}/reference-standard`,
    {
      method: "PUT",
      headers: getHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ is_reference, reference_note }),
    }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Erro ao atualizar padrão de referência.");
  }
  return await res.json();
};

export const fetchTextStandardsCatalog = async () => {
  if (!(await isBackendOnline())) return { items: [], total: 0 };
  const res = await apiFetch(`${API_BASE_URL}/text-standards`, { headers: getHeaders() });
  if (!res.ok) throw new Error("Não foi possível carregar o catálogo de normas.");
  return await res.json();
};

export const fetchTextStandardsSummary = async () => {
  if (!(await isBackendOnline())) return { items: [], total: 0, catalog: [] };
  const res = await apiFetch(`${API_BASE_URL}/documents/text-standards/summary`, { headers: getHeaders() });
  if (!res.ok) throw new Error("Não foi possível carregar as normas dos documentos.");
  return await res.json();
};

export const setDocumentTextStandard = async (filename, text_standard = "auto") => {
  const res = await apiFetch(
    `${API_BASE_URL}/documents/${encodeURIComponent(filename)}/text-standard`,
    {
      method: "PUT",
      headers: getHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ text_standard }),
    }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Erro ao definir norma de texto.");
  }
  return await res.json();
};

export const applySuggestedTextStandards = async () => {
  const res = await apiFetch(`${API_BASE_URL}/documents/apply-text-standards`, {
    method: "POST",
    headers: getHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Erro ao aplicar sugestões de norma.");
  }
  return await res.json();
};

export const applyTypeStandards = async () => {
  const res = await apiFetch(`${API_BASE_URL}/documents/apply-type-standards`, {
    method: "POST",
    headers: getHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Erro ao aplicar normas por tipo.");
  }
  return await res.json();
};

export const fetchDocumentTypeStandardsRules = async () => {
  if (!(await isBackendOnline())) return { items: [], total: 0 };
  const res = await apiFetch(`${API_BASE_URL}/document-type-standards`, { headers: getHeaders() });
  if (!res.ok) throw new Error("Não foi possível carregar regras por tipo.");
  return await res.json();
};

export const fetchEditalComplianceSummary = async () => {
  if (!(await isBackendOnline())) return { items: [], total: 0, has_exigencia: false };
  const res = await apiFetch(`${API_BASE_URL}/documents/edital-compliance/summary`, { headers: getHeaders() });
  if (!res.ok) throw new Error("Não foi possível carregar conformidade com edital.");
  return await res.json();
};

export const fetchExigenciaDocuments = async () => {
  if (!(await isBackendOnline())) return { items: [], total: 0 };
  const res = await apiFetch(`${API_BASE_URL}/documents/exigencia`, { headers: getHeaders() });
  if (!res.ok) throw new Error("Não foi possível listar editais/TR.");
  return await res.json();
};

export const setProjectDefaultExigencia = async (exigencia_filename) => {
  const res = await apiFetch(`${API_BASE_URL}/project/default-exigencia`, {
    method: "PUT",
    headers: getHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ exigencia_filename }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Erro ao definir edital padrão.");
  }
  return await res.json();
};

export const setDocumentLinkedExigencia = async (filename, exigencia_filename) => {
  const res = await apiFetch(
    `${API_BASE_URL}/documents/${encodeURIComponent(filename)}/linked-exigencia`,
    {
      method: "PUT",
      headers: getHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ exigencia_filename }),
    }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Erro ao associar edital.");
  }
  return await res.json();
};

export const runEditalComplianceCheck = async (filename) => {
  const res = await apiFetch(
    `${API_BASE_URL}/documents/${encodeURIComponent(filename)}/edital-compliance`,
    {
      method: "POST",
      headers: getHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({}),
    }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Erro ao verificar conformidade com edital.");
  }
  return await res.json();
};

export const runBatchEditalComplianceCheck = async () => {
  const res = await apiFetch(`${API_BASE_URL}/documents/edital-compliance/batch`, {
    method: "POST",
    headers: getHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Erro na verificação em lote.");
  }
  return await res.json();
};

export const analyzeDocument = async (filename) => {
  const settings = getSettings();

  if (!(await isBackendOnline())) {
    if (!useOfflineMocks()) throw new Error("Backend offline.");
    const isSheet = /\.(csv|xlsx?|xls)$/i.test(filename);
    const analysis = isSheet
      ? {
          filename,
          doc_type: "spreadsheet",
          profile: inferDocumentProfile(filename),
          spreadsheet: MOCK_SPREADSHEET_DATA,
          writing_suggestions: buildWritingSuggestions({
            docType: "spreadsheet",
            spreadsheet: MOCK_SPREADSHEET_DATA,
          }),
          summary: `Planilha analisada: ${MOCK_SPREADSHEET_DATA.total_incidents} ocorrências (modo demonstração).`,
        }
      : {
          filename,
          doc_type: "text",
          profile: inferDocumentProfile(filename),
          audit: MOCK_AUDIT_REPORT,
          gaps: MOCK_GAPS_RESULT,
          predictive: { win_probability: 62, drivers: [], liabilities: [] },
          writing_suggestions: buildWritingSuggestions({ gaps: MOCK_GAPS_RESULT }),
          summary: `${MOCK_GAPS_RESULT.length} lacuna(s) detectada(s). Chance estimada de aprovação: 62%.`,
        };
    if (analysis.writing_suggestions?.length) {
      const n = analysis.writing_suggestions.length;
      if (!analysis.summary.includes("sugestão")) {
        analysis.summary += ` ${n} sugestão(ões) de redação disponível(is).`;
      }
    }
    setDocumentAnalysis(filename, analysis);
    return analysis;
  }

  const res = await apiFetch(
    `${API_BASE_URL}/documents/${encodeURIComponent(filename)}/analyze`,
    {
      method: "POST",
      headers: getHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ settings }),
    }
  );
  const analysis = await res.json();
  setDocumentAnalysis(filename, analysis);
  return analysis;
};

export const analyzeDocuments = async (filenames, { concurrency = 3 } = {}) => {
  return mapWithConcurrency(filenames, concurrency, async (filename) => {
    try {
      return { filename, ok: true, analysis: await analyzeDocument(filename) };
    } catch (e) {
      return { filename, ok: false, error: e.message };
    }
  });
};

export const seedDemoDocuments = async ({ autoAnalyze = true } = {}) => {
  const res = await apiFetch(`${API_BASE_URL}/documents/seed-demo`, {
    method: "POST",
    headers: getHeaders(),
  });
  const result = await res.json();
  if (autoAnalyze && result.seeded?.length) {
    result.analyses = await analyzeDocuments(result.seeded);
  }
  return result;
};

export const uploadDocument = async (file, { autoAnalyze = true } = {}) => {
  const formData = new FormData();
  formData.append("file", file);

  if (!(await isBackendOnline())) {
    if (!useOfflineMocks()) throw new Error("Backend offline. Inicie o servidor ou ative o modo simulação.");
    const text = file.name.endsWith(".txt") ? await file.text() : `Conteúdo simulado de ${file.name}`;
    const isSheet = /\.(xlsx|xls|csv)$/i.test(file.name);
    localSimulatedDocs.push({
      filename: file.name,
      mime_type: file.type || (isSheet ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "text/plain"),
      size: file.size,
      text,
      data: isSheet ? MOCK_SPREADSHEET_DATA : null,
    });
    const result = { filename: file.name, status: "success", simulated: true };
    if (autoAnalyze) {
      try {
        result.analysis = await analyzeDocument(file.name);
      } catch (e) {
        result.analysis_error = e.message;
      }
    }
    return result;
  }

  const res = await apiFetch(`${API_BASE_URL}/upload`, {
    method: "POST",
    headers: getHeaders(),
    body: formData,
  });
  const result = await res.json();
  if (autoAnalyze && result.filename) {
    try {
      result.analysis = await analyzeDocument(result.filename);
    } catch (e) {
      result.analysis_error = e.message;
    }
  }
  return result;
};

export const uploadDocuments = async (files, options = { autoAnalyze: true }) => {
  return mapWithConcurrency(files, 3, (file) => uploadDocument(file, options));
};

export const fetchFilesystemRoots = async () => {
  const res = await apiFetch(`${API_BASE_URL}/fs/roots`, { headers: getHeaders() });
  return await res.json();
};

export const browseFilesystem = async (path = "") => {
  const params = new URLSearchParams();
  if (path) params.set("path", path);
  const res = await apiFetch(`${API_BASE_URL}/fs/browse?${params}`, { headers: getHeaders() });
  return await res.json();
};

export const importFromFilesystem = async (paths, recursive = false, { autoAnalyze = true } = {}) => {
  const res = await apiFetch(`${API_BASE_URL}/fs/import`, {
    method: "POST",
    headers: getHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ paths, recursive }),
  });
  const result = await res.json();
  if (result.analyses?.length) {
    for (const a of result.analyses) {
      if (a.ok && a.analysis) setDocumentAnalysis(a.filename, a.analysis);
    }
  } else if (autoAnalyze && result.imported?.length) {
    result.analyses = await analyzeDocuments(result.imported.map((i) => i.filename));
  }
  return result;
};

export const previewLocalFile = async (path) => {
  const params = new URLSearchParams({ path });
  const res = await apiFetch(`${API_BASE_URL}/fs/preview?${params}`, { headers: getHeaders() });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Não foi possível ler o arquivo local.");
  }
  return await res.json();
};

export const revealLocalPath = async (path) => {
  const res = await apiFetch(`${API_BASE_URL}/fs/reveal`, {
    method: "POST",
    headers: getHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ path }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Não foi possível abrir a pasta no sistema.");
  }
  return await res.json();
};

export const openLocalFile = async (path) => {
  const res = await apiFetch(`${API_BASE_URL}/fs/open`, {
    method: "POST",
    headers: getHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ path }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Não foi possível abrir o arquivo.");
  }
  return await res.json();
};

export const revealDocumentSource = async (filename) => {
  const res = await apiFetch(
    `${API_BASE_URL}/documents/${encodeURIComponent(filename)}/reveal-source`,
    { method: "POST", headers: getHeaders() }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Caminho local não disponível para este documento.");
  }
  return await res.json();
};

export const deleteDocument = async (filename) => {
  if (!(await isBackendOnline()) && useOfflineMocks()) {
    localSimulatedDocs = localSimulatedDocs.filter((d) => d.filename !== filename);
    return { status: "deleted", filename, simulated: true };
  }
  const res = await apiFetch(`${API_BASE_URL}/documents/${encodeURIComponent(filename)}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  return await res.json();
};

export const fetchDocumentHistory = async (filename) => {
  const res = await apiFetch(
    `${API_BASE_URL}/documents/${encodeURIComponent(filename)}/history`,
    { headers: getHeaders() }
  );
  return await res.json();
};

export const restoreDocumentVersion = async (filename, version) => {
  const res = await apiFetch(
    `${API_BASE_URL}/documents/${encodeURIComponent(filename)}/history/${version}/restore`,
    { method: "POST", headers: getHeaders() }
  );
  return await res.json();
};

async function callAnalysisApi(endpoint, body, mockFallback) {
  const offline = !(await isBackendOnline());
  if (offline) {
    if (useOfflineMocks()) return mockFallback();
    throw new Error("Backend offline. Inicie o servidor Python na porta 8000.");
  }
  const res = await apiFetch(`${API_BASE_URL}/${endpoint}`, {
    method: "POST",
    headers: getHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
  });
  return await res.json();
}

export const compareDocuments = async (fileA, fileB) => {
  const settings = getSettings();
  const data = await callAnalysisApi(
    "compare",
    { file_a: fileA, file_b: fileB, settings },
    () => MOCK_COMPARE_RESULT
  );
  if (typeof data.ai_commentary !== "string") {
    data.ai_commentary = data.ai_commentary ? JSON.stringify(data.ai_commentary) : "Análise não disponível.";
  }
  return data;
};

export const fetchMatrix = async (fileEdital, fileProposta) => {
  const settings = getSettings();
  const data = await callAnalysisApi(
    "matrix",
    { file_edital: fileEdital, file_proposta: fileProposta, settings },
    () => ({ items: MOCK_MATRIX_RESULT })
  );
  return data.items || data;
};

export const fetchGaps = async (filename) => {
  const settings = getSettings();
  const data = await callAnalysisApi("gaps", { filename, settings }, () => ({ items: MOCK_GAPS_RESULT }));
  return data.items || data;
};

export const fetchSpreadsheetAnalysis = async (filename) => {
  const settings = getSettings();
  return callAnalysisApi("spreadsheet", { filename, settings }, () => MOCK_SPREADSHEET_DATA);
};

export const fetchAuditReport = async (filename) => {
  const settings = getSettings();
  const data = await callAnalysisApi("audit", { filename, settings }, () => ({ report: MOCK_AUDIT_REPORT }));
  return data.report || data;
};

export const fetchPredictiveAnalysis = async (filename) => {
  const settings = getSettings();
  return callAnalysisApi(
    "predict",
    { filename, settings },
    () => ({ win_probability: 50, drivers: [], liabilities: [] })
  );
};

export const fetchWritingAssistance = async (text, prompt, tone) => {
  const settings = getSettings();
  if (!(await isBackendOnline())) {
    if (useOfflineMocks()) return MOCK_WRITING_RESULT;
    throw new Error("Backend offline.");
  }
  const res = await apiFetch(`${API_BASE_URL}/write`, {
    method: "POST",
    headers: getHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ text, prompt, tone, settings }),
  });
  const data = await res.json();
  return data.suggested_text;
};

export const fetchDocumentText = async (filename) => {
  if (!(await isBackendOnline())) {
    const doc = localSimulatedDocs.find((d) => d.filename === filename);
    return doc ? doc.text : "";
  }
  try {
    const res = await apiFetch(`${API_BASE_URL}/documents/${encodeURIComponent(filename)}/text`, {
      headers: getHeaders(),
    });
    const data = await res.json();
    return data.text;
  } catch {
    const doc = localSimulatedDocs.find((d) => d.filename === filename);
    return doc ? doc.text : "";
  }
};

export const saveDocumentText = async (filename, text) => {
  const simDoc = localSimulatedDocs.find((d) => d.filename === filename);
  if (simDoc) {
    simDoc.text = text;
    simDoc.size = text.length;
  }
  if (!(await isBackendOnline())) {
    return { filename, status: "updated", simulated: true };
  }
  const res = await apiFetch(`${API_BASE_URL}/documents/${encodeURIComponent(filename)}`, {
    method: "PUT",
    headers: getHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ text }),
  });
  return await res.json();
};

export const chatWithDocuments = async (prompt) => {
  const settings = getSettings();
  const data = await callAnalysisApi("chat", { prompt, settings }, () => ({
    answer: "Modo offline: ative o backend ou use o modo simulação nas configurações.",
    citations: [],
  }));
  return data;
};

export const fetchResearch = async (query) => {
  const settings = getSettings();
  const data = await callAnalysisApi("research", { query, settings }, () => ({
    query,
    results: [],
    analysis: "Pesquisa indisponível offline.",
  }));
  return data;
};

export const exportMatrixDocx = async (filename, items) => {
  try {
    const res = await apiFetch(`${API_BASE_URL}/export/matrix`, {
      method: "POST",
      headers: getHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ filename, items }),
    });
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Matriz_Atendimento_${filename.split(".")[0]}.docx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
    return { success: true };
  } catch (e) {
    if (!(await isBackendOnline()) || !useOfflineMocks()) throw e;
    let csvContent = "data:text/csv;charset=utf-8,\uFEFF";
    csvContent += "Exigencia;Local;Atendido;Evidencia;Risco;Sugestao\n";
    items.forEach((item) => {
      const row = [item.exigencia, item.local, item.atendido, item.evidencia, item.risco, item.sugestao]
        .map((val) => `"${(val || "").replace(/"/g, '""')}"`)
        .join(";");
      csvContent += row + "\n";
    });
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `Matriz_Atendimento_${filename.split(".")[0]}_Fallback.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return { success: true, fallback: "csv" };
  }
};

export const exportEditalComplianceDocx = async (projectName, items) => {
  const payload = {
    project_name: projectName || "Projeto",
    items: (items || []).map((item) => ({
      filename: item.filename,
      profile_label: item.profile_label || "",
      linked_exigencia: item.linked_exigencia,
      score: item.score,
      non_compliant_count: item.non_compliant_count || 0,
      partial_count: item.partial_count || 0,
      ok_count: item.ok_count || 0,
      message: item.message || "",
      annotations: item.annotations || [],
    })),
  };
  const res = await apiFetch(`${API_BASE_URL}/export/edital-compliance`, {
    method: "POST",
    headers: getHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Erro ao exportar relatório de conformidade.");
  }
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Conformidade_Edital_${(projectName || "Projeto").replace(/[^\w.-]+/g, "_")}.docx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
  return { success: true };
};
