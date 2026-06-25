import React, { useEffect, useState, useMemo, useCallback, lazy, Suspense } from "react";
import { Routes, Route, useNavigate, useLocation, Navigate } from "react-router-dom";
import {
  LayoutDashboard, FileText, MessageSquare, GitCompare, Table, Layers,
  Database, Sparkles, ShieldAlert, Settings as SettingsIcon, TrendingUp,
  LogOut, FolderPlus, Folder, X, Globe,
} from "lucide-react";
import {
  fetchDocuments, getSettings, getAuthToken, setAuthToken,
  getActiveProjectId, setActiveProjectId, fetchProjects, createProject,
  seedDemoDocuments, hydrateProjectAnalyses,
} from "./utils/api";
import { setUploadSession, switchAnalysisProject } from "./utils/analysisCache";
import { useToast } from "./components/Toast";
import { isSpreadsheet, isTextDocument } from "./utils/docHelpers";
import Login from "./components/Login";
import Dashboard from "./components/Dashboard";
import LoadingSpinner from "./components/LoadingSpinner";
import OperationProgress from "./components/OperationProgress";
import { useTimedOperation } from "./hooks/useTimedOperation";
import { OPERATION_ESTIMATES } from "./utils/operationEstimates";
import { ensureNotificationPermission } from "./utils/taskCompleteNotify";
import { InfoBanner } from "./components/PageGuide";

const DocumentManager = lazy(() => import("./components/DocumentManager"));
const DocumentChat = lazy(() => import("./components/DocumentChat"));
const Comparer = lazy(() => import("./components/Comparer"));
const MatrixGenerator = lazy(() => import("./components/MatrixGenerator"));
const GapDetector = lazy(() => import("./components/GapDetector"));
const SpreadsheetAnalyzer = lazy(() => import("./components/SpreadsheetAnalyzer"));
const WritingAssistant = lazy(() => import("./components/WritingAssistant"));
const AuditorMode = lazy(() => import("./components/AuditorMode"));
const SettingsPanel = lazy(() => import("./components/Settings"));
const PredictiveAnalyzer = lazy(() => import("./components/PredictiveAnalyzer"));
const StandardsResearch = lazy(() => import("./components/StandardsResearch"));

const ROUTES = [
  { path: "/", id: "dashboard", label: "Painel Geral", icon: LayoutDashboard, section: "Início" },
  { path: "/documents", id: "documents", label: "Documentos", icon: FileText, section: "Arquivos" },
  { path: "/chat", id: "chat", label: "Chat com Documentos", icon: MessageSquare, section: "Arquivos" },
  { path: "/compare", id: "compare", label: "Comparar Versões", icon: GitCompare, section: "Análises" },
  { path: "/matrix", id: "matrix", label: "Matriz Atendimento", icon: Table, section: "Análises" },
  { path: "/gaps", id: "gaps", label: "Detector Lacunas", icon: Layers, section: "Análises" },
  { path: "/spreadsheets", id: "spreadsheets", label: "Análise Planilhas", icon: Database, section: "Análises" },
  { path: "/writer", id: "writer", label: "Assistente Redação", icon: Sparkles, section: "Ferramentas" },
  { path: "/auditor", id: "auditor", label: "Modo Auditor", icon: ShieldAlert, section: "Ferramentas" },
  { path: "/predictive", id: "predictive", label: "Análise Preditiva", icon: TrendingUp, section: "Ferramentas" },
  { path: "/research", id: "research", label: "Pesquisa & Normas", icon: Globe, section: "Ferramentas" },
  { path: "/settings", id: "settings", label: "Configurações", icon: SettingsIcon, section: "Sistema" },
];

