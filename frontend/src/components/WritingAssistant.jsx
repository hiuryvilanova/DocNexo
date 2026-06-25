import React, { useCallback, useEffect, useState, useMemo, useRef } from "react";
import { useLocation } from "react-router-dom";
import { Sparkles, Copy, RefreshCw, ArrowLeftRight, Check, FileText, PenLine } from "lucide-react";
import { fetchWritingAssistance, fetchDocumentText } from "../utils/api";
import { getDocumentAnalysis } from "../utils/analysisCache";
import { isSpreadsheet } from "../utils/docHelpers";
import EmptyState from "./EmptyState";
import PageGuide from "./PageGuide";
import OperationProgress from "./OperationProgress";
import { useTimedOperation } from "../hooks/useTimedOperation";
import { OPERATION_ESTIMATES } from "../utils/operationEstimates";
import { useToast } from "./Toast";
import { MODULE_GUIDES } from "../utils/moduleGuides";
import HighlightedDocumentText from "./HighlightedDocumentText";
import RevisionNoticePanel from "./RevisionNoticePanel";
import { computeRevisionMarks, revisionSummary } from "../utils/revisionMarks";

function severityBadge(sev) {
  const key = (sev || "").toLowerCase();
  if (key === "alta") return <span className="badge badge-error" style={{ fontSize: "9px" }}>Alta</span>;
  if (key === "média" || key === "media") return <span className="badge badge-warning" style={{ fontSize: "9px" }}>Média</span>;
  return <span className="badge badge-success" style={{ fontSize: "9px" }}>Baixa</span>;
}

