import React, { useRef, useState, useMemo, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Upload, Trash2, FileText, FileSpreadsheet, Eye, X, Edit3, Save, History, RotateCcw, FolderOpen, HardDrive, ExternalLink, ShieldCheck, AlertTriangle } from "lucide-react";
import { uploadDocument, uploadDocuments, deleteDocument, fetchDocumentText, saveDocumentText, fetchDocumentHistory, restoreDocumentVersion, revealDocumentSource, setDocumentReferenceStandard } from "../utils/api";
import { setUploadSession, getUploadSession, getDocumentAnalysis } from "../utils/analysisCache";
import { useToast } from "./Toast";
import FileExplorer from "./FileExplorer";
import EmptyState from "./EmptyState";
import PageGuide from "./PageGuide";
import { MODULE_GUIDES } from "../utils/moduleGuides";
import { isSpreadsheet, isTextDocument } from "../utils/docHelpers";
import AutoAnalysisPanel, { AnalysisBadge } from "./AutoAnalysisPanel";
import OperationProgress from "./OperationProgress";
import { useTimedOperation } from "../hooks/useTimedOperation";
import { OPERATION_ESTIMATES } from "../utils/operationEstimates";
import ProfileBadge from "./ProfileBadge";
import { getProfileLabel } from "../utils/documentProfiles";
import UploadWorkflowPanel from "./UploadWorkflowPanel";
import AnalysisProgressSteps from "./AnalysisProgressSteps";
import HighlightedDocumentText from "./HighlightedDocumentText";
import ProjectWorkspacePanel from "./ProjectWorkspacePanel";
import RevisionNoticePanel from "./RevisionNoticePanel";
import { computeRevisionMarks, revisionSummary } from "../utils/revisionMarks";
import { computeEditalMarks, editalMarksSummary } from "../utils/editalMarks";
import {
  useProjectWorkspaceStats,
  computeGuideActiveStep,
} from "../hooks/useProjectWorkspaceStats";

const SUPPORTED_EXT = /\.(pdf|docx?|xlsx?|csv|txt)$/i;

