import React, { useEffect, useMemo, useState, useRef } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { AlertTriangle, BookOpen, Layers, Scale, ShieldCheck } from "lucide-react";
import {
  useProjectWorkspaceStats,
  editalConformityDone,
  incompleteThemeCount,
} from "../hooks/useProjectWorkspaceStats";
import ThemeProgressPanel from "./ThemeProgressPanel";
import EditalCompliancePanel from "./EditalCompliancePanel";
import DocumentTextStandardsPanel from "./DocumentTextStandardsPanel";
import ReferenceStandardsPanel from "./ReferenceStandardsPanel";

const TABS = [
  { id: "passos", label: "Passos por tema", icon: Layers },
  { id: "edital", label: "Verificar edital", icon: Scale },
  { id: "normas", label: "Normas", icon: BookOpen },
  { id: "modelos", label: "Modelos", icon: ShieldCheck },
];

export default function ProjectWorkspacePanel({
  documents = [],
  refreshKey = 0,
  onUpdated,
  onGoUpload,
  onToggleReference,
  navigate,
}) {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState("passos");
  const { edital: stats, standards, themes } = useProjectWorkspaceStats(documents.length, refreshKey);

  const badges = useMemo(() => {
    const b = {};
    if (!stats?.has_exigencia) {
      b.edital = { tone: "alert", text: "Sem edital" };
    } else if ((stats?.needs_edital_count ?? 0) > 0) {
      b.edital = { tone: "warn", text: `${stats.needs_edital_count} sem vínculo` };
    } else if ((stats?.needs_verification_count ?? 0) > 0) {
      b.edital = { tone: "info", text: `${stats.needs_verification_count} verificar` };
    } else if ((stats?.documents_with_issues ?? 0) > 0) {
      b.edital = { tone: "warn", text: `${stats.documents_with_issues} pendência(s)` };
    }

    const needsApply = standards?.needs_type_standard_apply ?? 0;
    const pending = standards?.pending_conformity ?? 0;
    if (needsApply > 0) {
      b.normas = { tone: "info", text: `${needsApply} configurar` };
    } else if (pending > 0) {
      b.normas = { tone: "warn", text: `${pending} abaixo 70%` };
    }

    const incomplete = incompleteThemeCount(themes);
    if (incomplete > 0) {
      b.passos = { tone: "info", text: `${incomplete} em andamento` };
    }

    return b;
  }, [stats, standards, themes]);

  const flowState = useMemo(() => {
    const hasExigencia = stats?.has_exigencia ?? false;
    const conformityDone = editalConformityDone(stats);
    const incomplete = incompleteThemeCount(themes);
    return { hasExigencia, conformityDone, incomplete };
  }, [stats, themes]);

  const initialFocus = useRef(false);

  const validTabs = useMemo(() => new Set(TABS.map((t) => t.id)), []);

  useEffect(() => {
    const fromState = location.state?.workspaceTab;
    const fromQuery = searchParams.get("tab");
    const next = fromState || fromQuery;
    if (next && validTabs.has(next)) {
      setTab(next);
      requestAnimationFrame(() => {
        document.getElementById("project-workspace")?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }, [location.state?.workspaceTab, searchParams, validTabs]);

  useEffect(() => {
    if (!stats || initialFocus.current) return;
    if (!stats.has_exigencia || (stats.needs_edital_count ?? 0) > 0 || (stats.needs_verification_count ?? 0) > 0) {
      setTab("edital");
      initialFocus.current = true;
    }
  }, [stats]);

  if (!documents.length) return null;

  const refs = documents.filter((d) => d.is_reference_standard).length;

  const handleFlowStep = (step) => {
    if (step === 1) {
      if (!flowState.hasExigencia) onGoUpload?.();
      else setTab("edital");
      return;
    }
    if (step === 2) setTab("edital");
    if (step === 3) setTab("passos");
  };

  return (
    <div className="card project-workspace" id="project-workspace">
      <div className="project-workspace-focus">
        <p className="project-workspace-focus-title">Fluxo do projeto</p>
        <ol className="project-workspace-focus-steps">
          <li className={flowState.hasExigencia ? "done" : "current"}>
            <button
              type="button"
              className="project-workspace-step-btn"
              onClick={() => handleFlowStep(1)}
            >
              1. Edital / TR
            </button>
            {!flowState.hasExigencia && (
              <button type="button" className="btn btn-primary btn-xs" onClick={onGoUpload}>
                Enviar
              </button>
            )}
          </li>
          <li
            className={
              flowState.conformityDone
                ? "done"
                : flowState.hasExigencia
                  ? "current"
                  : ""
            }
          >
            <button
              type="button"
              className="project-workspace-step-btn"
              onClick={() => handleFlowStep(2)}
              disabled={!flowState.hasExigencia}
            >
              2. Verificar conformidade
            </button>
          </li>
          <li className={flowState.conformityDone ? (flowState.incomplete === 0 ? "done" : "current") : ""}>
            <button
              type="button"
              className="project-workspace-step-btn"
              onClick={() => handleFlowStep(3)}
              disabled={!flowState.conformityDone}
            >
              3. Acompanhar passos por tema
            </button>
          </li>
        </ol>
        {!flowState.hasExigencia && (
          <p className="project-workspace-alert">
            <AlertTriangle size={14} /> Envie o edital primeiro — é a referência para todo o restante.
          </p>
        )}
      </div>

      <div className="project-workspace-tabs" role="tablist" aria-label="Áreas do projeto">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`workspace-tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`workspace-panel-${id}`}
            className={`project-workspace-tab${tab === id ? " project-workspace-tab--active" : ""}`}
            onClick={() => setTab(id)}
          >
            <Icon size={14} aria-hidden />
            {label}
            {badges[id] && (
              <span className={`project-workspace-tab-badge project-workspace-tab-badge--${badges[id].tone}`}>
                {badges[id].text}
              </span>
            )}
            {id === "modelos" && refs > 0 && !badges.modelos && (
              <span className="project-workspace-tab-badge project-workspace-tab-badge--ok">{refs}</span>
            )}
          </button>
        ))}
      </div>

      <div
        className="project-workspace-body"
        role="tabpanel"
        id={`workspace-panel-${tab}`}
        aria-labelledby={`workspace-tab-${tab}`}
      >
        {tab === "passos" && (
          <ThemeProgressPanel
            documents={documents}
            refreshKey={refreshKey}
            embedded
            navigate={navigate}
            activityRefreshKey={refreshKey}
          />
        )}
        {tab === "edital" && (
          <EditalCompliancePanel
            documents={documents}
            refreshKey={refreshKey}
            onUpdated={onUpdated}
            onRequestUpload={onGoUpload}
            embedded
            hideNoExigenciaBanner
          />
        )}
        {tab === "normas" && (
          <DocumentTextStandardsPanel
            documents={documents}
            refreshKey={refreshKey}
            onUpdated={onUpdated}
            embedded
          />
        )}
        {tab === "modelos" && (
          <ReferenceStandardsPanel
            documents={documents}
            onToggleReference={onToggleReference}
            embedded
            filesBelow
          />
        )}
      </div>
    </div>
  );
}