function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [documents, setDocuments] = useState([]);
  const [settings, setSettings] = useState({ simulationMode: true });
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [showProjModal, setShowProjModal] = useState(false);
  const [projName, setProjName] = useState("");
  const [projDesc, setProjDesc] = useState("");
  const [projError, setProjError] = useState("");
  const [projLoading, setProjLoading] = useState(false);
  const [writingContext, setWritingContext] = useState(null);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(true);
  const bootOp = useTimedOperation(OPERATION_ESTIMATES.boot, { taskName: "Inicialização", notifyOnComplete: false });
  const { showToast } = useToast();
  const currentUser = { username: localStorage.getItem("docnexo_username") || "Usuário" };

  useEffect(() => {
    (async () => {
      setBootstrapping(true);
      bootOp.start();
      try {
        await loadProjectsAndDocs();
        loadSettings();
      } finally {
        bootOp.finish();
        setTimeout(() => setBootstrapping(false), 900);
      }
    })();
  }, []);

  useEffect(() => {
    const onFirstInteraction = () => {
      ensureNotificationPermission();
      document.removeEventListener("click", onFirstInteraction);
      document.removeEventListener("keydown", onFirstInteraction);
    };
    document.addEventListener("click", onFirstInteraction);
    document.addEventListener("keydown", onFirstInteraction);
    return () => {
      document.removeEventListener("click", onFirstInteraction);
      document.removeEventListener("keydown", onFirstInteraction);
    };
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      (async () => {
        await loadDocuments();
        await hydrateProjectAnalyses();
      })();
    }
  }, [selectedProjectId]);

  const loadProjectsAndDocs = async () => {
    try {
      const projList = await fetchProjects();
      setProjects(projList);
      let activeProjId = getActiveProjectId();
      const isValid = projList.some((p) => p.id.toString() === activeProjId);
      if (!isValid) {
        if (projList.length > 0) {
          activeProjId = projList[0].id.toString();
          setActiveProjectId(activeProjId);
        } else {
          activeProjId = "";
          setActiveProjectId("");
        }
      }
      setSelectedProjectId(activeProjId);
    } catch (e) {
      console.error("Failed to load projects", e);
      if (e.message?.includes("Sessão expirada")) navigate("/login");
    }
  };

  const loadDocuments = useCallback(async () => {
    if (!selectedProjectId) {
      setDocuments([]);
      return;
    }
    try {
      setDocuments(await fetchDocuments());
    } catch (e) {
      console.error("Failed to load documents", e);
      setDocuments([]);
      if (e.message?.includes("Sessão expirada")) navigate("/login");
    }
  }, [selectedProjectId, navigate]);

  const handleSeedDemo = useCallback(async () => {
    setSeedingDemo(true);
    try {
      const result = await seedDemoDocuments();
      await loadDocuments();
      const analyzed = result.analyses?.filter((a) => a.ok)?.length || 0;
      if (result.seeded?.length) {
        setUploadSession({ filenames: result.seeded, source: "demo" });
        navigate("/documents");
      }
      showToast(
        analyzed > 0
          ? `${result.count} arquivo(s) carregado(s) e ${analyzed} analisado(s) automaticamente.`
          : `${result.count} arquivo(s) de demonstração carregado(s).`,
        "success"
      );
    } catch (err) {
      showToast(err.message || "Erro ao carregar demonstração.", "error");
    } finally {
      setSeedingDemo(false);
    }
  }, [navigate, showToast, loadDocuments]);

  const goToDocuments = useCallback(() => navigate("/documents"), [navigate]);
  const goToWorkspace = useCallback(
    (tab) => navigate("/documents", { state: { workspaceTab: tab } }),
    [navigate]
  );
  const docActions = useMemo(
    () => ({ onGoDocuments: goToDocuments, onGoWorkspace: goToWorkspace, onSeedDemo: handleSeedDemo, seedingDemo }),
    [goToDocuments, goToWorkspace, handleSeedDemo, seedingDemo]
  );

  const navigateToModule = useCallback(
    (id) => navigate(ROUTES.find((r) => r.id === id)?.path || "/"),
    [navigate]
  );

  const loadSettings = () => setSettings({ ...getSettings() });

  const handleLogout = () => {
    setAuthToken("");
    setActiveProjectId("");
    localStorage.removeItem("docnexo_username");
    navigate("/login");
  };

  const handleProjectChange = (e) => {
    const nextId = e.target.value;
    switchAnalysisProject(nextId);
    setSelectedProjectId(nextId);
    setActiveProjectId(nextId);
  };

  const handleCreateProject = async (e) => {
    e.preventDefault();
    setProjError("");
    if (!projName.trim()) {
      setProjError("O nome do projeto é obrigatório.");
      return;
    }
    setProjLoading(true);
    try {
      const newProj = await createProject(projName, projDesc);
      setProjects([newProj, ...projects]);
      setSelectedProjectId(newProj.id.toString());
      setActiveProjectId(newProj.id.toString());
      setProjName("");
      setProjDesc("");
      setShowProjModal(false);
    } catch (err) {
      setProjError(err.message || "Erro ao criar projeto.");
    } finally {
      setProjLoading(false);
    }
  };

  const activeRoute = ROUTES.find((r) => r.path === location.pathname)?.id || "dashboard";
  const activeProject = projects.find((p) => p.id.toString() === selectedProjectId);
  const textDocCount = useMemo(() => documents.filter(isTextDocument).length, [documents]);
  const sheetDocCount = useMemo(() => documents.filter(isSpreadsheet).length, [documents]);

  let lastSection = "";

  if (bootstrapping) {
    return (
      <div className="app-boot-overlay">
        <OperationProgress
          loading={bootOp.loading}
          elapsedMs={bootOp.elapsedMs}
          remainingMs={bootOp.remainingMs}
          elapsedSoFar={bootOp.elapsedSoFar}
          progress={bootOp.progress}
          message="Carregando projetos e documentos..."
          labelDone="Aplicação pronta em"
        />
      </div>
    );
  }

  return (
    <div className="app-container">
      <aside className="sidebar">
        <div className="logo-container" style={{ marginBottom: "20px" }}>
          <div className="logo-icon">D</div>
          <span className="logo-text">DocNexo</span>
        </div>

        <div className="sidebar-project">
          <div className="sidebar-project-header">
            <span className="sidebar-project-label">
              <Folder size={12} /> PROJETO ATIVO
            </span>
            <button type="button" className="icon-btn icon-btn--accent" onClick={() => setShowProjModal(true)} title="Novo Projeto">
              <FolderPlus size={14} />
            </button>
          </div>
          <select className="form-select" style={{ padding: "6px 10px", fontSize: "12px" }} value={selectedProjectId} onChange={handleProjectChange}>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          {selectedProjectId && (
            <span className="sidebar-project-stats">
              {documents.length} arquivo(s) · {textDocCount} texto(s) · {sheetDocCount} planilha(s)
            </span>
          )}
        </div>

        <nav style={{ flexGrow: 1 }}>
          <ul className="menu-list">
            {ROUTES.map((route) => {
              const showSection = route.section !== lastSection;
              if (showSection) lastSection = route.section;
              return (
              <React.Fragment key={route.id}>
                {showSection && (
                  <li className="sidebar-section-label">{route.section}</li>
                )}
                <li>
                  <button
                    className={`menu-item-btn ${activeRoute === route.id ? "active" : ""}`}
                    onClick={() => navigate(route.path)}
                  >
                    <route.icon className="menu-icon" />
                    {route.label}
                  </button>
                </li>
              </React.Fragment>
            );})}
          </ul>
        </nav>

        <div className="sidebar-footer layout-stack" style={{ gap: "12px" }}>
          <div className="sidebar-user">
            <span className="sidebar-user-name">{currentUser.username}</span>
            <button type="button" className="icon-btn icon-btn--danger" onClick={handleLogout} title="Sair">
              <LogOut size={14} />
            </button>
          </div>
          <div className="status-badge" title={settings.simulationMode ? "Respostas de IA usam dados de exemplo" : "Conectado a Ollama ou HuggingFace"}>
            <span className={`status-dot ${settings.simulationMode ? "offline" : "online"}`} />
            <span>{settings.simulationMode ? "Modo demonstração (IA simulada)" : "IA conectada (Ollama/HF)"}</span>
          </div>
        </div>
      </aside>

      <main className="main-content">
        {settings.simulationMode && (
          <InfoBanner variant="tip">
            <strong>Modo demonstração ativo.</strong> As respostas de IA usam exemplos pré-definidos, sem precisar de Ollama.
            Para IA real, vá em <button type="button" className="btn btn-secondary" style={{ display: "inline", padding: "2px 8px", fontSize: "11px", marginLeft: "4px", verticalAlign: "middle" }} onClick={() => navigate("/settings")}>Configurações</button> e desative o modo simulação.
          </InfoBanner>
        )}

        {activeProject && location.pathname !== "/" && (
          <div className="project-context-bar">
            <span>Projeto: <strong>{activeProject.name}</strong></span>
            <span>{documents.length === 0 ? "Nenhum arquivo — comece em Documentos" : `${documents.length} arquivo(s) prontos para análise`}</span>
          </div>
        )}
        <Suspense fallback={<div className="route-loading"><LoadingSpinner message="Carregando módulo..." /></div>}>
        <Routes>
          <Route path="/" element={<Dashboard documents={documents} setTab={navigateToModule} {...docActions} />} />
          <Route path="/documents" element={<DocumentManager documents={documents} refreshDocs={loadDocuments} {...docActions} />} />
          <Route path="/chat" element={<DocumentChat documents={documents} onGoDocuments={goToDocuments} onSeedDemo={handleSeedDemo} seedingDemo={seedingDemo} />} />
          <Route path="/compare" element={<Comparer documents={documents} {...docActions} />} />
          <Route path="/matrix" element={<MatrixGenerator documents={documents} {...docActions} />} />
          <Route path="/gaps" element={<GapDetector documents={documents} setTab={navigateToModule} setWritingContext={setWritingContext} {...docActions} />} />
          <Route path="/spreadsheets" element={<SpreadsheetAnalyzer documents={documents} {...docActions} />} />
          <Route path="/writer" element={<WritingAssistant documents={documents} writingContext={writingContext} clearWritingContext={() => setWritingContext(null)} {...docActions} />} />
          <Route path="/auditor" element={<AuditorMode documents={documents} {...docActions} />} />
          <Route path="/predictive" element={<PredictiveAnalyzer documents={documents} setTab={navigateToModule} setWritingContext={setWritingContext} {...docActions} />} />
          <Route path="/research" element={<StandardsResearch />} />
          <Route path="/settings" element={<SettingsPanel onSettingsChange={() => { loadSettings(); loadDocuments(); }} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </main>

      {showProjModal && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
          <div className="card" style={{ width: "100%", maxWidth: "450px", padding: "28px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "20px" }}>
              <h3 className="card-title" style={{ margin: 0 }}>Criar Novo Projeto</h3>
              <button onClick={() => { setShowProjModal(false); setProjError(""); }} style={{ background: "none", border: "none", color: "hsl(var(--text-secondary))", cursor: "pointer" }}>
                <X size={18} />
              </button>
            </div>
            {projError && <div style={{ background: "hsla(0,84%,60%,0.1)", border: "1px solid hsla(0,84%,60%,0.2)", color: "hsl(var(--status-error))", padding: "8px 12px", borderRadius: "6px", fontSize: "12px", marginBottom: "16px" }}>{projError}</div>}
            <form onSubmit={handleCreateProject} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 600 }}>Nome do Projeto</label>
                <input type="text" className="form-input" value={projName} onChange={(e) => setProjName(e.target.value)} disabled={projLoading} style={{ marginTop: "6px" }} />
              </div>
              <div>
                <label style={{ fontSize: "12px", fontWeight: 600 }}>Descrição (Opcional)</label>
                <textarea className="form-textarea" rows={3} value={projDesc} onChange={(e) => setProjDesc(e.target.value)} disabled={projLoading} style={{ marginTop: "6px" }} />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px" }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowProjModal(false)} disabled={projLoading}>Cancelar</button>
                <button type="submit" className="btn btn-primary" disabled={projLoading}>{projLoading ? "Criando..." : "Criar Projeto"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState(null);

  useEffect(() => {
    const token = getAuthToken();
    const storedUsername = localStorage.getItem("docnexo_username");
    if (token && storedUsername) {
      setCurrentUser({ username: storedUsername });
    }
  }, []);

  const handleLoginSuccess = (token, user, initialProjects) => {
    localStorage.setItem("docnexo_username", user.username);
    setCurrentUser(user);
    if (initialProjects?.length > 0) {
      setActiveProjectId(initialProjects[0].id.toString());
    }
    navigate("/");
  };

  return (
    <Routes>
      <Route path="/login" element={
        currentUser ? <Navigate to="/" replace /> : <Login onLoginSuccess={handleLoginSuccess} />
      } />
      <Route path="/*" element={
        currentUser || getAuthToken() ? <AppLayout /> : <Navigate to="/login" replace />
      } />
    </Routes>
  );
}