export default function DocumentManager({ documents, refreshDocs, onSeedDemo, seedingDemo }) {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);
  const uploadOp = useTimedOperation(OPERATION_ESTIMATES.upload, { taskName: "Upload e análise" });
  const [analyzing, setAnalyzing] = useState(false);
  const [lastAnalyzed, setLastAnalyzed] = useState([]);
  const [workspaceRefreshKey, setWorkspaceRefreshKey] = useState(0);

  const bumpWorkspace = useCallback(() => {
    setWorkspaceRefreshKey((k) => k + 1);
  }, []);

  const workspaceStats = useProjectWorkspaceStats(documents.length, workspaceRefreshKey);
  const guideActiveStep = computeGuideActiveStep(
    documents.length,
    workspaceStats.edital,
    workspaceStats.standards
  );

  const scrollToImport = useCallback(() => {
    setImportTab("upload");
    requestAnimationFrame(() => {
      document.getElementById("doc-import-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, []);
  const [error, setError] = useState("");
  const [importTab, setImportTab] = useState("explorer");
  const { showToast } = useToast();
  
  // Preview and Edit states
  const [previewDoc, setPreviewDoc] = useState(null);
  const [editedText, setEditedText] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [savingText, setSavingText] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const revisionToastShown = useRef(null);

  const previewAnalysis = previewDoc ? getDocumentAnalysis(previewDoc.filename) : null;
  const revisionMarks = useMemo(() => {
    if (!previewDoc || isEditing || !editedText || editedText === "Carregando...") return [];
    return computeRevisionMarks(editedText, previewAnalysis);
  }, [previewDoc, previewAnalysis, editedText, isEditing]);

  const editalMarks = useMemo(() => {
    if (!previewDoc || isEditing || !editedText || editedText === "Carregando...") return [];
    return computeEditalMarks(editedText, previewAnalysis);
  }, [previewDoc, previewAnalysis, editedText, isEditing]);

  const previewMarks = useMemo(
    () => [...editalMarks, ...revisionMarks].slice(0, 30),
    [editalMarks, revisionMarks]
  );

  const editalHighlightSummary = useMemo(() => editalMarksSummary(editalMarks), [editalMarks]);

  useEffect(() => {
    if (!previewDoc) {
      revisionToastShown.current = null;
      return;
    }
    if (revisionToastShown.current === previewDoc.filename) return;
    if (editedText === "Carregando..." || isEditing) return;
    const summary = revisionSummary(revisionMarks);
    if (summary) {
      showToast(`${summary.message} Trechos marcados em amarelo e sublinhados no texto.`, "warning");
      revisionToastShown.current = previewDoc.filename;
    }
  }, [previewDoc, editedText, isEditing, revisionMarks, showToast]);

  const handleFileChange = async (e) => {
    const fileList = Array.from(e.target.files || []);
    if (!fileList.length) return;
    await processUploadFiles(fileList);
    e.target.value = "";
  };

  const processUploadFiles = async (fileList) => {
    const supported = fileList.filter((f) => SUPPORTED_EXT.test(f.name));
    if (!supported.length) {
      setError("Nenhum arquivo suportado selecionado.");
      return;
    }
    uploadOp.start();
    setAnalyzing(true);
    setError("");
    try {
      const results = await uploadDocuments(supported);
      await refreshDocs();
      const analyzed = results.filter((r) => r.analysis);
      const errors = results.filter((r) => r.analysis_error);
      const names = analyzed.map((r) => r.filename);
      setLastAnalyzed(names);
      bumpWorkspace();
      if (names.length) {
        setUploadSession({ filenames: names, source: "upload" });
      }
      if (analyzed.length) {
        showToast(`${analyzed.length} arquivo(s) enviado(s) e analisado(s) automaticamente.`, "success");
      } else {
        showToast(`${supported.length} arquivo(s) enviado(s) com sucesso.`, "success");
      }
      if (errors.length) {
        showToast(`Análise falhou em ${errors.length} arquivo(s).`, "warning");
      }
    } catch (err) {
      setError("Erro ao enviar: " + err.message);
    } finally {
      uploadOp.finish({ silentToast: true });
      setAnalyzing(false);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    const fileList = Array.from(e.dataTransfer.files || []);
    if (!fileList.length) return;
    await processUploadFiles(fileList);
  };

  const handleDelete = async (filename) => {
    if (!confirm(`Tem certeza que deseja remover o documento ${filename}?`)) return;
    try {
      await deleteDocument(filename);
      await refreshDocs();
      bumpWorkspace();
    } catch (err) {
      setError("Erro ao remover documento: " + err.message);
    }
  };

  const textDocs = useMemo(() => documents.filter(isTextDocument), [documents]);
  const sheetDocs = useMemo(() => documents.filter(isSpreadsheet), [documents]);
  const session = useMemo(() => getUploadSession(), [documents.length, lastAnalyzed.length]);
  const workflowActive = Boolean(session?.filenames?.length);
  const analyzedPanels = useMemo(
    () => (lastAnalyzed.length > 0 ? lastAnalyzed : session?.filenames || []).slice(0, 3),
    [lastAnalyzed, session]
  );

  const handleOpenPreview = useCallback(async (doc) => {
    setPreviewDoc(doc);
    setIsEditing(false);
    setEditedText("Carregando...");
    setHistory([]);
    try {
      const text = await fetchDocumentText(doc.filename);
      setEditedText(text);
      if (isTextDocument(doc)) {
        setHistoryLoading(true);
        try {
          const hist = await fetchDocumentHistory(doc.filename);
          setHistory(hist);
        } catch {
          /* histórico indisponível offline */
        } finally {
          setHistoryLoading(false);
        }
      }
    } catch {
      setEditedText("Erro ao extrair conteúdo.");
    }
  }, []);

  const handleRestoreVersion = async (version) => {
    if (!previewDoc) return;
    if (!confirm(`Restaurar a versão ${version} de "${previewDoc.filename}"?`)) return;
    try {
      await restoreDocumentVersion(previewDoc.filename, version);
      const text = await fetchDocumentText(previewDoc.filename);
      setEditedText(text);
      setIsEditing(false);
      await refreshDocs();
      const hist = await fetchDocumentHistory(previewDoc.filename);
      setHistory(hist);
      showToast(`Versão ${version} restaurada.`, "success");
      bumpWorkspace();
    } catch (err) {
      showToast("Erro ao restaurar versão: " + err.message, "error");
    }
  };

  const handleSaveText = async () => {
    if (!previewDoc) return;
    setSavingText(true);
    try {
      await saveDocumentText(previewDoc.filename, editedText);
      await refreshDocs();
      setIsEditing(false);
      showToast("Alterações salvas.", "success");
      bumpWorkspace();
      try {
        const hist = await fetchDocumentHistory(previewDoc.filename);
        setHistory(hist);
      } catch { /* offline */ }
    } catch (err) {
      showToast("Erro ao salvar alterações: " + err.message, "error");
    } finally {
      setSavingText(false);
    }
  };

  const formatSize = (bytes) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const handleToggleReference = async (doc, forceValue) => {
    const next = typeof forceValue === "boolean" ? forceValue : !doc.is_reference_standard;
    let note = doc.reference_note || null;
    if (next) {
      const input = window.prompt(
        "Descrição opcional deste padrão (ex: Proposta homologada 2024):",
        note || ""
      );
      if (input === null) return;
      note = input.trim() || null;
    }
    try {
      await setDocumentReferenceStandard(doc.filename, { is_reference: next, reference_note: note });
      await refreshDocs();
      bumpWorkspace();
      showToast(
        next ? `"${doc.filename}" marcado como padrão de referência.` : "Padrão de referência removido.",
        "success"
      );
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleRevealSource = async (doc) => {
    const path = doc?.source_path;
    if (!path) {
      showToast("Este arquivo foi enviado pelo navegador — não há caminho local salvo.", "warning");
      return;
    }
    try {
      await revealDocumentSource(doc.filename);
      showToast("Abrindo local original no Explorer...", "info");
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const renderDocRow = (doc, key) => {
    const sheet = isSpreadsheet(doc);
    return (
      <tr key={key}>
        <td style={{ fontWeight: 500, color: "hsl(var(--text-primary))" }}>
          <span style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            {sheet ? (
              <FileSpreadsheet size={16} style={{ color: "hsl(var(--accent-cyan))" }} />
            ) : (
              <FileText size={16} style={{ color: "hsl(var(--accent-purple))" }} />
            )}
            {doc.filename}
            <ProfileBadge filename={doc.filename} mimeType={doc.mime_type} />
            {doc.is_reference_standard && (
              <span className="badge badge-reference" title={doc.reference_note || "Modelo aprovado"}>
                <ShieldCheck size={10} /> Modelo
              </span>
            )}
            <AnalysisBadge filename={doc.filename} />
          </span>
        </td>
        <td style={{ color: "hsl(var(--text-secondary))" }}>
          {doc.profile ? getProfileLabel(doc.profile) : sheet ? "Planilha (XLSX/CSV)" : "Texto Técnico"}
        </td>
        <td style={{ color: "hsl(var(--text-muted))" }}>{formatSize(doc.size)}</td>
        <td style={{ textAlign: "right" }}>
          <div style={{ display: "inline-flex", gap: "8px" }}>
            <button
              className={`btn btn-secondary${doc.is_reference_standard ? " btn-reference-active" : ""}`}
              style={{ padding: "6px" }}
              title={doc.is_reference_standard ? "Remover modelo aprovado" : "Marcar como modelo aprovado (exemplo de boa redação)"}
              onClick={() => handleToggleReference(doc)}
            >
              <ShieldCheck size={14} />
            </button>
            <button
              className="btn btn-secondary"
              style={{ padding: "6px" }}
              title={sheet ? "Visualizar resumo da planilha" : "Visualizar e editar conteúdo"}
              onClick={() => handleOpenPreview(doc)}
            >
              <Eye size={14} />
            </button>
            <button
              className="btn btn-danger"
              style={{ padding: "6px" }}
              title="Excluir Arquivo"
              onClick={() => handleDelete(doc.filename)}
            >
              <Trash2 size={14} />
            </button>
          </div>
        </td>
      </tr>
    );
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title font-outfit">Gerenciador de Documentos</h1>
        <p className="page-subtitle">
          Envie o edital, vincule os documentos e acompanhe conformidade e passos por tema — tudo em um só lugar.
        </p>
      </div>

      <PageGuide
        {...MODULE_GUIDES.documents}
        activeStep={guideActiveStep}
      />

      {documents.length > 0 && (
        <ProjectWorkspacePanel
          documents={documents}
          refreshKey={workspaceRefreshKey}
          onGoUpload={scrollToImport}
          onToggleReference={handleToggleReference}
          onUpdated={() => {
            refreshDocs();
            bumpWorkspace();
          }}
          navigate={navigate}
        />
      )}

      <div className="layout-two-col" id="doc-import-section">
        <div className="layout-stack">
          <div className="tab-bar">
            <button
              className={`btn ${importTab === "explorer" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setImportTab("explorer")}
            >
              <HardDrive size={14} /> Acessar na Máquina
            </button>
            <button
              className={`btn ${importTab === "upload" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setImportTab("upload")}
            >
              <Upload size={14} /> Enviar Arquivos
            </button>
          </div>

          {importTab === "upload" ? (
          <div className="card">
            <h3 className="card-title"><Upload size={18} /> Enviar Novo Arquivo</h3>
            
            <div 
              className="upload-zone"
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="upload-icon" />
              <p style={{ fontWeight: 600, fontSize: "14px", marginBottom: "8px" }}>
                {uploadOp.loading ? (analyzing ? "Enviando e analisando..." : "Enviando...") : "Arrastar e soltar ou clique para selecionar"}
              </p>
              <p style={{ color: "hsl(var(--text-muted))", fontSize: "12px" }}>
                PDF, DOCX, XLSX, CSV, TXT — múltiplos arquivos
              </p>
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileChange} 
                style={{ display: "none" }} 
                accept=".pdf,.docx,.doc,.xlsx,.xls,.csv,.txt"
                multiple
              />
            </div>

            <div style={{ display: "flex", gap: "8px", marginTop: "12px" }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ flex: 1 }}
                onClick={() => folderInputRef.current?.click()}
              >
                <FolderOpen size={14} /> Selecionar Pasta (navegador)
              </button>
              <input
                type="file"
                ref={folderInputRef}
                style={{ display: "none" }}
                webkitdirectory=""
                directory=""
                multiple
                onChange={handleFileChange}
              />
            </div>

            {(uploadOp.loading || uploadOp.elapsedMs != null) && (
              <div style={{ marginTop: "12px" }}>
                <OperationProgress
                  variant="compact"
                  loading={uploadOp.loading}
                  elapsedMs={uploadOp.elapsedMs}
                  remainingMs={uploadOp.remainingMs}
                  elapsedSoFar={uploadOp.elapsedSoFar}
                  progress={uploadOp.progress}
                  message={analyzing ? "Enviando arquivos e executando análise automática..." : "Enviando arquivos..."}
                  onDismiss={uploadOp.clearElapsed}
                  labelDone="Upload concluído em"
                />
                {analyzing && uploadOp.loading && (
                  <AnalysisProgressSteps progress={uploadOp.progress} loading={uploadOp.loading} />
                )}
              </div>
            )}

            {error && (
              <p style={{ fontSize: "13px", color: "hsl(var(--status-error))", marginTop: "12px", textAlign: "center" }}>
                {error}
              </p>
            )}
          </div>
          ) : (
            <FileExplorer
              onImportComplete={(result) => {
                refreshDocs();
                const names = result?.analyses?.filter((a) => a.ok).map((a) => a.filename)
                  || result?.imported?.map((i) => i.filename)
                  || [];
                if (names.length) {
                  setLastAnalyzed(names);
                  bumpWorkspace();
                  setUploadSession({ filenames: names, source: "import" });
                }
              }}
            />
          )}
        </div>

        {/* File list */}
        <div className="card">
          <h3 className="card-title">
            Arquivos no Projeto ({documents.length})
            {sheetDocs.length > 0 && (
              <span style={{ fontSize: "12px", fontWeight: 500, color: "hsl(var(--accent-cyan))", marginLeft: "8px" }}>
                · {sheetDocs.length} planilha(s)
              </span>
            )}
          </h3>
          
          {documents.length === 0 ? (
            <EmptyState
              title="Nenhum documento no projeto"
              description="O pacote de demonstração inclui edital, propostas e a planilha Planilha_Acidentes_Operacionais_2025.xlsx."
              steps={[
                "Clique em «Carregar Demonstração» ou envie seus arquivos",
                "Confira a planilha na seção abaixo",
                "Use Análise de Planilhas para gerar cenários de emergência",
              ]}
              onSeedDemo={onSeedDemo}
              seeding={seedingDemo}
            />
          ) : (
            <div style={{ marginTop: "12px", display: "flex", flexDirection: "column", gap: "20px" }}>
              <UploadWorkflowPanel
                documents={documents}
                navigate={navigate}
                refreshKey={lastAnalyzed.join("|")}
              />

              {textDocs.length > 0 && (
                <div className="doc-section">
                  <h4 className="section-heading">Documentos de texto ({textDocs.length})</h4>
                  <div className="data-table-wrapper">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Nome</th>
                          <th>Tipo</th>
                          <th>Tamanho</th>
                          <th style={{ textAlign: "right" }}>Ações</th>
                        </tr>
                      </thead>
                      <tbody>{textDocs.map((doc, idx) => renderDocRow(doc, `t-${idx}`))}</tbody>
                    </table>
                  </div>
                </div>
              )}

              {sheetDocs.length > 0 && (
                <div className="doc-section">
                  <h4 className="section-heading section-heading--cyan">Planilhas ({sheetDocs.length})</h4>
                  <div className="data-table-wrapper">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Nome</th>
                          <th>Tipo</th>
                          <th>Tamanho</th>
                          <th style={{ textAlign: "right" }}>Ações</th>
                        </tr>
                      </thead>
                      <tbody>{sheetDocs.map((doc, idx) => renderDocRow(doc, `s-${idx}`))}</tbody>
                    </table>
                  </div>
                </div>
              )}

              {sheetDocs.length === 0 && (
                <p style={{ fontSize: "13px", color: "hsl(var(--text-secondary))", padding: "12px 0" }}>
                  Nenhuma planilha ainda. Envie um arquivo <strong>.xlsx</strong> ou <strong>.csv</strong>, ou carregue a demonstração.
                </p>
              )}

              {!workflowActive &&
                analyzedPanels.map((fname) => (
                  <AutoAnalysisPanel
                    key={fname}
                    filename={fname}
                    navigate={navigate}
                    documents={documents}
                  />
                ))}
            </div>
          )}
        </div>
      </div>

      {/* Editor & Preview Modal */}
      {previewDoc && (
        <div style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: "rgba(0,0,0,0.82)",
          zIndex: 1000,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "40px"
        }}>
          <div className="card" style={{
            width: "100%",
            maxWidth: "900px",
            height: "82vh",
            display: "flex",
            flexDirection: "column",
            position: "relative",
            background: "hsl(var(--bg-card))",
            padding: "24px 28px"
          }}>
            <button 
              className="btn btn-secondary" 
              style={{
                position: "absolute",
                top: "16px",
                right: "16px",
                padding: "8px"
              }}
              onClick={() => setPreviewDoc(null)}
            >
              <X size={16} />
            </button>
            
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid hsl(var(--border-light))", paddingBottom: "14px", marginRight: "36px", flexWrap: "wrap", gap: "10px" }}>
              <h3 className="card-title" style={{ margin: 0 }}>
                {isSpreadsheet(previewDoc) ? (
                  <FileSpreadsheet size={18} style={{ color: "hsl(var(--accent-cyan))" }} />
                ) : (
                  <FileText size={18} style={{ color: "hsl(var(--accent-purple))" }} />
                )}
                {previewDoc.filename}
              </h3>

              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                {previewDoc.source_path && (
                  <button type="button" className="btn btn-secondary" onClick={() => handleRevealSource(previewDoc)} title={previewDoc.source_path}>
                    <ExternalLink size={14} /> Abrir na máquina
                  </button>
                )}
                {isTextDocument(previewDoc) && (
                  <>
                  {isEditing ? (
                    <button className="btn btn-primary" onClick={handleSaveText} disabled={savingText}>
                      <Save size={14} /> {savingText ? "Salvando..." : "Salvar Alterações"}
                    </button>
                  ) : (
                    <button className="btn btn-secondary" onClick={() => setIsEditing(true)}>
                      <Edit3 size={14} /> Editar Texto
                    </button>
                  )}
                  </>
                )}
              </div>
            </div>

            {previewDoc.source_path && (
              <p style={{ fontSize: "11px", color: "hsl(var(--text-muted))", marginTop: "10px", wordBreak: "break-all" }}>
                Origem local: {previewDoc.source_path}
              </p>
            )}

            <div style={{
              overflowY: "auto",
              flexGrow: 1,
              marginTop: "20px",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
              minHeight: 0,
            }}>
              {!isEditing && editalHighlightSummary && (
                <div className="edital-preview-notice">
                  <AlertTriangle size={14} />
                  <span>{editalHighlightSummary.message}</span>
                </div>
              )}
              {!isEditing && revisionMarks.length > 0 && (
                <RevisionNoticePanel marks={revisionMarks} compact />
              )}
              <div style={{
                overflowY: "auto",
                flexGrow: 1,
                display: "grid",
                gridTemplateColumns: history.length > 0 ? "1fr 220px" : "1fr",
                gap: "16px",
                minHeight: 0,
              }}>
              <div style={{
                background: "rgba(0,0,0,0.3)",
                borderRadius: "8px",
                border: "1px solid hsl(var(--border-light))",
                overflow: "hidden",
              }}>
              {isEditing ? (
                <textarea
                  className="form-textarea"
                  style={{
                    width: "100%",
                    height: "100%",
                    minHeight: "50vh",
                    border: "none",
                    borderRadius: "0",
                    fontFamily: "monospace",
                    fontSize: "13px",
                    lineHeight: "1.6",
                    background: "transparent",
                    resize: "none",
                    padding: "16px"
                  }}
                  value={editedText}
                  onChange={(e) => setEditedText(e.target.value)}
                />
              ) : (
                <HighlightedDocumentText
                  text={editedText}
                  marks={previewMarks}
                  className="document-preview-text"
                />
              )}
              </div>

              {history.length > 0 && (
                <div style={{
                  background: "rgba(0,0,0,0.2)",
                  borderRadius: "8px",
                  border: "1px solid hsl(var(--border-light))",
                  padding: "12px",
                  overflowY: "auto",
                }}>
                  <h4 style={{ fontSize: "12px", fontWeight: 700, display: "flex", alignItems: "center", gap: "6px", marginBottom: "12px" }}>
                    <History size={14} /> Histórico
                  </h4>
                  {historyLoading ? (
                    <p style={{ fontSize: "11px", color: "hsl(var(--text-muted))" }}>Carregando...</p>
                  ) : (
                    history.map((h) => (
                      <div key={h.version} style={{
                        display: "flex", justifyContent: "space-between", alignItems: "center",
                        padding: "8px 0", borderBottom: "1px solid hsl(var(--border-light))",
                        fontSize: "11px",
                      }}>
                        <div>
                          <strong>v{h.version}</strong>
                          <p style={{ color: "hsl(var(--text-muted))", marginTop: "2px" }}>
                            {new Date(h.created_at).toLocaleString("pt-BR")}
                          </p>
                        </div>
                        <button
                          className="btn btn-secondary"
                          style={{ padding: "4px 6px" }}
                          title="Restaurar esta versão"
                          onClick={() => handleRestoreVersion(h.version)}
                        >
                          <RotateCcw size={12} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
