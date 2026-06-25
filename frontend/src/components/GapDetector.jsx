import React, { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { AlertCircle, ArrowRight, Layers, HelpCircle } from "lucide-react";
import { fetchGaps } from "../utils/api";
import { getDocumentAnalysis } from "../utils/analysisCache";
import { gapsToGraph, computeComplianceScore } from "../utils/auditParser";
import EmptyState from "./EmptyState";
import PageGuide from "./PageGuide";
import OperationProgress from "./OperationProgress";
import { useTimedOperation } from "../hooks/useTimedOperation";
import { OPERATION_ESTIMATES } from "../utils/operationEstimates";
import { useToast } from "./Toast";
import { MODULE_GUIDES } from "../utils/moduleGuides";
import { isTextDocument } from "../utils/docHelpers";

export default function GapDetector({ documents, setTab, setWritingContext, onGoDocuments, onSeedDemo, seedingDemo }) {
  const location = useLocation();
  const { showToast } = useToast();
  const gapsOp = useTimedOperation(OPERATION_ESTIMATES.gaps, { taskName: "Detecção de lacunas" });
  const [selectedFile, setSelectedFile] = useState("");
  const [gaps, setGaps] = useState(null);
  
  // Interactive graph state
  const [selectedNode, setSelectedNode] = useState(null);

  const textDocs = documents.filter(isTextDocument);

  useEffect(() => {
    const fromNav = location.state?.filename;
    if (fromNav && textDocs.some((d) => d.filename === fromNav)) {
      setSelectedFile(fromNav);
      return;
    }
    if (textDocs.length > 0 && !selectedFile) {
      setSelectedFile(textDocs[0].filename);
    }
  }, [textDocs, selectedFile, location.state]);

  useEffect(() => {
    if (!selectedFile) return;
    const cached = getDocumentAnalysis(selectedFile);
    if (cached?.gaps) setGaps(cached.gaps);
  }, [selectedFile]);

  if (textDocs.length === 0) {
    return (
      <div>
        <div className="page-header">
          <h1 className="page-title">Detector de Lacunas</h1>
          <p className="page-subtitle">Identifique módulos ausentes ou incompletos na proposta técnica.</p>
        </div>
        <EmptyState
          onGoDocuments={onGoDocuments}
          onSeedDemo={onSeedDemo}
          seeding={seedingDemo}
        />
      </div>
    );
  }

  const handleAnalyze = async () => {
    if (!selectedFile) {
      showToast("Selecione um arquivo para analisar.", "warning");
      return;
    }
    
    gapsOp.start();
    setGaps(null);
    setSelectedNode(null);
    try {
      const data = await fetchGaps(selectedFile);
      setGaps(data);
    } catch (err) {
      showToast("Erro ao detectar lacunas: " + err.message, "error");
    } finally {
      gapsOp.finish();
    }
  };

  const getSeverityBadge = (sev) => {
    switch (sev?.toLowerCase()) {
      case "alta":
        return <span className="badge badge-error">Severidade Alta</span>;
      case "média":
      case "media":
        return <span className="badge badge-warning">Severidade Média</span>;
      default:
        return <span className="badge badge-success" style={{ color: "hsl(var(--accent-cyan))", borderColor: "hsla(190, 90%, 50%, 0.3)", background: "hsla(190, 90%, 50%, 0.15)" }}>Severidade Baixa</span>;
    }
  };

  const handleFixGap = (gap) => {
    setWritingContext({
      filename: selectedFile,
      text: "",
      prompt: `Gere um capítulo completo e detalhado para o módulo "${gap.modulo}". Ele está classificado como "${gap.status}" no documento original. A solução proposta é: ${gap.solucao}. Escreva em formato técnico apropriado para propostas e relatórios ambientais.`,
      tone: "tecnico"
    });
    setTab("writer");
  };

  const complianceScore = gaps ? computeComplianceScore(gaps) : null;
  const { reqNodes, propNodes, links } = gaps ? gapsToGraph(gaps) : { reqNodes: [], propNodes: [], links: [] };

  const guide = MODULE_GUIDES.gaps;
  const activeStep = !selectedFile ? 0 : gaps ? 3 : gapsOp.loading ? 2 : 1;

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Detector de Lacunas</h1>
        <p className="page-subtitle">Descubra capítulos ou requisitos que faltam na proposta antes do envio.</p>
      </div>

      <PageGuide {...guide} activeStep={activeStep} />

      <div className="doc-select-bar">
        <div style={{ flexGrow: 1 }}>
          <label style={{ display: "block", fontSize: "12px", color: "hsl(var(--text-secondary))", marginBottom: "6px", fontWeight: 600 }}>
            Proposta ou documento a verificar
          </label>
          <select className="form-select" value={selectedFile} onChange={(e) => setSelectedFile(e.target.value)}>
            <option value="">Selecione o arquivo...</option>
            {textDocs.map((doc, idx) => (
              <option key={idx} value={doc.filename}>{doc.filename}</option>
            ))}
          </select>
        </div>

        <div style={{ paddingTop: "20px" }}>
          <button className="btn btn-primary" onClick={handleAnalyze} disabled={gapsOp.loading}>
            {gapsOp.loading ? "Varrendo Documento..." : "Analisar Lacunas"}
          </button>
        </div>
      </div>

      {(gapsOp.loading || gapsOp.elapsedMs != null) && (
        <OperationProgress
          loading={gapsOp.loading}
          elapsedMs={gapsOp.elapsedMs}
          remainingMs={gapsOp.remainingMs}
          elapsedSoFar={gapsOp.elapsedSoFar}
          progress={gapsOp.progress}
          message="Analisando estrutura de capítulos e comparando com requisitos técnicos..."
          onDismiss={gapsOp.clearElapsed}
        />
      )}

      {gaps && (
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          
          {/* Main Layout containing Graph on Left, Gaps list on Right */}
          <div className="layout-two-col">
            
            {/* Semantic SVG Link Graph Card */}
            <div className="card" style={{ display: "flex", flexDirection: "column" }}>
              <h3 className="card-title"><Layers size={16} /> Mapa de Conexões Semânticas</h3>
              <p style={{ fontSize: "12px", color: "hsl(var(--text-secondary))", marginBottom: "16px" }}>
                Clique nos círculos de exigência (coluna esquerda) para inspecionar o detalhamento do cruzamento.
              </p>

              <div className="gaps-graph-wrap">
                <svg width="500" height={Math.max(200, reqNodes.length * 55 + 40)} viewBox={`0 0 500 ${Math.max(200, reqNodes.length * 55 + 40)}`} style={{ overflow: "visible" }}>
                  <defs>
                    <linearGradient id="link-matched" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="hsl(var(--status-success))" stopOpacity="0.8" />
                      <stop offset="100%" stopColor="hsl(var(--accent-purple))" stopOpacity="0.4" />
                    </linearGradient>
                    <linearGradient id="link-partial" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="hsl(var(--status-warning))" stopOpacity="0.8" />
                      <stop offset="100%" stopColor="hsl(var(--accent-purple))" stopOpacity="0.4" />
                    </linearGradient>
                  </defs>

                  {/* Draw link lines */}
                  {links.map((link, idx) => {
                    const fromNode = reqNodes.find(n => n.id === link.from);
                    const toNode = propNodes.find(n => n.id === link.to);
                    if (!fromNode || !toNode) return null;
                    
                    const isSelected = selectedNode?.id === fromNode.id;
                    
                    let strokeColor = "rgba(255,255,255,0.06)";
                    let strokeDash = "0";
                    
                    if (link.status === "matched") strokeColor = "url(#link-matched)";
                    else if (link.status === "partial") strokeColor = "url(#link-partial)";
                    else {
                      strokeColor = "hsla(0, 84%, 60%, 0.3)";
                      strokeDash = "4, 4";
                    }

                    return (
                      <path
                        key={idx}
                        d={`M ${fromNode.x} ${fromNode.y} C ${(fromNode.x + toNode.x)/2} ${fromNode.y}, ${(fromNode.x + toNode.x)/2} ${toNode.y}, ${toNode.x} ${toNode.y}`}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={isSelected ? 4 : 2}
                        strokeDasharray={strokeDash}
                        style={{ transition: "stroke-width 0.2s" }}
                      />
                    );
                  })}

                  {/* Render Requirement Nodes (Left) */}
                  {reqNodes.map((node) => {
                    let nodeColor = "hsl(var(--border-light))";
                    let glowColor = "transparent";
                    if (node.status === "matched") {
                      nodeColor = "hsl(var(--status-success))";
                      glowColor = "hsla(142, 70%, 45%, 0.3)";
                    } else if (node.status === "partial") {
                      nodeColor = "hsl(var(--status-warning))";
                      glowColor = "hsla(38, 92%, 50%, 0.3)";
                    } else {
                      nodeColor = "hsl(var(--status-error))";
                      glowColor = "hsla(0, 84%, 60%, 0.3)";
                    }

                    const isSelected = selectedNode?.id === node.id;

                    return (
                      <g 
                        key={node.id} 
                        style={{ cursor: "pointer" }}
                        onClick={() => setSelectedNode(node)}
                      >
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={isSelected ? 10 : 8}
                          fill="hsl(var(--bg-dark))"
                          stroke={nodeColor}
                          strokeWidth="3"
                          style={{ filter: `drop-shadow(0 0 4px ${glowColor})`, transition: "r 0.2s" }}
                        />
                        <text
                          x={node.x - 12}
                          y={node.y + 4}
                          textAnchor="end"
                          fill="white"
                          fontSize="10"
                          fontWeight={isSelected ? 700 : 500}
                        >
                          {node.label}
                        </text>
                      </g>
                    );
                  })}

                  {/* Render Proposal Nodes (Right) */}
                  {propNodes.map((node) => (
                    <g key={node.id}>
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r="6"
                        fill="hsl(var(--accent-purple))"
                        stroke="hsl(var(--border-light))"
                        strokeWidth="2"
                      />
                      <text
                        x={node.x + 12}
                        y={node.y + 4}
                        textAnchor="start"
                        fill="hsl(var(--text-secondary))"
                        fontSize="10"
                        fontWeight="500"
                      >
                        {node.label}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>

              {/* Node selection info panel */}
              <div style={{
                marginTop: "16px",
                padding: "12px 16px",
                background: "rgba(255,255,255,0.02)",
                border: "1px solid hsl(var(--border-light))",
                borderRadius: "8px",
                minHeight: "90px"
              }}>
                {selectedNode ? (
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                      <span style={{ fontSize: "13px", fontWeight: 700, color: "white" }}>{selectedNode.label}</span>
                      <span className={`badge ${selectedNode.score === 100 ? "badge-success" : selectedNode.score > 0 ? "badge-warning" : "badge-error"}`}>
                        Compatibilidade: {selectedNode.score}%
                      </span>
                    </div>
                    <p style={{ fontSize: "12px", color: "hsl(var(--text-secondary))", lineHeight: "1.4" }}>
                      <strong>Exigência:</strong> {selectedNode.desc}<br />
                      <strong>Status Proposta:</strong> {selectedNode.match}
                    </p>
                  </div>
                ) : (
                  <div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center", color: "hsl(var(--text-muted))", fontSize: "12px", textAlign: "center" }}>
                    <HelpCircle size={16} style={{ marginRight: "6px" }} /> Selecione uma exigência no grafo acima para inspecionar os detalhes da conexão semântica.
                  </div>
                )}
              </div>
            </div>

            {/* Gaps List & Compliance bar */}
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div className="card" style={{ padding: "16px 20px" }}>
                <h3 className="card-title" style={{ justifyContent: "space-between", margin: 0 }}>
                  <span>Aderência Estimada</span>
                  <span style={{ color: complianceScore > 75 ? "hsl(var(--status-success))" : "hsl(var(--status-warning))" }}>{complianceScore}%</span>
                </h3>
                <div className="compliance-bar">
                  <div
                    className={`compliance-bar-fill ${complianceScore <= 75 ? "compliance-bar-fill--warn" : ""}`}
                    style={{ width: `${complianceScore}%` }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "14px", overflowY: "auto", maxHeight: "40vh" }}>
                {gaps.map((gap, idx) => (
                  <div className="card" key={idx} style={{ borderLeft: `4px solid ${gap.severidade === "Alta" ? "hsl(var(--status-error))" : "hsl(var(--status-warning))"}`, padding: "16px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
                      <div>
                        <h4 style={{ fontSize: "15px", fontWeight: 700, color: "white" }}>{gap.modulo}</h4>
                        <div style={{ display: "flex", gap: "6px", marginTop: "6px" }}>
                          <span className={`badge ${gap.status === "Ausente" ? "badge-error" : "badge-warning"}`}>{gap.status}</span>
                          {getSeverityBadge(gap.severidade)}
                        </div>
                      </div>
                      <button className="btn btn-secondary" style={{ padding: "6px 10px", fontSize: "12px" }} onClick={() => handleFixGap(gap)}>
                        Corrigir com IA <ArrowRight size={12} />
                      </button>
                    </div>
                    <p style={{ fontSize: "12px", color: "hsl(var(--text-secondary))", marginTop: "10px", lineHeight: "1.4" }}>
                      <strong>Problema:</strong> {gap.descricao}
                    </p>
                  </div>
                ))}
              </div>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}
