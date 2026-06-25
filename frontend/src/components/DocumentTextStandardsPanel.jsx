import React, { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Sparkles,
  Wand2,
} from "lucide-react";
import {
  fetchTextStandardsSummary,
  setDocumentTextStandard,
  applyTypeStandards,
} from "../utils/api";
import { getProfileLabel } from "../utils/documentProfiles";
import { TEXT_STANDARD_IDS, TEXT_STANDARDS } from "../utils/textStandards";
import TextStandardBadge from "./TextStandardBadge";
import TextModelBadges, { TextModelDetailList } from "./TextModelBadges";
import EnterpriseSectorBadges, { EnterpriseSectorDetailList } from "./EnterpriseSectorBadges";

function ComplianceChecks({ compliance }) {
  if (!compliance?.checks?.length) return null;
  return (
    <ul className="text-standards-checks">
      {compliance.checks.map((c) => (
        <li key={c.name} className={c.ok ? "text-standards-check--ok" : "text-standards-check--fail"}>
          {c.ok ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
          <span>
            <strong>{c.name}</strong> — {c.message}
          </span>
        </li>
      ))}
    </ul>
  );
}

function TypePolicyBadge({ typePolicy }) {
  if (!typePolicy) return null;
  const mode = typePolicy.adoption_mode;
  const cls =
    mode === "reference"
      ? "text-standards-type--reference"
      : mode === "reference_partial"
        ? "text-standards-type--partial"
        : "text-standards-type--catalog";
  const icon =
    mode === "reference" ? (
      <CheckCircle2 size={12} />
    ) : mode === "reference_partial" ? (
      <AlertTriangle size={12} />
    ) : (
      <BookOpen size={12} />
    );
  const label =
    mode === "reference"
      ? `Seguir modelo: ${typePolicy.reference_document?.filename || "referência"}`
      : mode === "reference_partial"
        ? `Modelo parcial + ${typePolicy.required_standard_short || typePolicy.required_standard_label}`
        : `Norma: ${typePolicy.required_standard_short || typePolicy.required_standard_label}`;

  return (
    <span className={`text-standards-type ${cls}`} title={typePolicy.adoption_message}>
      {icon}
      <span>{label}</span>
    </span>
  );
}

function StandardRow({ item, onChange, changing }) {
  const [open, setOpen] = useState(false);
  const pending = item.compliance?.pending;

  return (
    <div className={`text-standards-row${open ? " text-standards-row--open" : ""}`}>
      <div className="text-standards-row-header">
        <button
          type="button"
          className="text-standards-row-toggle"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
        >
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>
        <span className="text-standards-row-name">{item.filename}</span>
        <span className="text-standards-row-profile">{getProfileLabel(item.profile)}</span>
        <TextStandardBadge
          textStandard={item.text_standard}
          profile={item.profile}
          compliance={item.compliance}
        />
        <TextModelBadges textModels={item.text_models} max={2} compact />
        <EnterpriseSectorBadges enterpriseSectors={item.enterprise_sectors} max={2} compact />
        <TypePolicyBadge typePolicy={item.type_policy} />
        <select
          className="text-standards-select"
          value={item.text_standard || "auto"}
          disabled={changing}
          onChange={(e) => onChange(item.filename, e.target.value)}
          title="Norma de texto aplicada a este documento"
        >
          {TEXT_STANDARD_IDS.map((id) => (
            <option key={id} value={id}>
              {TEXT_STANDARDS[id]?.label || id}
            </option>
          ))}
        </select>
        {pending && (
          <span className="text-standards-pending" title="Conformidade abaixo de 70%">
            <AlertTriangle size={12} /> Revisar
          </span>
        )}
      </div>
      {open && (
        <div className="text-standards-row-body">
          <p className="text-standards-row-desc">{item.description}</p>
          {item.requirements?.length > 0 && (
            <ul className="text-standards-requirements">
              {item.requirements.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
          <TextModelDetailList textModels={item.text_models} />
          <EnterpriseSectorDetailList enterpriseSectors={item.enterprise_sectors} />
          {item.type_policy?.adoption_message && (
            <p className="text-standards-type-message">{item.type_policy.adoption_message}</p>
          )}
          <ComplianceChecks compliance={item.compliance} />
        </div>
      )}
    </div>
  );
}

export default function DocumentTextStandardsPanel({ documents = [], refreshKey = 0, onUpdated, embedded = false }) {
  const [summary, setSummary] = useState({ items: [], pending_conformity: 0 });
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [changing, setChanging] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!documents.length) return;
    setLoading(true);
    setError("");
    try {
      const data = await fetchTextStandardsSummary();
      setSummary(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [documents.length]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const handleChange = async (filename, text_standard) => {
    setChanging(filename);
    try {
      await setDocumentTextStandard(filename, text_standard);
      await load();
      onUpdated?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setChanging(null);
    }
  };

  const handleApplyByType = async () => {
    setApplying(true);
    setError("");
    try {
      await applyTypeStandards();
      await load();
      onUpdated?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setApplying(false);
    }
  };

  if (!documents.length) return null;

  const items = (summary.items || []).filter((i) => i.profile !== "planilha");
  const pendingCount = summary.pending_conformity ?? 0;
  const needsTypeApply = summary.needs_type_standard_apply ?? 0;

  const wrapperClass = embedded ? "text-standards-panel text-standards-panel--embedded" : "card text-standards-panel";

  return (
    <div className={wrapperClass}>
      {!embedded ? (
        <div className="text-standards-panel-head">
          <h3 className="card-title">
            <BookOpen size={16} /> Normas de formatação
          </h3>
          <div className="text-standards-panel-actions">
            <button type="button" className="btn btn-secondary" style={{ padding: "6px 10px", fontSize: "12px" }} onClick={load} disabled={loading}>
              <RefreshCw size={13} className={loading ? "spin-icon" : ""} /> Atualizar
            </button>
            <button type="button" className="btn btn-primary" style={{ padding: "6px 10px", fontSize: "12px" }} onClick={handleApplyByType} disabled={applying}>
              <Wand2 size={13} /> {applying ? "Configurando…" : "Configurar normas automaticamente"}
            </button>
          </div>
        </div>
      ) : (
        <div className="text-standards-panel-head text-standards-panel-head--embedded">
          <div className="text-standards-panel-actions">
            <button type="button" className="btn btn-secondary btn-xs" onClick={load} disabled={loading}>
              <RefreshCw size={12} className={loading ? "spin-icon" : ""} /> Atualizar
            </button>
            <button type="button" className="btn btn-primary btn-xs" onClick={handleApplyByType} disabled={applying}>
              <Wand2 size={12} /> {applying ? "…" : "Configurar normas"}
            </button>
          </div>
        </div>
      )}

      {!embedded && (
        <p className="text-standards-desc">
          Formatação ABNT, licitação ou ambiental — diferente do edital (conteúdo) e do modelo aprovado (exemplo).
        </p>
      )}

      {needsTypeApply > 0 && (
        <div className="text-standards-alert text-standards-alert--info">
          <BookOpen size={14} />
          <span>
            {needsTypeApply} documento(s) — clique em <strong>{embedded ? "Configurar normas" : "Configurar normas automaticamente"}</strong>.
          </span>
        </div>
      )}

      {pendingCount > 0 && (
        <div className="text-standards-alert">
          <AlertTriangle size={14} />
          <span>
            {pendingCount} documento(s) com conformidade abaixo de 70% — expanda a linha para ver o checklist.
          </span>
        </div>
      )}

      {error && <p className="text-standards-error">{error}</p>}

      {loading && !items.length ? (
        <p className="text-standards-empty">Carregando normas…</p>
      ) : items.length === 0 ? (
        <div className="text-standards-empty">
          <Sparkles size={14} aria-hidden />
          <span>Envie documentos para configurar normas de texto.</span>
        </div>
      ) : (
        <div className="text-standards-list">
          {items.map((item) => (
            <StandardRow
              key={item.filename}
              item={item}
              onChange={handleChange}
              changing={changing === item.filename}
            />
          ))}
        </div>
      )}
    </div>
  );
}
