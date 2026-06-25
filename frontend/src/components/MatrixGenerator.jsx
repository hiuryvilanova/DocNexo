import React, { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Table, Copy, Download, FileText, CheckCircle, AlertTriangle, XCircle, Eye, X, Check } from "lucide-react";
import { fetchMatrix, exportMatrixDocx } from "../utils/api";
import EmptyState from "./EmptyState";
import PageGuide from "./PageGuide";
import OperationProgress from "./OperationProgress";
import { useTimedOperation } from "../hooks/useTimedOperation";
import { OPERATION_ESTIMATES } from "../utils/operationEstimates";
import { useToast } from "./Toast";
import { MODULE_GUIDES } from "../utils/moduleGuides";
import { isTextDocument } from "../utils/docHelpers";
import { inferDocumentProfile, getProfileLabel, findExigenciaDocument, isExigenciaProfile } from "../utils/documentProfiles";

export default function MatrixGenerator({ documents, onGoDocuments, onSeedDemo, seedingDemo }) {
  const location = useLocation();
  const { showToast } = useToast();
  const matrixOp = useTimedOperation(OPERATION_ESTIMATES.matrix, { taskName: "Matriz de atendimento" });
  const [fileEdital, setFileEdital] = useState("");
  const [fileProposta, setFileProposta] = useState("");
  const [matrixItems, setMatrixItems] = useState(null);
  
  // Interactive Drawer and Export states
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [selectedEvidence, setSelectedEvidence] = useState(null); // { requirement: "", local: "", text: "" }

  const textDocs = documents.filter(isTextDocument);

  useEffect(() => {
    const st = location.state;
    if (st?.edital && textDocs.some((d) => d.filename === st.edital)) setFileEdital(st.edital);
    if (st?.proposta && textDocs.some((d) => d.filename === st.proposta)) setFileProposta(st.proposta);
    if (!st?.edital && !st?.proposta && textDocs.length >= 2) {
      const exigencia = findExigenciaDocument(textDocs);
      const proposta = textDocs.find((d) => inferDocumentProfile(d.filename, d.mime_type) === "proposta");
      if (exigencia && !fileEdital) setFileEdital(exigencia.filename);
      if (proposta && !fileProposta) setFileProposta(proposta.filename);
    }
  }, [location.state, textDocs]);

  if (textDocs.length < 2) {
    return (
      <div>
        <div className="page-header">
          <h1 className="page-title">Matriz de Atendimento</h1>
          <p className="page-subtitle">Cruze exigências do termo de referência ou edital com evidências na proposta técnica.</p>
        </div>
        <EmptyState
          title={textDocs.length === 0 ? "Nenhum documento de texto" : "Precisa de TR/edital e proposta"}
          description="Carregue pelo menos dois documentos (termo de referência ou edital + proposta) para gerar a matriz."
          onGoDocuments={onGoDocuments}
          onSeedDemo={onSeedDemo}
          seeding={seedingDemo}
        />
      </div>
    );
  }

  const handleGenerate = async () => {
    if (!fileEdital || !fileProposta) {
      showToast("Selecione o termo de referência ou edital e a proposta técnica.", "warning");
      return;
    }

    matrixOp.start();
    setMatrixItems(null);
    setCopied(false);
    setSelectedEvidence(null);
    try {
      const items = await fetchMatrix(fileEdital, fileProposta);
      setMatrixItems(items);
    } catch (err) {
      showToast("Erro ao gerar matriz de atendimento: " + err.message, "error");
    } finally {
      matrixOp.finish();
    }
  };

  const handleCellChange = (index, field, value) => {
    const updated = [...matrixItems];
    updated[index] = { ...updated[index], [field]: value };
    setMatrixItems(updated);
  };

  const copyToClipboard = () => {
    if (!matrixItems) return;
    
    let md = "| Exigência do Edital | Local na Proposta | Atendido? | Evidência | Risco | Sugestão |\n";
    md += "| --- | --- | --- | --- | --- | --- |\n";
    matrixItems.forEach(item => {
      md += `| ${item.exigencia} | ${item.local} | ${item.atendido} | ${item.evidencia} | ${item.risco} | ${item.sugestao} |\n`;
    });

    navigator.clipboard.writeText(md);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExportDocx = async () => {
    if (!matrixItems || !fileProposta) return;
    setExporting(true);
    try {
      await exportMatrixDocx(fileProposta, matrixItems);
    } catch (e) {
      showToast("Erro ao exportar Word: " + e.message, "error");
    } finally {
      setExporting(false);
    }
  };

  const getStatusBadge = (status) => {
    switch (status?.toLowerCase()) {
      case "sim":
        return <span className="badge badge-success" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}><CheckCircle size={10} /> Sim</span>;
      case "não":
      case "nao":
        return <span className="badge badge-error" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}><XCircle size={10} /> Não</span>;
      default:
        return <span className="badge badge-warning" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}><AlertTriangle size={10} /> Parcial</span>;
    }
  };

  const guide = MODULE_GUIDES.matrix;
  const activeStep = !fileEdital ? 0 : !fileProposta ? 1 : matrixItems ? 3 : 2;

  return (
    <div style={{ display: "flex", width: "100%", position: "relative", minHeight: "80vh" }}>
      
      {/* Main Matriz Content Panel */}
      <div style={{ flexGrow: 1, marginRight: selectedEvidence ? "360px" : "0", transition: "margin-right 0.3s ease" }}>
        <div className="page-header">
          <h1 className="page-title">Matriz de Atendimento</h1>
          <p className="page-subtitle">Verifique se cada exigência do termo de referência ou edital foi atendida na proposta.</p>
        </div>

        <PageGuide {...guide} activeStep={activeStep} />

        <div className="doc-select-bar">
          <div style={{ flexGrow: 1 }}>
            <label style={{ display: "block", fontSize: "12px", color: "hsl(var(--text-secondary))", marginBottom: "6px", fontWeight: 600 }}>
              Edital / Termo de Referência
            </label>
            <select className="form-select" value={fileEdital} onChange={(e) => setFileEdital(e.target.value)}>
              <option value="">Selecione edital ou termo de referência...</option>
              {textDocs.map((doc, idx) => {
                const profile = inferDocumentProfile(doc.filename, doc.mime_type);
                const tag = isExigenciaProfile(profile) ? getProfileLabel(profile) : getProfileLabel(profile);
                return (
                  <option key={idx} value={doc.filename}>
                    {doc.filename} ({tag})
                  </option>
                );
              })}
            </select>
          </div>

          <div style={{ flexGrow: 1 }}>
            <label style={{ display: "block", fontSize: "12px", color: "hsl(var(--text-secondary))", marginBottom: "6px", fontWeight: 600 }}>
              Proposta Técnica / Resposta
            </label>
            <select className="form-select" value={fileProposta} onChange={(e) => setFileProposta(e.target.value)}>
              <option value="">Selecione a proposta...</option>
              {textDocs.map((doc, idx) => (
                <option key={idx} value={doc.filename}>{doc.filename}</option>
              ))}
            </select>
          </div>

          <div style={{ paddingTop: "20px" }}>
            <button className="btn btn-primary" onClick={handleGenerate} disabled={matrixOp.loading}>
              {matrixOp.loading ? "Mapeando e Gerando..." : "Gerar Matriz"}
            </button>
          </div>
        </div>

        {(matrixOp.loading || matrixOp.elapsedMs != null) && (
          <OperationProgress
            loading={matrixOp.loading}
            elapsedMs={matrixOp.elapsedMs}
            remainingMs={matrixOp.remainingMs}
            elapsedSoFar={matrixOp.elapsedSoFar}
            progress={matrixOp.progress}
            message="Varrendo documentos e identificando correspondências semânticas..."
            onDismiss={matrixOp.clearElapsed}
          />
        )}

        {matrixItems && (
          <div className="card" style={{ padding: "20px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", flexWrap: "wrap", gap: "10px" }}>
              <h3 className="card-title" style={{ margin: 0 }}><Table size={18} /> Matriz de Conformidade</h3>
              <div style={{ display: "flex", gap: "10px" }}>
                <button className="btn btn-secondary" onClick={copyToClipboard}>
                  <Copy size={14} /> {copied ? "Copiado!" : "Copiar Tabela"}
                </button>
                <button className="btn btn-primary" onClick={handleExportDocx} disabled={exporting}>
                  <Download size={14} /> {exporting ? "Gerando Word..." : "Exportar Word (.docx)"}
                </button>
              </div>
            </div>

            <div className="data-table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: "23%" }}>Exigência do Edital</th>
                    <th style={{ width: "13%" }}>Localização</th>
                    <th style={{ width: "12%" }}>Status</th>
                    <th style={{ width: "22%" }}>Evidência Encontrada</th>
                    <th style={{ width: "12%" }}>Risco</th>
                    <th style={{ width: "13%" }}>Sugestão</th>
                    <th style={{ width: "5%", textAlign: "center" }}>Ver</th>
                  </tr>
                </thead>
                <tbody>
                  {matrixItems.map((item, idx) => (
                    <tr key={idx}>
                      <td style={{ fontWeight: 500 }}>
                        <textarea
                          className="form-textarea"
                          style={{ background: "transparent", border: "none", resize: "vertical", padding: 0, minHeight: "50px", fontSize: "13px" }}
                          value={item.exigencia}
                          onChange={(e) => handleCellChange(idx, "exigencia", e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          className="form-input"
                          style={{ background: "transparent", border: "none", padding: 0, fontSize: "13px" }}
                          value={item.local}
                          onChange={(e) => handleCellChange(idx, "local", e.target.value)}
                        />
                      </td>
                      <td>
                        <select
                          className="form-select"
                          style={{ background: "transparent", border: "none", padding: 0, fontWeight: 600, fontSize: "13px" }}
                          value={item.atendido}
                          onChange={(e) => handleCellChange(idx, "atendido", e.target.value)}
                        >
                          <option value="Sim">Sim</option>
                          <option value="Parcialmente">Parcialmente</option>
                          <option value="Não">Não</option>
                        </select>
                        <div style={{ marginTop: "6px" }}>{getStatusBadge(item.atendido)}</div>
                      </td>
                      <td>
                        <textarea
                          className="form-textarea"
                          style={{ background: "transparent", border: "none", resize: "vertical", padding: 0, minHeight: "50px", fontSize: "13px" }}
                          value={item.evidencia}
                          onChange={(e) => handleCellChange(idx, "evidencia", e.target.value)}
                        />
                      </td>
                      <td>
                        <textarea
                          className="form-textarea"
                          style={{ background: "transparent", border: "none", resize: "vertical", padding: 0, minHeight: "50px", fontSize: "13px", color: item.risco?.includes("Alto") ? "hsl(var(--status-error))" : "hsl(var(--text-secondary))" }}
                          value={item.risco}
                          onChange={(e) => handleCellChange(idx, "risco", e.target.value)}
                        />
                      </td>
                      <td>
                        <textarea
                          className="form-textarea"
                          style={{ background: "transparent", border: "none", resize: "vertical", padding: 0, minHeight: "50px", fontSize: "13px" }}
                          value={item.sugestao}
                          onChange={(e) => handleCellChange(idx, "sugestao", e.target.value)}
                        />
                      </td>
                      <td style={{ textAlign: "center", verticalAlign: "middle" }}>
                        {item.atendido !== "Não" && (
                          <button
                            className="btn btn-secondary"
                            style={{ padding: "5px" }}
                            title="Visualizar Citação e Evidência no Contexto"
                            onClick={() => setSelectedEvidence({
                              requirement: item.exigencia,
                              local: item.local,
                              text: item.evidencia
                            })}
                          >
                            <Eye size={12} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Slide-in Glowing Evidence Drawer */}
      {selectedEvidence && (
        <div style={{
          position: "fixed",
          top: 0,
          right: 0,
          width: "360px",
          height: "100vh",
          background: "hsl(var(--bg-card))",
          borderLeft: "1px solid hsl(var(--border-light))",
          boxShadow: "-8px 0 32px rgba(0, 0, 0, 0.4)",
          zIndex: 900,
          padding: "24px",
          display: "flex",
          flexDirection: "column",
          animation: "slideIn 0.3s ease"
        }}>
          <style>{`
            @keyframes slideIn {
              from { transform: translateX(100%); }
              to { transform: translateX(0); }
            }
          `}</style>
          
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid hsl(var(--border-light))", paddingBottom: "12px", marginBottom: "16px" }}>
            <h3 style={{ fontSize: "15px", fontWeight: 700, color: "white" }}>Gaveta de Evidências</h3>
            <button className="btn btn-secondary" style={{ padding: "6px" }} onClick={() => setSelectedEvidence(null)}>
              <X size={14} />
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "16px", overflowY: "auto", flexGrow: 1 }}>
            <div>
              <span style={{ fontSize: "10px", fontWeight: 700, color: "hsl(var(--text-muted))", textTransform: "uppercase" }}>Exigência do Edital</span>
              <p style={{ fontSize: "13px", color: "white", marginTop: "4px", lineHeight: "1.4" }}>{selectedEvidence.requirement}</p>
            </div>
            
            <div>
              <span style={{ fontSize: "10px", fontWeight: 700, color: "hsl(var(--text-muted))", textTransform: "uppercase" }}>Local na Proposta</span>
              <p style={{ fontSize: "13px", color: "hsl(var(--accent-cyan))", marginTop: "4px", fontWeight: 600 }}>{selectedEvidence.local}</p>
            </div>

            <div style={{ borderTop: "1px solid hsl(var(--border-light))", paddingTop: "16px" }}>
              <span style={{ fontSize: "10px", fontWeight: 700, color: "hsl(var(--text-muted))", textTransform: "uppercase" }}>Parágrafo de Origem (Evidência Mapeada)</span>
              
              {/* Glowing highlighted block representing Diferencial 2 */}
              <div style={{
                marginTop: "8px",
                background: "rgba(34, 211, 238, 0.04)",
                borderLeft: "3px solid hsl(var(--accent-cyan))",
                padding: "12px 14px",
                borderRadius: "4px",
                fontSize: "13px",
                lineHeight: "1.6",
                color: "white",
                boxShadow: "0 0 10px hsla(190, 90%, 50%, 0.15)",
                whiteSpace: "pre-wrap"
              }}>
                {selectedEvidence.text}
              </div>
            </div>

            <div style={{
              background: "rgba(255,255,255,0.01)",
              border: "1px solid hsl(var(--border-light))",
              borderRadius: "8px",
              padding: "12px",
              marginTop: "auto"
            }}>
              <span style={{ fontSize: "10px", fontWeight: 700, color: "hsl(var(--text-muted))", textTransform: "uppercase" }}>Evidência Auditada</span>
              <p style={{ fontSize: "11px", color: "hsl(var(--text-secondary))", marginTop: "4px", lineHeight: "1.4" }}>
                Esta evidência foi extraída de forma semântica. Se o texto da proposta for alterado no menu **Documentos**, esta citação será recalculada automaticamente na próxima execução.
              </p>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