export default function WritingAssistant({
  documents = [],
  writingContext,
  clearWritingContext,
  onGoDocuments,
  onSeedDemo,
  seedingDemo,
}) {
  const location = useLocation();
  const { showToast } = useToast();
  const writeOp = useTimedOperation(OPERATION_ESTIMATES.writing, { taskName: "Geração de texto" });
  const [selectedFile, setSelectedFile] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [activeSuggestionId, setActiveSuggestionId] = useState(null);
  const [editorText, setEditorText] = useState("");
  const [prompt, setPrompt] = useState("");
  const [tone, setTone] = useState("tecnico");
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [suggestedText, setSuggestedText] = useState("");
  const [copied, setCopied] = useState(false);
  const [showRevisionMarks, setShowRevisionMarks] = useState(true);
  const revisionToastShown = useRef(null);

  const docAnalysis = selectedFile ? getDocumentAnalysis(selectedFile) : null;
  const revisionMarks = useMemo(
    () => (editorText ? computeRevisionMarks(editorText, docAnalysis) : []),
    [editorText, docAnalysis]
  );

  const analyzedDocs = documents.filter((doc) => {
    const cached = getDocumentAnalysis(doc.filename);
    return cached?.writing_suggestions?.length > 0;
  });

  useEffect(() => {
    const fromNav = location.state?.filename;
    if (fromNav && documents.some((d) => d.filename === fromNav)) {
      setSelectedFile(fromNav);
      return;
    }
    if (analyzedDocs.length > 0 && !selectedFile) {
      setSelectedFile(analyzedDocs[0].filename);
    }
  }, [documents, analyzedDocs, location.state, selectedFile]);

  useEffect(() => {
    if (writingContext) {
      if (writingContext.filename) setSelectedFile(writingContext.filename);
      if (writingContext.text !== undefined) setEditorText(writingContext.text);
      if (writingContext.prompt !== undefined) setPrompt(writingContext.prompt);
      if (writingContext.tone !== undefined) setTone(writingContext.tone);
      clearWritingContext();
    }
  }, [writingContext, clearWritingContext]);

  useEffect(() => {
    if (!selectedFile) {
      setSuggestions([]);
      return;
    }
    const cached = getDocumentAnalysis(selectedFile);
    setSuggestions(cached?.writing_suggestions || []);
    setActiveSuggestionId(null);
  }, [selectedFile]);

  useEffect(() => {
    if (!selectedFile) return;
    const doc = documents.find((d) => d.filename === selectedFile);
    if (!doc || isSpreadsheet(doc)) return;

    let cancelled = false;
    setLoadingDoc(true);
    fetchDocumentText(selectedFile)
      .then((text) => {
        if (!cancelled && text) setEditorText(text);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingDoc(false);
      });
    return () => { cancelled = true; };
  }, [selectedFile, documents]);

  useEffect(() => {
    if (!selectedFile || loadingDoc) return;
    if (revisionToastShown.current === selectedFile) return;
    const summary = revisionSummary(revisionMarks);
    if (summary && showRevisionMarks) {
      showToast(`${summary.message} Trechos destacados em amarelo no editor.`, "warning");
      revisionToastShown.current = selectedFile;
    }
  }, [selectedFile, loadingDoc, revisionMarks, showRevisionMarks, showToast]);

  useEffect(() => {
    revisionToastShown.current = null;
  }, [selectedFile]);

  const handleGenerate = useCallback(async (overridePrompt, overrideTone) => {
    const usePrompt = overridePrompt ?? prompt;
    const useTone = overrideTone ?? tone;
    if (!usePrompt.trim()) {
      showToast("Selecione uma sugestão ou descreva o que a IA deve redigir.", "warning");
      return;
    }

    writeOp.start();
    setSuggestedText("");
    setCopied(false);
    try {
      const resultText = await fetchWritingAssistance(editorText, usePrompt, useTone);
      setSuggestedText(resultText);
    } catch (err) {
      showToast("Erro no assistente de redação: " + err.message, "error");
    } finally {
      writeOp.finish();
    }
  }, [editorText, prompt, tone, showToast, writeOp.start, writeOp.finish]);

  const applySuggestion = (suggestion, generateNow = false) => {
    setPrompt(suggestion.prompt);
    setTone(suggestion.tone || "tecnico");
    setActiveSuggestionId(suggestion.id);
    if (generateNow) {
      handleGenerate(suggestion.prompt, suggestion.tone || "tecnico");
    }
  };

  const handleCopyToClipboard = () => {
    if (!suggestedText) return;
    navigator.clipboard.writeText(suggestedText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleReplaceText = () => {
    if (!suggestedText) return;
    setEditorText(suggestedText);
    setSuggestedText("");
  };

  const wordCount = editorText.trim() === "" ? 0 : editorText.trim().split(/\s+/).length;
  const guide = MODULE_GUIDES.writer;
  const activeStep = documents.length === 0 ? 0 : !selectedFile ? 0 : suggestions.length ? 1 : 2;

  if (documents.length === 0) {
    return (
      <div>
        <div className="page-header">
          <h1 className="page-title">Assistente de Redação Técnica</h1>
          <p className="page-subtitle">Reescreva parágrafos, elabore pareceres técnicos ou redija justificativas baseadas em requisitos.</p>
        </div>
        <EmptyState
          icon={PenLine}
          title="Nenhum documento para redigir"
          description="Importe arquivos na aba Documentos. Após a análise automática, as sugestões de redação aparecerão aqui."
          onGoDocuments={onGoDocuments}
          onSeedDemo={onSeedDemo}
          seeding={seedingDemo}
        />
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Assistente de Redação Técnica</h1>
        <p className="page-subtitle">
          Sugestões automáticas após a leitura do documento — escolha um trecho para redigir ou corrigir com IA.
        </p>
      </div>

      <PageGuide {...guide} activeStep={activeStep} />

      <div className="card" style={{ marginBottom: "20px", padding: "16px 20px" }}>
        <label className="form-label">Documento analisado</label>
        <select
          className="form-input"
          value={selectedFile}
          onChange={(e) => setSelectedFile(e.target.value)}
          style={{ maxWidth: "480px" }}
        >
          <option value="">Selecione um arquivo...</option>
          {documents.map((doc) => (
            <option key={doc.filename} value={doc.filename}>
              {doc.filename}
              {getDocumentAnalysis(doc.filename)?.writing_suggestions?.length ? " — com sugestões" : ""}
            </option>
          ))}
        </select>
        {selectedFile && suggestions.length === 0 && (
          <p className="text-secondary" style={{ fontSize: "12px", marginTop: "10px" }}>
            Este arquivo ainda não foi analisado. Volte em Documentos e envie novamente ou aguarde a análise automática.
          </p>
        )}
      </div>

      {selectedFile && suggestions.length > 0 && (
        <div className="card panel-suggestions">
          <h3 className="card-title" style={{ marginBottom: "4px" }}>
            <Sparkles size={18} className="text-purple" />
            Sugestões após leitura — {selectedFile}
          </h3>
          <p className="text-secondary" style={{ fontSize: "12px", marginBottom: "14px" }}>
            {suggestions.length} trecho(s) identificado(s) para redigir ou fortalecer com base na análise automática.
          </p>
          <div className="layout-stack" style={{ gap: "10px" }}>
            {suggestions.map((s) => (
              <div
                key={s.id}
                className={`suggestion-card ${activeSuggestionId === s.id ? "suggestion-card--active" : ""}`}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px", flexWrap: "wrap" }}>
                  <div style={{ flex: 1, minWidth: "200px" }}>
                    <p className="suggestion-card-title">
                      <FileText size={14} style={{ opacity: 0.7 }} />
                      {s.title}
                      {severityBadge(s.severity)}
                    </p>
                    {s.reason && (
                      <p className="text-secondary" style={{ fontSize: "12px", lineHeight: 1.5 }}>{s.reason}</p>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: "8px", flexShrink: 0 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() => applySuggestion(s, false)}
                    >
                      Usar sugestão
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-xs"
                      onClick={() => applySuggestion(s, true)}
                      disabled={writeOp.loading}
                    >
                      Gerar texto
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="writer-layout">
        <div className="card text-editor-container">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "8px" }}>
            <h3 className="card-title" style={{ margin: 0 }}>Editor de Rascunho</h3>
            {revisionMarks.length > 0 && (
              <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "hsl(var(--text-secondary))", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={showRevisionMarks}
                  onChange={(e) => setShowRevisionMarks(e.target.checked)}
                />
                Destacar revisões no texto
              </label>
            )}
          </div>
          {revisionMarks.length > 0 && showRevisionMarks && (
            <RevisionNoticePanel marks={revisionMarks} compact />
          )}
          {loadingDoc && (
            <p style={{ fontSize: "11px", color: "hsl(var(--text-secondary))", marginBottom: "8px" }}>Carregando texto do documento...</p>
          )}
          {showRevisionMarks && revisionMarks.length > 0 && (
            <div className="editor-revision-preview">
              <p style={{ fontSize: "11px", color: "hsl(var(--text-muted))", marginBottom: "8px" }}>
                Trechos a revisar (amarelo = atenção):
              </p>
              <HighlightedDocumentText
                text={editorText}
                marks={revisionMarks}
                className="editor-textarea highlighted-editor-text"
              />
            </div>
          )}
          <textarea
            className="form-textarea editor-textarea"
            placeholder="Digite ou cole seu rascunho de texto técnico aqui... Ou escolha uma sugestão acima para preencher as instruções automaticamente."
            value={editorText}
            onChange={(e) => setEditorText(e.target.value)}
          />
          <div className="editor-footer">
            <span>{wordCount} palavras</span>
            <span>{selectedFile ? `Contexto: ${selectedFile}` : "Rascunho local"}</span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div className="card">
            <h3 className="card-title"><Sparkles size={18} style={{ color: "hsl(var(--accent-purple))" }} /> Instruções de Redação</h3>

            <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginTop: "12px" }}>
              <div>
                <label style={{ display: "block", fontSize: "12px", color: "hsl(var(--text-secondary))", marginBottom: "6px", fontWeight: 600 }}>
                  Tom de Linguagem Técnico
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  {["tecnico", "executivo", "juridico", "simples"].map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={`btn ${tone === t ? "btn-primary" : "btn-secondary"}`}
                      onClick={() => setTone(t)}
                      style={{ fontSize: "12px", padding: "8px" }}
                    >
                      {t === "tecnico" && "Técnico / Engenharia"}
                      {t === "executivo" && "Executivo / Simples"}
                      {t === "juridico" && "Jurídico / Edital"}
                      {t === "simples" && "Linguagem Direta"}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", color: "hsl(var(--text-secondary))", marginBottom: "6px", fontWeight: 600 }}>
                  O que a IA deve fazer? (Instruções detalhadas)
                </label>
                <textarea
                  className="form-textarea"
                  style={{ minHeight: "100px" }}
                  placeholder="Selecione uma sugestão acima ou descreva o que redigir..."
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                />
              </div>

              <button type="button" className="btn btn-primary" style={{ width: "100%", padding: "12px" }} onClick={() => handleGenerate()} disabled={writeOp.loading}>
                {writeOp.loading ? (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                    <RefreshCw size={14} style={{ animation: "spin 1s linear infinite" }} /> Processando Redação...
                  </span>
                ) : (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                    <Sparkles size={14} /> Aplicar Inteligência
                  </span>
                )}
              </button>

              {(writeOp.loading || writeOp.elapsedMs != null) && (
                <OperationProgress
                  variant="compact"
                  loading={writeOp.loading}
                  elapsedMs={writeOp.elapsedMs}
                  remainingMs={writeOp.remainingMs}
                  elapsedSoFar={writeOp.elapsedSoFar}
                  progress={writeOp.progress}
                  message="Gerando redação técnica com IA..."
                  onDismiss={writeOp.clearElapsed}
                />
              )}
            </div>
          </div>

          {suggestedText && (
            <div className="card result-card" style={{ animation: "fadeIn 0.4s ease" }}>
              <h3 className="card-title" style={{ justifyContent: "space-between" }}>
                <span>Sugestão DocNexo</span>
                <span className="badge badge-success" style={{ fontSize: "9px" }}>Gerado</span>
              </h3>

              <div className="result-preview">
                {suggestedText}
              </div>

              <div style={{ display: "flex", gap: "10px", marginTop: "16px" }}>
                <button type="button" className="btn btn-secondary" style={{ flexGrow: 1 }} onClick={handleCopyToClipboard}>
                  {copied ? (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}><Check size={14} /> Copiado</span>
                  ) : (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}><Copy size={14} /> Copiar</span>
                  )}
                </button>
                <button type="button" className="btn btn-primary" style={{ flexGrow: 1 }} onClick={handleReplaceText}>
                  <ArrowLeftRight size={14} /> Substituir no Editor
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
