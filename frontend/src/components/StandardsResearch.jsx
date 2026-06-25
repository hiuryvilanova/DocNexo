import React, { useState } from "react";
import { Globe, Search, ExternalLink, Sparkles, BookOpen, Copy, Check } from "lucide-react";
import { fetchResearch } from "../utils/api";
import OperationProgress from "./OperationProgress";
import { useTimedOperation } from "../hooks/useTimedOperation";
import { OPERATION_ESTIMATES } from "../utils/operationEstimates";
import { useToast } from "./Toast";

export default function StandardsResearch() {
  const [query, setQuery] = useState("");
  const researchOp = useTimedOperation(OPERATION_ESTIMATES.research, { taskName: "Pesquisa de normas" });
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const { showToast } = useToast();

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;

    researchOp.start();
    setError("");
    setResult(null);
    setCopied(false);

    try {
      const data = await fetchResearch(query);
      setResult(data);
    } catch (err) {
      setError(err.message || "Erro ao conectar com o servidor de pesquisa.");
      showToast("Falha na pesquisa. Verifique se o backend está ativo.", "error");
    } finally {
      researchOp.finish();
    }
  };

  const handleCopy = () => {
    if (!result) return;
    navigator.clipboard.writeText(result.analysis);
    setCopied(true);
    showToast("Parecer copiado para a área de transferência.", "success");
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Pesquisa & Normas Técnicas</h1>
        <p className="page-subtitle">
          Consulte requisitos regulatórios (ABNT, IBAMA, Embrapa) e obtenha pareceres de conformidade acionáveis.
        </p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.2fr", gap: "24px" }}>
        <div className="card">
          <h3 className="card-title"><Search size={18} /> Buscar Norma ou Quesito</h3>
          <form onSubmit={handleSearch} style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "12px" }}>
            <textarea
              className="form-textarea"
              rows={4}
              placeholder="Ex: Requisitos de ruído conforme NBR 10.151 para canteiro de obras..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              disabled={researchOp.loading}
            />
            <button type="submit" className="btn btn-primary" disabled={researchOp.loading || !query.trim()}>
              <Globe size={14} /> {researchOp.loading ? "Pesquisando..." : "Pesquisar Conformidade"}
            </button>
          </form>
          {error && <p style={{ color: "hsl(var(--status-error))", fontSize: "13px", marginTop: "12px" }}>{error}</p>}
          {(researchOp.loading || researchOp.elapsedMs != null) && (
            <div style={{ marginTop: "12px" }}>
              <OperationProgress
                variant="compact"
                loading={researchOp.loading}
                elapsedMs={researchOp.elapsedMs}
                remainingMs={researchOp.remainingMs}
                elapsedSoFar={researchOp.elapsedSoFar}
                progress={researchOp.progress}
                message="Analisando fontes e gerando parecer..."
                onDismiss={researchOp.clearElapsed}
                labelDone="Pesquisa concluída em"
              />
            </div>
          )}
        </div>

        <div className="card" style={{ minHeight: "300px" }}>
          <h3 className="card-title"><BookOpen size={18} /> Parecer Técnico</h3>
          {!result && !researchOp.loading && (
            <p style={{ color: "hsl(var(--text-muted))", fontSize: "13px", marginTop: "16px" }}>
              Os resultados aparecerão aqui após a pesquisa.
            </p>
          )}
          {result && (
            <>
              <button className="btn btn-secondary" style={{ marginTop: "12px", fontSize: "12px" }} onClick={handleCopy}>
                {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? "Copiado!" : "Copiar Parecer"}
              </button>
              <div style={{ marginTop: "16px", fontSize: "13px", lineHeight: "1.7", whiteSpace: "pre-wrap", color: "hsl(var(--text-secondary))" }}>
                {result.analysis}
              </div>
              {result.results?.length > 0 && (
                <div style={{ marginTop: "24px", borderTop: "1px solid hsl(var(--border-light))", paddingTop: "16px" }}>
                  <h4 style={{ fontSize: "12px", fontWeight: 700, color: "hsl(var(--text-muted))", marginBottom: "12px" }}>
                    <Sparkles size={12} /> FONTES CONSULTADAS
                  </h4>
                  {result.results.map((r, i) => (
                    <a key={i} href={r.link} target="_blank" rel="noopener noreferrer" style={{ display: "block", marginBottom: "10px", fontSize: "12px", color: "hsl(var(--accent-cyan))", textDecoration: "none" }}>
                      <ExternalLink size={10} style={{ display: "inline", marginRight: "4px" }} />
                      {r.title}
                      <p style={{ color: "hsl(var(--text-muted))", marginTop: "2px" }}>{r.snippet}</p>
                    </a>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
