import React, { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  FileText, Layers, CheckCircle, Database, GitCompare, Table,
  ShieldAlert, MessageSquare, ArrowRight, Sparkles, Scale, BookOpen, AlertTriangle,
} from "lucide-react";
import EmptyState from "./EmptyState";
import { InfoBanner } from "./PageGuide";
import { MODULE_CARDS } from "../utils/moduleGuides";
import { isSpreadsheet, isTextDocument } from "../utils/docHelpers";
import {
  useProjectWorkspaceStats,
  computeGuideActiveStep,
  editalConformityDone,
  incompleteThemeCount,
} from "../hooks/useProjectWorkspaceStats";

const ICONS = {
  matrix: Table,
  compare: GitCompare,
  auditor: ShieldAlert,
  gaps: Layers,
  spreadsheets: Database,
  chat: MessageSquare,
};

function HealthCard({ label, value, hint, tone = "default", icon: Icon, onAction, actionLabel }) {
  const toneClass = tone !== "default" ? ` project-health-card--${tone}` : "";
  return (
    <div className={`card project-health-card${toneClass}`}>
      <div className="project-health-card-body">
        <span className="stat-label">{label}</span>
        <div className="project-health-value">{value}</div>
        <p className="stat-hint">{hint}</p>
        {onAction && (
          <button type="button" className="btn btn-secondary btn-xs" onClick={onAction}>
            <ArrowRight size={12} /> {actionLabel}
          </button>
        )}
      </div>
      {Icon && (
        <div className={`stat-icon-wrapper stat-icon--${tone === "alert" ? "warn" : tone === "ok" ? "success" : "purple"}`}>
          <Icon size={22} />
        </div>
      )}
    </div>
  );
}

