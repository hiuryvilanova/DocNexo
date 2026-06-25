import React, { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { GitCompare, HelpCircle, Layers, FileText, Check } from "lucide-react";
import { compareDocuments } from "../utils/api";
import EmptyState from "./EmptyState";
import PageGuide from "./PageGuide";
import OperationProgress from "./OperationProgress";
import { useTimedOperation } from "../hooks/useTimedOperation";
import { OPERATION_ESTIMATES } from "../utils/operationEstimates";
import { useToast } from "./Toast";
import { MODULE_GUIDES } from "../utils/moduleGuides";
import { isTextDocument } from "../utils/docHelpers";
import { inferDocumentRole } from "../utils/analysisWorkflow";
import { sanitizeHtml } from "../utils/sanitizeHtml";

export default function Comparer({ documents, onGoDocuments, onSeedDemo, seedingDemo }) {
  const location = useLocation();
  const { showToast } = useToast();
  const compareOp = useTimedOperation(OPERATION_ESTIMATES.compare, { taskName: "Comparação de versões" });
  const [fileA, setFileA] = useState("");
  const [fileB, setFileB] = useState("");
  const [result, setResult] = useState(null);
  const [activeTab, setActiveTab] = useState("ai"); // "ai" or "diff"

  const textDocs = documents.filter(isTextDocument);

  useEffect(() => {
    const st = location.state;
    if (st?.fileA && textDocs.some((d) => d.filename === st.fileA)) setFileA(st.fileA);
    if (st?.fileB && textDocs.some((d) => d.filename === st.fileB)) setFileB(st.fileB);
    if (!st?.fileA && !st?.fileB && textDocs.length >= 2) {
      const propostas = textDocs.filter((d) => inferDocumentRole(d.filename) === "proposta");
      if (propostas.length >= 2 && !fileA && !fileB) {
        setFileA(propostas[0].filename);
        setFileB(propostas[propostas.length - 1].filename);
      }
    }
  }, [location.state, textDocs]);

  if (textDocs.length < 2) {
    return (
      <div>
        <div className="page-header">
          <h1 className="page-title">Comparador de Documentos</h1>
          <p className="page-subtitle">Selecione duas versões de um relatório, proposta ou minuta e veja o que mudou.</p>
        </div>
        <EmptyState
          title={textDocs.length === 0 ? "Nenhum documento de texto" : "Precisa de pelo menos 2 documentos"}
          description="Envie ou carregue a demonstração com edital e propostas para comparar versões."
          onGoDocuments={onGoDocuments}
          onSeedDemo={onSeedDemo}
          seeding={seedingDemo}
        />
      </div>
    );
  }

  const handleCompare = async () => {
    if (!fileA || !fileB) {
      showToast("Selecione dois arquivos para comparar.", "warning");
      return;
    }
    
    compareOp.start();
    setResult(null);
    try {
      const data = await compareDocuments(fileA, fileB);
      setResult(data);
    } catch (err) {
      showToast("Erro ao comparar documentos: " + err.message, "error");
    } finally {
      compareOp.finish();
    }
  };

  const guide = MODULE_GUIDES.compare;
  const activeStep = !fileA ? 0 : !fileB ? 1 : result ? 3 : 2;

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Comparador de Documentos</h1>
        <p className="page-subtitle">Veja o que mudou entre duas versões e entenda o impacto das alterações.</p>
      </div>

      <PageGuide {...guide} activeStep={activeStep} />

      <div className="doc-select-bar">
        <div style={{ flexGrow: 1 }}>
          <label style={{ display: "block", fontSize: "12px", color: "hsl(var(--text-secondary))", marginBottom: "6px", fontWeight: 600 }}>
            Versão original (mais antiga)
          </label>
          <select className="form-select" value={fileA} onChange={(e) => setFileA(e.target.value)}>
            <option value="">Selecione o arquivo...</option>
            {textDocs.map((doc, idx) => (
              <option key={idx} value={doc.filename}>{doc.filename}</option>
            ))}
          </select>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", paddingTop: "20px" }}>
          <GitCompare size={18} style={{ color: "hsl(var(--text-muted))" }} />
        </div>

        <div style={{ flexGrow: 1 }}>
          <label style={{ display: "block", fontSize: "12px", color: "hsl(var(--text-secondary))", marginBottom: "6px", fontWeight: 600 }}>
            Versão revisada (mais recente)
          </label>
          <select className="form-select" value={fileB} onChange={(e) => setFileB(e.target.value)}>
            <option value="">Selecione o arquivo...</option>
            {textDocs.map((doc, idx) => (
              <option key={idx} value={doc.filename}>{doc.filename}</option>
            ))}
          </select>
        </div>

        <div style={{ paddingTop: "20px" }}>
          <button className="btn btn-primary" onClick={handleCompare} disabled={compareOp.loading}>
            {compareOp.loading ? "Processando..." : "Comparar Arquivos"}
          </button>
        </div>
      </div>

      {(compareOp.loading || compareOp.elapsedMs != null) && (
        <OperationProgress
          loading={compareOp.loading}
          elapsedMs={compareOp.elapsedMs}
          remainingMs={compareOp.remainingMs}
          elapsedSoFar={compareOp.elapsedSoFar}
          progress={compareOp.progress}
          message="Gerando mapa de alterações e solicitando auditoria à IA..."
          onDismiss={compareOp.clearElapsed}
        />
      )}

      {result && (
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          {/* Comparison summary headers */}
          <div className="dashboard-grid">
            <div className="card" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <span style={{ fontSize: "13px", color: "hsl(var(--text-secondary))" }}>Quão parecidos estão</span>
                <div className="stat-val" style={{ color: "hsl(var(--accent-cyan))" }}>{result.similarity}%</div>
                <p className="stat-hint">100% = textos idênticos; abaixo de 70% = mudanças relevantes</p>
              </div>
              <div className="stat-icon-wrapper" style={{ borderColor: "hsla(190, 90%, 50%, 0.3)" }}>
                <Layers size={22} style={{ color: "hsl(var(--accent-cyan))" }} />
              </div>
            </div>

            <div className="card" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <span style={{ fontSize: "13px", color: "hsl(var(--text-secondary))" }}>Palavras no Documento A</span>
                <div className="stat-val">{result.word_count_a}</div>
              </div>
              <div className="stat-icon-wrapper">
                <FileText size={22} style={{ color: "hsl(var(--text-muted))" }} />
              </div>
            </div>

            <div className="card" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <span style={{ fontSize: "13px", color: "hsl(var(--text-secondary))" }}>Palavras no Documento B</span>
                <div className="stat-val">{result.word_count_b}</div>
              </div>
              <div className="stat-icon-wrapper" style={{ borderColor: "hsla(262, 80%, 60%, 0.3)" }}>
                <FileText size={22} style={{ color: "hsl(var(--accent-purple))" }} />
              </div>
            </div>
          </div>

          {/* Detailed results tabs */}
          <div className="card">
            <div className="tabs-header">
              <button 
                className={`tab-btn ${activeTab === "ai" ? "active" : ""}`} 
                onClick={() => setActiveTab("ai")}
              >
                Análise de Impacto (IA)
              </button>
              <button 
                className={`tab-btn ${activeTab === "diff" ? "active" : ""}`} 
                onClick={() => setActiveTab("diff")}
              >
                Diferenças lado a lado (HTML Diff)
              </button>
            </div>

            <div style={{ marginTop: "16px" }}>
              {activeTab === "ai" ? (
                <div className="markdown-body">
                  {/* Simplistic markdown parsing to look clean */}
                  {result.ai_commentary.split("\n").map((line, idx) => {
                    if (line.startsWith("###")) {
                      return <h3 key={idx} style={{ color: "white", marginTop: "20px", marginBottom: "8px", borderBottom: "1px solid hsl(var(--border-light))", paddingBottom: "6px" }}>{line.replace("###", "")}</h3>;
                    }
                    if (line.startsWith("####")) {
                      return <h4 key={idx} style={{ color: "hsl(var(--accent-cyan))", marginTop: "16px", marginBottom: "6px" }}>{line.replace("####", "")}</h4>;
                    }
                    if (line.startsWith("*")) {
                      const boldMatch = line.match(/\*\*(.*?)\*\*/);
                      if (boldMatch) {
                        const label = boldMatch[1];
                        const desc = line.replace(/\* \*\*(.*?)\*\*:/, "");
                        return (
                          <div key={idx} style={{ display: "flex", alignItems: "start", gap: "8px", margin: "10px 0", fontSize: "14px" }}>
                            <span style={{ color: "hsl(var(--accent-purple))", fontWeight: 700 }}>•</span>
                            <p style={{ color: "hsl(var(--text-secondary))" }}>
                              <strong style={{ color: "white" }}>{label}</strong>: {desc}
                            </p>
                          </div>
                        );
                      }
                      return <li key={idx} style={{ margin: "6px 0 6px 12px" }}>{line.replace("*", "")}</li>;
                    }
                    if (line.trim() === "---") {
                      return <hr key={idx} style={{ border: "none", borderTop: "1px solid hsl(var(--border-light))", margin: "20px 0" }} />;
                    }
                    return <p key={idx} style={{ margin: "8px 0", fontSize: "14px", lineHeight: "1.6" }}>{line}</p>;
                  })}
                </div>
              ) : (
                <div 
                  className="diff-container" 
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(result.diff_html) }} 
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
