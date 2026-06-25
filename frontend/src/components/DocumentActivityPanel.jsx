import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  History,
  ListOrdered,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";
import { fetchDocumentsActivity, fetchDocumentHistory } from "../utils/api";
import { getDocumentAnalysis } from "../utils/analysisCache";
import { getProfileLabel } from "../utils/documentProfiles";
import {
  activityHeadline,
  activitySortKey,
  buildActivityBadges,
  formatDocDate,
} from "../utils/documentActivity";
import AnalysisTaskSequence from "./AnalysisTaskSequence";

function MetaItem({ label, value }) {
  return (
    <div className="doc-activity-meta-item">
      <span className="doc-activity-meta-label">{label}</span>
      <span className="doc-activity-meta-value">{value}</span>
    </div>
  );
}

function ActivityRow({ item, docMeta, navigate, expanded, onToggle }) {
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const analysis = getDocumentAnalysis(item.filename);
  const badges = buildActivityBadges(item);

  useEffect(() => {
    if (!expanded) return;
    let cancelled = false;
    setHistoryLoading(true);
    fetchDocumentHistory(item.filename)
      .then((rows) => {
        if (!cancelled) setHistory(rows || []);
      })
      .catch(() => {
        if (!cancelled) setHistory([]);
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [expanded, item.filename]);

  return (
    <div className={`doc-activity-row${expanded ? " doc-activity-row--open" : ""}`}>
      <button type="button" className="doc-activity-row-header" onClick={onToggle}>
        <span className="doc-activity-row-chevron" aria-hidden>
          {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </span>
        <FileText size={15} className="doc-activity-row-icon" aria-hidden />
        <span className="doc-activity-row-main">
          <span className="doc-activity-row-title">{item.filename}</span>
          <span className="doc-activity-row-sub">{activityHeadline(item)}</span>
        </span>
        <span className="doc-activity-badges">
          {badges.map((b) => (
            <span key={b.label} className={`doc-activity-badge doc-activity-badge--${b.tone}`}>
              {b.label}
            </span>
          ))}
        </span>
      </button>

      {expanded && (
        <div className="doc-activity-row-body">
          <div className="doc-activity-meta-grid">
            <MetaItem label="Perfil" value={getProfileLabel(item.profile)} />
            <MetaItem label="Importado em" value={formatDocDate(item.created_at)} />
            <MetaItem label="Última edição" value={formatDocDate(item.last_edited_at)} />
            <MetaItem label="Última análise" value={formatDocDate(item.analyzed_at)} />
            <MetaItem label="Versões salvas" value={String(item.version_count || 0)} />
            <MetaItem
              label="Lacunas / revisões"
              value={`${item.gaps_count} lacuna(s) · ${item.revision_marks_count} marca(s)`}
            />
            {item.win_probability != null && (
              <MetaItem label="Chance de aprovação" value={`${item.win_probability}%`} />
            )}
            {item.is_reference_standard && item.reference_note && (
              <MetaItem label="Padrão de referência" value={item.reference_note} />
            )}
          </div>

          {item.summary && (
            <p className="doc-activity-summary">
              <AlertTriangle size={13} aria-hidden />
              {item.summary}
            </p>
          )}

          <div className="doc-activity-history">
            <h4 className="doc-activity-section-title">
              <History size={14} /> Histórico de versões
            </h4>
            {historyLoading ? (
              <p className="doc-activity-muted">Carregando histórico…</p>
            ) : history.length === 0 ? (
              <p className="doc-activity-muted">Nenhuma versão anterior registrada.</p>
            ) : (
              <ol className="doc-activity-timeline">
                {history.map((h) => (
                  <li key={h.version} className="doc-activity-timeline-item">
                    <span className="doc-activity-timeline-dot" />
                    <div>
                      <strong>Versão {h.version}</strong>
                      <span className="doc-activity-timeline-date">{formatDocDate(h.created_at)}</span>
                      {h.size != null && (
                        <span className="doc-activity-timeline-size">{h.size.toLocaleString("pt-BR")} caracteres</span>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {analysis ? (
            <div className="doc-activity-sequence">
              <h4 className="doc-activity-section-title">
                <ListOrdered size={14} /> Sequência de tarefas
              </h4>
              <AnalysisTaskSequence
                analysis={analysis}
                filename={item.filename}
                docMeta={docMeta}
                navigate={navigate}
                title={`Sequência — ${item.filename}`}
              />
            </div>
          ) : (
            <p className="doc-activity-muted">Análise ainda não disponível para este arquivo.</p>
          )}
        </div>
      )}
    </div>
  );
}

export default function DocumentActivityPanel({
  documents = [],
  navigate,
  refreshKey = "",
  embedded = false,
  maxItems = null,
}) {
  const [activity, setActivity] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [expandedFile, setExpandedFile] = useState(null);
  const [showAll, setShowAll] = useState(false);

  const loadActivity = useCallback(async () => {
    if (!documents.length) {
      setActivity(null);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await fetchDocumentsActivity();
      setActivity(data);
    } catch (err) {
      setError(err.message || "Erro ao carregar atividade.");
    } finally {
      setLoading(false);
    }
  }, [documents.length]);

  useEffect(() => {
    loadActivity();
  }, [loadActivity, refreshKey]);

  const alteredItems = useMemo(() => {
    const list = activity?.altered?.length ? activity.altered : activity?.items || [];
    return [...list].sort((a, b) => activitySortKey(b) - activitySortKey(a));
  }, [activity]);

  const displayItems = useMemo(() => {
    let list;
    if (showAll) {
      list = [...(activity?.items || [])].sort((a, b) => activitySortKey(b) - activitySortKey(a));
    } else {
      list = alteredItems;
    }
    if (maxItems && list.length > maxItems) {
      return list.slice(0, maxItems);
    }
    return list;
  }, [activity, alteredItems, showAll, maxItems]);

  if (!documents.length) return null;

  const alteredCount = activity?.altered_count ?? alteredItems.length;
  const wrapperClass = embedded ? "doc-activity-panel doc-activity-panel--embedded" : "card doc-activity-panel";

  return (
    <div className={wrapperClass}>
      <div className="doc-activity-panel-header">
        <div>
          {!embedded && (
            <h3 className="card-title">
              <Clock size={16} /> Documentos alterados e atividade
            </h3>
          )}
          {embedded && (
            <h4 className="theme-section-title" style={{ margin: "16px 0 8px" }}>
              <Clock size={14} /> Atividade recente
            </h4>
          )}
          {!embedded && (
            <p className="doc-activity-panel-desc">
              Clique em um arquivo para ver datas, histórico de versões e a sequência de tarefas com informações importantes.
            </p>
          )}
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-xs"
          onClick={loadActivity}
          disabled={loading}
          title="Atualizar painel"
        >
          <RefreshCw size={12} className={loading ? "spin-icon" : ""} /> Atualizar
        </button>
      </div>

      {error && <p className="doc-activity-error">{error}</p>}

      {loading && !activity ? (
        <p className="doc-activity-muted">Carregando atividade dos documentos…</p>
      ) : (
        <>
          <div className="doc-activity-toolbar">
            <span className="doc-activity-count">
              {alteredCount} alterado{alteredCount !== 1 ? "s" : ""} · {activity?.total || documents.length} no projeto
            </span>
            {!embedded && (
              <button
                type="button"
                className={`btn btn-secondary btn-xs${showAll ? " btn-primary" : ""}`}
                onClick={() => setShowAll((v) => !v)}
              >
                {showAll ? "Só alterados" : "Ver todos"}
              </button>
            )}
          </div>

          {displayItems.length === 0 ? (
            <p className="doc-activity-empty">
              Nenhum documento com edições registradas. Ao salvar alterações no preview, as versões aparecem aqui com histórico e sequência.
            </p>
          ) : (
            <div className="doc-activity-list">
              {displayItems.map((item) => {
                const docMeta = documents.find((d) => d.filename === item.filename) || {};
                return (
                  <ActivityRow
                    key={item.filename}
                    item={item}
                    docMeta={docMeta}
                    navigate={navigate}
                    expanded={expandedFile === item.filename}
                    onToggle={() =>
                      setExpandedFile((prev) => (prev === item.filename ? null : item.filename))
                    }
                  />
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
