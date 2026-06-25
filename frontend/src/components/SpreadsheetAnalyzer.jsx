import React, { useState, useEffect, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { FileSpreadsheet, BarChart2, AlertCircle, Copy, Check, ChevronLeft, ChevronRight, Search, RefreshCw } from "lucide-react";
import { fetchSpreadsheetAnalysis } from "../utils/api";
import { getDocumentAnalysis } from "../utils/analysisCache";
import { normalizeSpreadsheetRows, getSpreadsheetMetrics, rowMatchesSearch } from "../utils/spreadsheetHelpers";
import EmptyState from "./EmptyState";
import PageGuide from "./PageGuide";
import OperationProgress from "./OperationProgress";
import { useTimedOperation } from "../hooks/useTimedOperation";
import { OPERATION_ESTIMATES } from "../utils/operationEstimates";
import { useToast } from "./Toast";
import { MODULE_GUIDES } from "../utils/moduleGuides";
import { isSpreadsheet } from "../utils/docHelpers";

export default function SpreadsheetAnalyzer({ documents, onGoDocuments, onSeedDemo, seedingDemo }) {
  const location = useLocation();
  const { showToast } = useToast();
  const sheetOp = useTimedOperation(OPERATION_ESTIMATES.spreadsheet, { taskName: "Análise de planilha" });
  const [selectedFile, setSelectedFile] = useState("");
  const [stats, setStats] = useState(null);
  
  // Interactive Heatmap and Search state
  const [selectedCell, setSelectedCell] = useState(null); // e.g., { prob: "Provável", sev: "Moderada" }
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [copiedScenario, setCopiedScenario] = useState(null);

  const sheetDocs = documents.filter(isSpreadsheet);

  useEffect(() => {
    const fromNav = location.state?.filename;
    if (fromNav && sheetDocs.some((d) => d.filename === fromNav)) {
      setSelectedFile(fromNav);
      return;
    }
    if (sheetDocs.length > 0 && !selectedFile) {
      setSelectedFile(sheetDocs[0].filename);
    }
  }, [sheetDocs, selectedFile, location.state]);

  useEffect(() => {
    if (!selectedFile) return;
    const cached = getDocumentAnalysis(selectedFile);
    if (cached?.spreadsheet) setStats(cached.spreadsheet);
  }, [selectedFile]);

  const { rows: incidentRows, columns: tableColumns } = useMemo(
    () => normalizeSpreadsheetRows(stats),
    [stats]
  );
  const metrics = useMemo(
    () => getSpreadsheetMetrics(stats, incidentRows),
    [stats, incidentRows]
  );

  if (sheetDocs.length === 0) {
    return (
      <div>
        <div className="page-header">
          <h1 className="page-title">Análise de Planilhas</h1>
          <p className="page-subtitle">Cruze dados operacionais e gere cenários de emergência para o PAE.</p>
        </div>
        <EmptyState
          icon={FileSpreadsheet}
          title="Nenhuma planilha no projeto"
          description="Envie arquivos CSV ou XLSX, ou carregue a demonstração que inclui planilha de incidentes."
          onGoDocuments={onGoDocuments}
          onSeedDemo={onSeedDemo}
          seeding={seedingDemo}
        />
      </div>
    );
  }

  const handleAnalyze = async () => {
    if (!selectedFile) {
      showToast("Selecione uma planilha para analisar.", "warning");
      return;
    }

    sheetOp.start();
    setStats(null);
    setSelectedCell(null);
    setSearchTerm("");
    setCurrentPage(1);
    try {
      const data = await fetchSpreadsheetAnalysis(selectedFile);
      if (data.error) {
        showToast("Erro na planilha: " + data.error, "error");
        return;
      }
      setStats(data);
    } catch (err) {
      showToast("Erro ao analisar planilha: " + err.message, "error");
    } finally {
      sheetOp.finish();
    }
  };

  const handleCopyScenario = (scenarioId, text) => {
    navigator.clipboard.writeText(text);
    setCopiedScenario(scenarioId);
    setTimeout(() => setCopiedScenario(null), 2000);
  };

  const probabilities = ["Frequente", "Provável", "Possível", "Remota", "Rara"];
  const severities = ["Catastrófica", "Crítica", "Moderada", "Marginal", "Insignificante"];

  const getCellColor = (probIdx, sevIdx) => {
    const sum = probIdx + sevIdx;
    if (sum <= 2) return "hsla(0, 84%, 60%, 0.4)";
    if (sum <= 4) return "hsla(38, 92%, 50%, 0.4)";
    if (sum <= 6) return "hsla(45, 90%, 50%, 0.25)";
    return "hsla(142, 70%, 45%, 0.2)";
  };

  const getCellCount = () => 0;

  const filteredIncidents = incidentRows.filter((row) => rowMatchesSearch(row, searchTerm, tableColumns));

  const rowsPerPage = 8;
  const totalPages = Math.max(1, Math.ceil(filteredIncidents.length / rowsPerPage));
  const paginatedIncidents = filteredIncidents.slice(
    (currentPage - 1) * rowsPerPage,
    currentPage * rowsPerPage
  );

  const guide = MODULE_GUIDES.spreadsheets;
  const activeStep = !selectedFile ? 0 : stats ? 3 : sheetOp.loading ? 2 : 1;

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Análise de Planilhas</h1>
        <p className="page-subtitle">Transforme dados de incidentes em estatísticas, mapa de risco e cenários de emergência para o PAE.</p>
      </div>

      <PageGuide {...guide} activeStep={activeStep} />

      <div className="doc-select-bar">
        <div style={{ flexGrow: 1 }}>
          <label style={{ display: "block", fontSize: "12px", color: "hsl(var(--text-secondary))", marginBottom: "6px", fontWeight: 600 }}>
            Planilha de incidentes ou ocorrências
          </label>
          <select className="form-select" value={selectedFile} onChange={(e) => setSelectedFile(e.target.value)}>
            <option value="">Selecione o arquivo...</option>
            {sheetDocs.map((doc, idx) => (
              <option key={idx} value={doc.filename}>{doc.filename}</option>
            ))}
          </select>
        </div>

        <div style={{ paddingTop: "20px" }}>
          <button className="btn btn-primary" onClick={handleAnalyze} disabled={sheetOp.loading}>
            {sheetOp.loading ? "Calculando Estatísticas..." : "Analisar Planilha"}
          </button>
        </div>
      </div>

      {(sheetOp.loading || sheetOp.elapsedMs != null) && (
        <OperationProgress
          loading={sheetOp.loading}
          elapsedMs={sheetOp.elapsedMs}
          remainingMs={sheetOp.remainingMs}
          elapsedSoFar={sheetOp.elapsedSoFar}
          progress={sheetOp.progress}
          message="Agrupando dados operacionais, calculando frequências e modelando cenários..."
          onDismiss={sheetOp.clearElapsed}
        />
      )}

      {stats && !stats.error && (
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          
          {/* Main metrics row */}
          <div className="dashboard-grid">
            <div className="card">
              <span style={{ fontSize: "13px", color: "hsl(var(--text-secondary))" }}>Total de Registros</span>
              <div className="stat-val">{metrics.total}</div>
              <p style={{ fontSize: "12px", color: "hsl(var(--text-muted))", marginTop: "4px" }}>Ocorrências mapeadas na planilha</p>
            </div>
            
            <div className="card">
              <span style={{ fontSize: "13px", color: "hsl(var(--text-secondary))" }}>Ocorrências Severas</span>
              <div className="stat-val" style={{ color: "hsl(var(--status-error))" }}>
                {metrics.severeCount}
              </div>
              <p style={{ fontSize: "12px", color: "hsl(var(--text-muted))", marginTop: "4px" }}>
                Classificadas como Alta Severidade
              </p>
            </div>

            <div className="card">
              <span style={{ fontSize: "13px", color: "hsl(var(--text-secondary))" }}>Zona Crítica Principal</span>
              <div className="stat-val stat-val--md">{metrics.topLocation}</div>
              <p className="stat-hint">
                {metrics.topLocationCount > 0 ? `${metrics.topLocationCount} ocorrência(s) neste local` : "Sem localização identificada"}
              </p>
            </div>
          </div>

          {/* Interactive Heatmap and Charts Grid */}
          <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: "24px" }}>
            
            {/* Interactive 5x5 Heatmap Matrix */}
            <div className="card" style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
                <h3 className="card-title">Matriz de Riscos 5x5 (PGR)</h3>
                {selectedCell && (
                  <button 
                    className="btn btn-secondary" 
                    style={{ padding: "4px 8px", fontSize: "11px" }}
                    onClick={() => setSelectedCell(null)}
                  >
                    Ver Todos
                  </button>
                )}
              </div>
              <p style={{ fontSize: "12px", color: "hsl(var(--text-secondary))", marginBottom: "16px" }}>
                Filtre os incidentes clicando nos números correspondentes.
              </p>

              {/* Heatmap Grid */}
              <div style={{ overflowX: "auto" }}>
                <table style={{ borderCollapse: "separate", borderSpacing: "3px", width: "100%", fontSize: "11px" }}>
                  <thead>
                    <tr>
                      <th style={{ background: "transparent", color: "hsl(var(--text-muted))", padding: "4px" }}>Prob \ Sev</th>
                      {severities.map((sev, idx) => (
                        <th key={idx} style={{ padding: "6px", color: "hsl(var(--text-secondary))", textTransform: "capitalize", fontWeight: 600 }}>
                          {sev.substring(0, 5)}.
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {probabilities.map((prob, pIdx) => (
                      <tr key={pIdx}>
                        <td style={{ fontWeight: 600, padding: "6px", color: "hsl(var(--text-secondary))" }}>
                          {prob}
                        </td>
                        {severities.map((sev, sIdx) => {
                          const count = getCellCount(prob, sev);
                          const isCurrentFilter = selectedCell && selectedCell.prob === prob && selectedCell.sev === sev;
                          const cellBg = getCellColor(pIdx, sIdx);
                          
                          return (
                            <td 
                              key={sIdx}
                              onClick={() => count > 0 && setSelectedCell({ prob, sev })}
                              style={{
                                background: cellBg,
                                border: isCurrentFilter ? "2px solid white" : "1px solid hsl(var(--border-light))",
                                borderRadius: "4px",
                                padding: "10px",
                                textAlign: "center",
                                cursor: count > 0 ? "pointer" : "default",
                                transition: "all 0.2s",
                                transform: isCurrentFilter ? "scale(1.08)" : "none"
                              }}
                            >
                              {count > 0 ? (
                                <span style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  background: "white",
                                  color: "black",
                                  width: "20px",
                                  height: "20px",
                                  borderRadius: "50%",
                                  fontWeight: 800,
                                  fontSize: "12px",
                                  boxShadow: "0 0 10px rgba(255,255,255,0.4)"
                                }}>
                                  {count}
                                </span>
                              ) : (
                                <span style={{ color: "rgba(255,255,255,0.06)" }}>-</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* SVG Charts */}
            <div className="card">
              <h3 className="card-title">Distribuição por Ocorrência</h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "20px", marginTop: "16px" }}>
                {stats.by_type.map((item, idx) => {
                  const maxCount = Math.max(...stats.by_type.map(t => t.count));
                  const percentage = (item.count / maxCount) * 100;
                  return (
                    <div key={idx}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", marginBottom: "4px" }}>
                        <span style={{ color: "white", fontWeight: 500 }}>{item.type}</span>
                        <span style={{ color: "hsl(var(--accent-cyan))", fontWeight: 700 }}>{item.count}</span>
                      </div>
                      <div style={{ background: "rgba(255,255,255,0.02)", height: "8px", borderRadius: "4px", overflow: "hidden", border: "1px solid hsl(var(--border-light))" }}>
                        <div style={{
                          width: `${percentage}%`,
                          height: "100%",
                          background: "linear-gradient(to right, hsl(var(--accent-purple)), hsl(var(--accent-cyan)))",
                          borderRadius: "4px"
                        }}></div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Searchable Paginated Incident Grid */}
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
              <h3 className="card-title" style={{ margin: 0 }}>Grelha de Ocorrências e Métricas</h3>
              
              {/* Search Bar */}
              <div style={{ display: "flex", alignItems: "center", gap: "8px", background: "rgba(15,23,42,0.5)", border: "1px solid hsl(var(--border-light))", borderRadius: "8px", padding: "4px 10px", width: "260px" }}>
                <Search size={14} style={{ color: "hsl(var(--text-muted))" }} />
                <input
                  type="text"
                  className="form-input"
                  style={{ background: "transparent", border: "none", padding: 0, fontSize: "13px" }}
                  placeholder="Pesquisar pátio, tipo, severidade..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                />
              </div>
            </div>

            {selectedCell && (
              <div style={{ display: "flex", alignItems: "center", gap: "8px", background: "hsla(190, 90%, 50%, 0.08)", border: "1px solid hsla(190, 90%, 50%, 0.2)", borderRadius: "6px", padding: "8px 12px", marginBottom: "16px" }}>
                <span style={{ fontSize: "12px", color: "white" }}>
                  Filtro de Matriz Ativo: <strong>{selectedCell.sev} + {selectedCell.prob}</strong> ({filteredIncidents.length} itens)
                </span>
                <button 
                  className="btn btn-secondary" 
                  style={{ padding: "2px 6px", fontSize: "10px" }}
                  onClick={() => setSelectedCell(null)}
                >
                  Limpar
                </button>
              </div>
            )}

            <div className="data-table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    {(tableColumns.length ? tableColumns : ["Dados"]).map((col) => (
                      <th key={col}>{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paginatedIncidents.map((row, idx) => (
                    <tr key={idx}>
                      {(tableColumns.length ? tableColumns : Object.keys(row)).map((col) => (
                        <td key={col}>{row[col] ?? "—"}</td>
                      ))}
                    </tr>
                  ))}
                  {filteredIncidents.length === 0 && (
                    <tr>
                      <td colSpan={Math.max(tableColumns.length, 1)} style={{ textAlign: "center", padding: "30px 0", color: "hsl(var(--text-muted))" }}>
                        {incidentRows.length === 0
                          ? "Nenhuma linha tabular retornada — reanalise a planilha."
                          : "Nenhum registro corresponde à busca."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "16px" }}>
                <span style={{ fontSize: "12px", color: "hsl(var(--text-secondary))" }}>
                  Mostrando {paginatedIncidents.length} de {filteredIncidents.length} registros
                </span>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button 
                    className="btn btn-secondary" 
                    style={{ padding: "6px" }}
                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                    disabled={currentPage === 1}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span style={{ display: "inline-flex", alignItems: "center", fontSize: "13px", padding: "0 10px", color: "white", fontWeight: 600 }}>
                    Página {currentPage} de {totalPages}
                  </span>
                  <button 
                    className="btn btn-secondary" 
                    style={{ padding: "6px" }}
                    onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                    disabled={currentPage === totalPages}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Emergency Scenarios */}
          <div className="card">
            <h3 className="card-title">Cenários Acidentais Gerados para o PAE/PGR</h3>
            <p style={{ fontSize: "13px", color: "hsl(var(--text-secondary))", marginBottom: "20px" }}>
              O DocNexo cruzou os dados estatísticos da planilha e gerou automaticamente as diretrizes técnicas de atendimento emergencial a serem inseridas no documento final do PAE.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {stats.scenarios.map((sc, sidx) => {
                const markdownText = `### Cenário: ${sc.cenario}\n\nSeveridade: ${sc.severidade}\n\nAções Emergenciais:\n${sc.acoes_emergenciais.map((a, i) => `${i+1}. ${a}`).join("\n")}`;
                return (
                  <div key={sidx} style={{
                    background: "rgba(0, 0, 0, 0.2)",
                    border: "1px solid hsl(var(--border-light))",
                    borderRadius: "8px",
                    padding: "16px"
                  }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid hsl(var(--border-light))", paddingBottom: "10px", marginBottom: "12px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span style={{ fontSize: "12px", fontFamily: "monospace", color: "hsl(var(--accent-cyan))", background: "rgba(34,211,238,0.1)", padding: "2px 6px", borderRadius: "4px" }}>
                          {sc.id}
                        </span>
                        <h4 style={{ fontSize: "14px", fontWeight: 700, color: "white" }}>{sc.cenario}</h4>
                      </div>
                      <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                        <span className={`badge ${sc.severidade === "Alta" ? "badge-error" : "badge-warning"}`}>{sc.severidade}</span>
                        <button 
                          className="btn btn-secondary" 
                          style={{ padding: "4px 8px", fontSize: "11px" }}
                          onClick={() => handleCopyScenario(sc.id, markdownText)}
                        >
                          {copiedScenario === sc.id ? (
                            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}><Check size={12} /> Copiado</span>
                          ) : (
                            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}><Copy size={12} /> Copiar Markdown</span>
                          )}
                        </button>
                      </div>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                      <span style={{ fontSize: "10px", fontWeight: 700, color: "hsl(var(--text-muted))", textTransform: "uppercase" }}>Ações Emergenciais Obrigatórias</span>
                      <ol style={{ paddingLeft: "20px", fontSize: "13px", color: "hsl(var(--text-secondary))", lineHeight: "1.6" }}>
                        {sc.acoes_emergenciais.map((act, aidx) => (
                          <li key={aidx} style={{ marginBottom: "4px" }}>{act}</li>
                        ))}
                      </ol>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
