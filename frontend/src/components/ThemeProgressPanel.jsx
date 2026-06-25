import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  AlertTriangle,
  Layers,
  RefreshCw,
  ArrowRight,
} from "lucide-react";
import { fetchThemeProgress } from "../utils/api";
import { resolveThemeStepNavigation } from "../utils/themeStepActions";
import DocumentActivityPanel from "./DocumentActivityPanel";

function StepIcon({ status }) {
  if (status === "done") return <CheckCircle2 size={14} className="theme-step-icon theme-step-icon--done" />;
  if (status === "attention") return <AlertTriangle size={14} className="theme-step-icon theme-step-icon--attention" />;
  return <Circle size={14} className="theme-step-icon theme-step-icon--pending" />;
}

function ThemeStepsList({ steps = [], compact = false, filename, navigate }) {
  return (
    <ol className={`theme-steps-list${compact ? " theme-steps-list--compact" : ""}`}>
      {steps.map((step) => {
        const onAction = resolveThemeStepNavigation(step, filename, navigate);
        return (
          <li key={step.id} className={`theme-step theme-step--${step.status}`}>
            <StepIcon status={step.status} />
            <div className="theme-step-body">
              <span className="theme-step-label">{step.label}</span>
              {!compact && step.detail && <span className="theme-step-detail">{step.detail}</span>}
              {step.status !== "done" && step.action_hint && (
                <span className="theme-step-hint">{step.action_hint}</span>
              )}
              {onAction && (
                <button type="button" className="btn btn-secondary btn-xs theme-step-action" onClick={onAction}>
                  <ArrowRight size={11} /> Ir resolver
                </button>
              )}
            </div>
            {step.done_count != null && (
              <span className="theme-step-count">{step.done_count}/{step.total_count}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function ThemeCard({ theme, defaultOpen = false, navigate }) {
  const [open, setOpen] = useState(defaultOpen);
  const [docOpen, setDocOpen] = useState(null);

  return (
    <div className={`theme-card${open ? " theme-card--open" : ""}`}>
      <button type="button" className="theme-card-header" onClick={() => setOpen((v) => !v)}>
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        <div className="theme-card-title-block">
          <strong>{theme.label}</strong>
          <span className="theme-card-meta">
            {theme.document_count} documento(s) · {theme.steps_done}/{theme.steps_total} passos
          </span>
        </div>
        <div className="theme-progress-bar" aria-hidden>
          <div className="theme-progress-fill" style={{ width: `${theme.progress_pct}%` }} />
        </div>
        <span className="theme-progress-pct">{theme.progress_pct}%</span>
      </button>

      {open && (
        <div className="theme-card-body">
          <p className="theme-card-desc">{theme.description}</p>

          <h4 className="theme-section-title">Passos do tema (visão geral)</h4>
          <ThemeStepsList steps={theme.aggregate_steps} navigate={navigate} />

          <h4 className="theme-section-title">Por documento</h4>
          <ul className="theme-doc-list">
            {theme.documents.map((doc) => (
              <li key={doc.filename} className="theme-doc-item">
                <button
                  type="button"
                  className="theme-doc-header"
                  onClick={() => setDocOpen(docOpen === doc.filename ? null : doc.filename)}
                >
                  {docOpen === doc.filename ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  <span className="theme-doc-name">{doc.filename}</span>
                  {doc.subtheme && <span className="theme-doc-sub">{doc.subtheme}</span>}
                  {doc.sector?.label && (
                    <span className="theme-doc-sector">{doc.sector.label}</span>
                  )}
                  <span className="theme-doc-progress">{doc.progress_pct}%</span>
                </button>
                {docOpen === doc.filename && (
                  <ThemeStepsList steps={doc.steps} compact filename={doc.filename} navigate={navigate} />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function ThemeProgressPanel({
  documents = [],
  refreshKey = 0,
  embedded = false,
  navigate,
  activityRefreshKey = 0,
}) {
  const [data, setData] = useState({ themes: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!documents.length) return;
    setLoading(true);
    setError("");
    try {
      const result = await fetchThemeProgress();
      setData(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [documents.length]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  if (!documents.length) return null;

  const themes = data.themes || [];
  const wrapperClass = embedded ? "theme-progress-panel theme-progress-panel--embedded" : "card theme-progress-panel";

  return (
    <div className={wrapperClass}>
      {!embedded && (
        <div className="theme-panel-head">
          <h3 className="card-title">
            <Layers size={16} /> Progresso por tema
          </h3>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: "6px 10px", fontSize: "12px" }}
            onClick={load}
            disabled={loading}
          >
            <RefreshCw size={13} className={loading ? "spin-icon" : ""} /> Atualizar
          </button>
        </div>
      )}
      {embedded && (
        <div className="theme-panel-head theme-panel-head--embedded">
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={load}
            disabled={loading}
          >
            <RefreshCw size={12} className={loading ? "spin-icon" : ""} /> Atualizar
          </button>
        </div>
      )}

      {!embedded && (
        <p className="theme-panel-desc">
          O que já foi feito em cada tema (licitação, proposta, EIA/RIMA, PAE…).
        </p>
      )}

      {error && <p className="theme-error">{error}</p>}

      {loading && !themes.length ? (
        <p className="theme-empty">Carregando passos…</p>
      ) : themes.length === 0 ? (
        <p className="theme-empty">Envie documentos para acompanhar o progresso por tema.</p>
      ) : (
        <div className="theme-cards">
          {themes.map((theme, i) => (
            <ThemeCard key={theme.id} theme={theme} defaultOpen={i === 0} navigate={navigate} />
          ))}
        </div>
      )}

      {embedded && navigate && (
        <DocumentActivityPanel
          documents={documents}
          navigate={navigate}
          refreshKey={`${activityRefreshKey}-${refreshKey}`}
          embedded
          maxItems={5}
        />
      )}
    </div>
  );
}
