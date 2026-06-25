import React, { useMemo, useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { AlertOctagon, AlertTriangle, ShieldAlert, Sparkles } from "lucide-react";
import { fetchAuditReport } from "../utils/api";
import { getDocumentAnalysis } from "../utils/analysisCache";
import { parseAuditReport } from "../utils/auditParser";
import EmptyState from "./EmptyState";
import PageGuide from "./PageGuide";
import OperationProgress from "./OperationProgress";
import { useTimedOperation } from "../hooks/useTimedOperation";
import { OPERATION_ESTIMATES } from "../utils/operationEstimates";
import { useToast } from "./Toast";
import { MODULE_GUIDES } from "../utils/moduleGuides";
import { isTextDocument } from "../utils/docHelpers";

function AuditItem({ item, variant = "critical", icon: Icon = ShieldAlert }) {
  const cls =
    variant === "warning" ? "audit-item audit-item--warning" : variant === "info" ? "audit-item audit-item--info" : "audit-item audit-item--critical";
  const badge =
    variant === "warning" ? "badge-warning" : variant === "info" ? "badge-success" : "badge-error";
  const badgeLabel = variant === "warning" ? "Evidência fraca" : variant === "info" ? "Recomendação" : "Crítico";

  return (
    <div className={cls}>
      <Icon size={20} style={{ flexShrink: 0, marginTop: "2px" }} />
      <div>
        <h4 className="audit-item-title">{item.title}</h4>
        {item.body && <p className="audit-item-body">{item.body}</p>}
        <div style={{ display: "flex", gap: "8px", marginTop: "10px" }}>
          <span className={`badge ${badge}`}>{badgeLabel}</span>
        </div>
      </div>
    </div>
  );
}

export default function AuditorMode({ documents, onGoDocuments, onSeedDemo, seedingDemo }) {
  const location = useLocation();
  const { showToast } = useToast();
  const auditOp = useTimedOperation(OPERATION_ESTIMATES.audit, { taskName: "Auditoria" });
  const [selectedFile, setSelectedFile] = useState("");
  const [report, setReport] = useState("");
  const [activeTab, setActiveTab] = useState("contradictions");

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
    if (cached?.audit) setReport(cached.audit);
  }, [selectedFile]);

  const parsed = useMemo(() => (report ? parseAuditReport(report) : null), [report]);

  if (textDocs.length === 0) {
    return (
      <div>
        <div className="page-header">
          <h1 className="page-title">Modo Auditor</h1>
          <p className="page-subtitle">Audite inconsistências, evidências fracas e recomendações de correção.</p>
        </div>
        <EmptyState onGoDocuments={onGoDocuments} onSeedDemo={onSeedDemo} seeding={seedingDemo} />
      </div>
    );
  }

  const handleAudit = async () => {
    if (!selectedFile) {
      showToast("Selecione um arquivo para auditar.", "warning");
      return;
    }
    auditOp.start();
    setReport("");
    try {
      const data = await fetchAuditReport(selectedFile);
      setReport(data);
    } catch (err) {
      showToast("Erro ao auditar: " + err.message, "error");
    } finally {
      auditOp.finish();
    }
  };

  const renderTab = () => {
    if (!parsed) return null;

    if (activeTab === "contradictions") {
      if (!parsed.contradictions.length) {
        return <p className="text-secondary">Nenhuma inconsistência estruturada — veja o parecer completo abaixo.</p>;
      }
      return (
        <div className="layout-stack">
          {parsed.contradictions.map((item, i) => (
            <AuditItem key={i} item={item} variant="critical" icon={ShieldAlert} />
          ))}
        </div>
      );
    }

    if (activeTab === "evidence") {
      if (!parsed.evidence.length) {
        return <p className="text-secondary">Nenhum ponto de evidência fraca listado separadamente.</p>;
      }
      return (
        <div className="layout-stack">
          {parsed.evidence.map((item, i) => (
            <AuditItem key={i} item={item} variant="warning" icon={AlertTriangle} />
          ))}
        </div>
      );
    }

    if (activeTab === "recommendations") {
      if (!parsed.recommendations.length) {
        return <p className="text-secondary">Veja as recomendações no parecer completo abaixo.</p>;
      }
      return (
        <div className="layout-stack">
          {parsed.recommendations.map((item, i) => (
            <AuditItem key={i} item={item} variant="info" icon={Sparkles} />
          ))}
        </div>
      );
    }

    return null;
  };

  const guide = MODULE_GUIDES.auditor;
  const activeStep = !selectedFile ? 0 : report ? 3 : auditOp.loading ? 2 : 1;
  const statusIcon = parsed?.status === "ok" ? Sparkles : AlertOctagon;
  const StatusIcon = statusIcon;

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Modo Auditor Técnico</h1>
        <p className="page-subtitle">Encontre contradições, prazos conflitantes e trechos fracos que podem ser questionados na licitação.</p>
      </div>

      <PageGuide {...guide} activeStep={activeStep} />

      <div className="doc-select-bar">
        <div style={{ flexGrow: 1 }}>
          <label className="form-label">Documento a auditar</label>
          <select className="form-select" value={selectedFile} onChange={(e) => setSelectedFile(e.target.value)}>
            <option value="">Selecione o arquivo...</option>
            {textDocs.map((doc) => (
              <option key={doc.filename} value={doc.filename}>{doc.filename}</option>
            ))}
          </select>
        </div>
        <div style={{ paddingTop: "20px" }}>
          <button type="button" className="btn btn-primary" onClick={handleAudit} disabled={auditOp.loading}>
            {auditOp.loading ? "Auditando..." : "Iniciar auditoria"}
          </button>
        </div>
      </div>

      {(auditOp.loading || auditOp.elapsedMs != null) && (
        <OperationProgress
          loading={auditOp.loading}
          elapsedMs={auditOp.elapsedMs}
          remainingMs={auditOp.remainingMs}
          elapsedSoFar={auditOp.elapsedSoFar}
          progress={auditOp.progress}
          message="Cruzando afirmações e cronogramas em busca de contradições internas..."
          onDismiss={auditOp.clearElapsed}
        />
      )}

      {report && parsed && (
        <div className="layout-stack" style={{ gap: "22px" }}>
          <div
            className="card"
            style={{
              display: "flex",
              gap: "16px",
              alignItems: "center",
              borderLeft: `3px solid hsl(var(--${parsed.status === "ok" ? "status-success" : "status-error"}))`,
            }}
          >
            <StatusIcon size={32} className={parsed.status === "ok" ? "text-success" : "text-purple"} style={{ color: parsed.status === "ok" ? undefined : "hsl(var(--status-error))" }} />
            <div>
              <h3 style={{ fontSize: "17px", fontWeight: 700 }}>{parsed.statusLabel}</h3>
              <p className="text-secondary" style={{ fontSize: "13px", marginTop: "4px" }}>{parsed.summary}</p>
            </div>
          </div>

          <div className="card">
            <div className="tabs-header">
              <button type="button" className={`tab-btn ${activeTab === "contradictions" ? "active" : ""}`} onClick={() => setActiveTab("contradictions")}>
                Contradições ({parsed.contradictions.length})
              </button>
              <button type="button" className={`tab-btn ${activeTab === "evidence" ? "active" : ""}`} onClick={() => setActiveTab("evidence")}>
                Evidências fracas ({parsed.evidence.length})
              </button>
              <button type="button" className={`tab-btn ${activeTab === "recommendations" ? "active" : ""}`} onClick={() => setActiveTab("recommendations")}>
                Recomendações ({parsed.recommendations.length})
              </button>
            </div>
            <div style={{ marginTop: "18px" }}>{renderTab()}</div>
            <div className="audit-markdown markdown-body">{report}</div>
          </div>
        </div>
      )}
    </div>
  );
}
