/**
 * Cache de análises em memória com persistência debounced por projeto.
 * Evita JSON.parse/stringify do blob inteiro a cada leitura (O(1) por arquivo).
 */

const STORAGE_PREFIX = "docnexo_analysis_v2:";
const LEGACY_KEY = "docnexo_analysis_cache";
const MAX_ENTRIES_PER_PROJECT = 80;
const PERSIST_DEBOUNCE_MS = 450;

const memory = new Map();
let loadedProjectId = null;
let persistTimer = null;

function currentProjectId() {
  return localStorage.getItem("docnexo_project_id") || "0";
}

function entryKey(projectId, filename) {
  return `${projectId}:${filename}`;
}

function migrateLegacyIfNeeded(projectId) {
  try {
    const raw = sessionStorage.getItem(LEGACY_KEY);
    if (!raw) return;
    const all = JSON.parse(raw);
    const prefix = `${projectId}:`;
    for (const [k, v] of Object.entries(all)) {
      if (k.startsWith(prefix)) {
        const filename = k.slice(prefix.length);
        memory.set(entryKey(projectId, filename), v);
      }
    }
    sessionStorage.removeItem(LEGACY_KEY);
  } catch {
    /* ignore */
  }
}

function loadProjectIntoMemory(projectId) {
  memory.clear();
  migrateLegacyIfNeeded(projectId);
  try {
    const raw = sessionStorage.getItem(STORAGE_PREFIX + projectId);
    if (!raw) return;
    const obj = JSON.parse(raw);
    for (const [filename, data] of Object.entries(obj)) {
      memory.set(entryKey(projectId, filename), data);
    }
  } catch {
    /* ignore corrupt cache */
  }
}

function ensureProjectLoaded() {
  const pid = currentProjectId();
  if (loadedProjectId !== pid) {
    if (loadedProjectId != null) flushToStorage(loadedProjectId);
    loadedProjectId = pid;
    loadProjectIntoMemory(pid);
  }
}

function trimProjectEntries(projectId) {
  const prefix = `${projectId}:`;
  const entries = [...memory.entries()].filter(([k]) => k.startsWith(prefix));
  if (entries.length <= MAX_ENTRIES_PER_PROJECT) return;
  entries.sort((a, b) => (a[1]?.cached_at || 0) - (b[1]?.cached_at || 0));
  const toRemove = entries.length - MAX_ENTRIES_PER_PROJECT;
  for (let i = 0; i < toRemove; i++) {
    memory.delete(entries[i][0]);
  }
}

function flushToStorage(projectId = loadedProjectId ?? currentProjectId()) {
  if (projectId == null) return;
  const obj = {};
  const prefix = `${projectId}:`;
  for (const [k, v] of memory.entries()) {
    if (k.startsWith(prefix)) {
      obj[k.slice(prefix.length)] = v;
    }
  }
  try {
    sessionStorage.setItem(STORAGE_PREFIX + projectId, JSON.stringify(obj));
  } catch {
    trimProjectEntries(projectId);
    try {
      const retry = {};
      for (const [k, v] of memory.entries()) {
        if (k.startsWith(prefix)) retry[k.slice(prefix.length)] = v;
      }
      sessionStorage.setItem(STORAGE_PREFIX + projectId, JSON.stringify(retry));
    } catch {
      /* quota exceeded — memória continua válida na sessão */
    }
  }
}

function schedulePersist() {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    flushToStorage();
  }, PERSIST_DEBOUNCE_MS);
}

/** Troca de projeto: descarrega cache anterior e carrega o novo. */
export function switchAnalysisProject(projectId) {
  if (loadedProjectId != null && loadedProjectId !== projectId) {
    flushToStorage(loadedProjectId);
  }
  loadedProjectId = projectId ?? null;
  memory.clear();
  if (projectId) loadProjectIntoMemory(projectId);
}

export function setDocumentAnalysis(filename, analysis) {
  ensureProjectLoaded();
  const pid = currentProjectId();
  memory.set(entryKey(pid, filename), { ...analysis, cached_at: Date.now() });
  trimProjectEntries(pid);
  schedulePersist();
}

/** Grava várias análises de uma vez (ex.: hidratação do servidor). */
export function setBulkDocumentAnalyses(analyses) {
  if (!analyses?.length) return;
  ensureProjectLoaded();
  const pid = currentProjectId();
  const now = Date.now();
  for (const a of analyses) {
    if (a?.filename) {
      memory.set(entryKey(pid, a.filename), { ...a, cached_at: now });
    }
  }
  trimProjectEntries(pid);
  schedulePersist();
}

export function getDocumentAnalysis(filename) {
  ensureProjectLoaded();
  return memory.get(entryKey(currentProjectId(), filename)) || null;
}

export function hasDocumentAnalysis(filename) {
  return Boolean(getDocumentAnalysis(filename));
}

export function clearProjectAnalysis() {
  const pid = currentProjectId();
  const prefix = `${pid}:`;
  for (const k of [...memory.keys()]) {
    if (k.startsWith(prefix)) memory.delete(k);
  }
  sessionStorage.removeItem(STORAGE_PREFIX + pid);
}

export function listAnalyzedFilenames() {
  ensureProjectLoaded();
  const prefix = `${currentProjectId()}:`;
  return [...memory.keys()]
    .filter((k) => k.startsWith(prefix))
    .map((k) => k.slice(prefix.length));
}

const SESSION_KEY = "docnexo_upload_session";

export function setUploadSession({ filenames, source = "upload" }) {
  if (!filenames?.length) return;
  sessionStorage.setItem(
    `${SESSION_KEY}:${currentProjectId()}`,
    JSON.stringify({ filenames, source, at: Date.now() })
  );
}

export function getUploadSession() {
  try {
    const raw = sessionStorage.getItem(`${SESSION_KEY}:${currentProjectId()}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function dismissUploadSession() {
  sessionStorage.removeItem(`${SESSION_KEY}:${currentProjectId()}`);
}