export default function Dashboard({ documents, setTab, onGoDocuments, onGoWorkspace, onSeedDemo, seedingDemo }) {
  const navigate = useNavigate();
  const goWorkspace = onGoWorkspace || ((tab) => navigate("/documents", { state: { workspaceTab: tab } }));

  const docCount = documents.length;
  const sheetCount = documents.filter(isSpreadsheet).length;
  const textCount = documents.filter(isTextDocument).length;

  const workspaceStats = useProjectWorkspaceStats(docCount, 0);
  const { edital, standards, themes } = workspaceStats;

  const guideStep = computeGuideActiveStep(docCount, edital, standards);
  const conformityOk = editalConformityDone(edital);
  const themesIncomplete = incompleteThemeCount(themes);
  const needsNormas =
    (standards?.needs_type_standard_apply ?? 0) > 0 || (standards?.pending_conformity ?? 0) > 0;

  const nextAction = useMemo(() => {
    if (!docCount) return { label: "Carregar documentos", tab: null, hint: "Envie edital, propostas e planilhas." };
    if (!edital?.has_exigencia) return { label: "Enviar edital / TR", tab: null, hint: "Base para toda verificação de conformidade." };
    if (!conformityOk) {
      const pending = (edital?.needs_verification_count ?? 0) + (edital?.needs_edital_count ?? 0);
      return { label: "Verificar conformidade", tab: "edital", hint: `${pending} pendência(s) no edital.` };
    }
    if (themesIncomplete > 0) {
      return { label: "Acompanhar temas", tab: "passos", hint: `${themesIncomplete} tema(s) em andamento.` };
    }
    if (needsNormas) {
      return { label: "Configurar normas", tab: "normas", hint: "Formatação ABNT/licitação pendente." };
    }
    return { label: "Projeto em dia", tab: "passos", hint: "Use as ferramentas de análise conforme necessário." };
  }, [docCount, edital, conformityOk, themesIncomplete, needsNormas]);

  const workflowStep = docCount === 0 ? 0 : conformityOk ? 2 : 1;

  const isModuleReady = (mod) => {
    if (mod.needsSheet) return sheetCount >= mod.minDocs;
    if (mod.needsText) return textCount >= mod.minDocs;
    return docCount >= mod.minDocs;
  };

  const verifiedCount = (edital?.items || []).filter((i) => i.score != null).length;
  const compareTotal = (edital?.items || []).filter((i) => !i.is_exigencia_document).length;

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Painel Geral</h1>
        <p className="page-subtitle">
          Saúde do projeto em tempo real — edital, conformidade, temas e normas num só lugar.
        </p>
      </div>

      {docCount === 0 ? (
        <EmptyState
          title="Comece carregando documentos"
          description="Sem arquivos no projeto, as análises não têm o que processar. Envie seus PDFs e planilhas ou use a demonstração pronta."
          onGoDocuments={onGoDocuments}
          onSeedDemo={onSeedDemo}
          seeding={seedingDemo}
        />
      ) : (
        <>
          <InfoBanner variant="tip">
            <strong>Próximo passo:</strong> {nextAction.label} — {nextAction.hint}
            {nextAction.tab != null && (
              <button
                type="button"
                className="btn btn-primary btn-xs"
                style={{ marginLeft: "8px", verticalAlign: "middle" }}
                onClick={() => goWorkspace(nextAction.tab)}
              >
                Ir agora
              </button>
            )}
            {!nextAction.tab && !edital?.has_exigencia && (
              <button
                type="button"
                className="btn btn-primary btn-xs"
                style={{ marginLeft: "8px", verticalAlign: "middle" }}
                onClick={onGoDocuments}
              >
                Ir para Documentos
              </button>
            )}
          </InfoBanner>

          <div className="dashboard-grid project-health-grid">
            <HealthCard
              label="Edital / TR"
              value={edital?.has_exigencia ? "Presente" : "Ausente"}
              hint={
                edital?.has_exigencia
                  ? `${edital.exigencia_documents?.length || 1} arquivo(s) de exigência`
                  : "Envie antes de verificar propostas"
              }
              tone={edital?.has_exigencia ? "ok" : "alert"}
              icon={Scale}
              onAction={!edital?.has_exigencia ? onGoDocuments : undefined}
              actionLabel="Enviar"
            />
            <HealthCard
              label="Conformidade"
              value={
                !edital?.has_exigencia
                  ? "—"
                  : conformityOk
                    ? "OK"
                    : `${edital?.documents_with_issues ?? 0} pendência(s)`
              }
              hint={
                compareTotal
                  ? `${verifiedCount}/${compareTotal} documento(s) com score`
                  : "Vincule documentos ao edital"
              }
              tone={conformityOk ? "ok" : edital?.has_exigencia ? "warn" : "default"}
              icon={conformityOk ? CheckCircle : AlertTriangle}
              onAction={edital?.has_exigencia && !conformityOk ? () => goWorkspace("edital") : undefined}
              actionLabel="Verificar"
            />
            <HealthCard
              label="Temas"
              value={themesIncomplete === 0 && docCount ? "Completo" : `${themesIncomplete} em andamento`}
              hint={`Passo ${guideStep + 1} de 4 no fluxo operacional`}
              tone={themesIncomplete === 0 && docCount ? "ok" : "default"}
              icon={Layers}
              onAction={themesIncomplete > 0 ? () => goWorkspace("passos") : undefined}
              actionLabel="Ver passos"
            />
            <HealthCard
              label="Normas"
              value={
                needsNormas
                  ? `${(standards?.needs_type_standard_apply ?? 0) + (standards?.pending_conformity ?? 0)} ajuste(s)`
                  : "Configuradas"
              }
              hint="Formatação ABNT, licitação, ambiental"
              tone={needsNormas ? "warn" : "ok"}
              icon={BookOpen}
              onAction={needsNormas ? () => goWorkspace("normas") : undefined}
              actionLabel="Configurar"
            />
          </div>
        </>
      )}

      <div className="dashboard-grid">
        <div className="card stat-widget">
          <div>
            <span className="stat-label">Documentos de texto</span>
            <div className="stat-val">{textCount}</div>
            <p className="stat-hint">Edital, proposta, PAE, relatórios (PDF, DOCX, TXT)</p>
          </div>
          <div className="stat-icon-wrapper stat-icon--purple">
            <FileText size={22} className="text-purple" />
          </div>
        </div>

        <div className="card stat-widget">
          <div>
            <span className="stat-label">Planilhas</span>
            <div className="stat-val">{sheetCount}</div>
            <p className="stat-hint">Dados operacionais para cenários de emergência (CSV, XLSX)</p>
          </div>
          <div className="stat-icon-wrapper stat-icon--cyan">
            <Database size={22} className="text-cyan" />
          </div>
        </div>

        <div className="card stat-widget">
          <div>
            <span className="stat-label">Próximo passo</span>
            <div className="stat-val stat-val--sm">{nextAction.label}</div>
            <p className="stat-hint">{nextAction.hint}</p>
          </div>
          <div className="stat-icon-wrapper stat-icon--success">
            <ArrowRight size={22} className="text-success" />
          </div>
        </div>

        <div className="card stat-widget">
          <div>
            <span className="stat-label">Status do projeto</span>
            <div className="stat-val stat-val--md">
              {docCount === 0 ? "Vazio" : conformityOk && !needsNormas ? "Em dia" : "Ação necessária"}
            </div>
            <p className="stat-hint">
              {docCount === 0
                ? "Nenhuma análise disponível ainda"
                : conformityOk
                  ? "Conformidade verificada — revise temas e ferramentas"
                  : "Priorize edital e verificação de conformidade"}
            </p>
          </div>
          <div className="stat-icon-wrapper stat-icon--muted">
            {conformityOk && docCount > 0 ? (
              <CheckCircle size={22} className="text-success" />
            ) : (
              <Layers size={22} className="text-muted" />
            )}
          </div>
        </div>
      </div>

      <div className="dashboard-split">
        <div className="card">
          <h3 className="card-title">Passo a passo</h3>
          <div className="workflow-timeline">
            <div className={`workflow-item ${workflowStep > 0 ? "done" : "current"}`}>
              <div className="workflow-marker">1</div>
              <div className="workflow-body">
                <h4>Carregar documentos</h4>
                <p>Envie edital, proposta e planilhas — ou use a demonstração.</p>
                {docCount === 0 && (
                  <button className="btn btn-primary btn-xs" onClick={onGoDocuments}>
                    Ir para Documentos
                  </button>
                )}
              </div>
            </div>
            <div className={`workflow-item ${workflowStep > 1 ? "done" : workflowStep === 1 ? "current" : ""}`}>
              <div className="workflow-marker">2</div>
              <div className="workflow-body">
                <h4>Verificar edital e conformidade</h4>
                <p>Vincule cada documento ao edital e rode a verificação (individual ou em lote).</p>
                {docCount > 0 && !conformityOk && (
                  <button className="btn btn-primary btn-xs" onClick={() => goWorkspace("edital")}>
                    Abrir verificação
                  </button>
                )}
              </div>
            </div>
            <div className={`workflow-item ${workflowStep >= 2 ? "current" : ""}`}>
              <div className="workflow-marker">3</div>
              <div className="workflow-body">
                <h4>Corrigir, acompanhar e exportar</h4>
                <p>Passos por tema, lacunas, redação e relatório DOCX de conformidade.</p>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <h3 className="card-title">Ferramentas disponíveis</h3>
          <p className="text-secondary" style={{ fontSize: "13px", marginBottom: "16px" }}>
            Clique em um card para abrir. Itens desabilitados precisam de mais arquivos.
          </p>
          <div className="module-card-grid">
            {MODULE_CARDS.map((mod) => {
              const ready = isModuleReady(mod);
              const Icon = ICONS[mod.id] || FileText;
              return (
                <button
                  key={mod.id}
                  type="button"
                  className="module-card"
                  disabled={!ready}
                  onClick={() => setTab(mod.id)}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <Icon size={16} className={ready ? "text-cyan" : "text-muted"} />
                    <h4>{mod.title}</h4>
                  </div>
                  <p>{mod.description}</p>
                  <div className="module-card-meta">
                    <span>{mod.when}</span>
                    <span>{ready ? "Disponível" : `Precisa de ${mod.minDocs}+ arquivo(s)`}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {docCount === 0 && (
        <div style={{ marginTop: "20px", textAlign: "center" }}>
          <button className="btn btn-secondary" onClick={onSeedDemo} disabled={seedingDemo}>
            <Sparkles size={14} /> {seedingDemo ? "Carregando..." : "Carregar demonstração agora"}
          </button>
        </div>
      )}
    </div>
  );
}
