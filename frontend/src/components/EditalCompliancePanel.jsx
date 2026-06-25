import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileWarning,
  Link2,
  RefreshCw,
  Scale,
  Upload,
  Wand2,
  Download,
  ListChecks,
} from "lucide-react";
import {
  fetchEditalComplianceSummary,
  setDocumentLinkedExigencia,
  setProjectDefaultExigencia,
  runEditalComplianceCheck,
  runBatchEditalComplianceCheck,
  exportEditalComplianceDocx,
} from "../utils/api";
import { getProfileLabel, inferDocumentProfile } from "../utils/documentProfiles";
import { useToast } from "./Toast";

function AnnotationList({ annotations = [] }) {
  const issues = annotations.filter((a) => a.type !== "ok");
  const ok = annotations.filter((a) => a.type === "ok");
  if (!annotations.length) return null;

  return (
    <div className="edital-annotations">
      {issues.length > 0 && (
        <>
          <p className="edital-annotations-title">
            <FileWarning size={13} /> O que falta ou não está de acordo ({issues.length})
          </p>
          <ul className="edital-annotations-list">
            {issues.map((a, i) => (
              <li key={`${a.exigencia}-${i}`} className={`edital-annotation edital-annotation--${a.type}`}>
                <div className="edital-annotation-head">
                  <span className="edital-annotation-status">
                    {a.type === "non_compliant" ? "Não atendido" : "Parcial"}
                  </span>
                  <strong>{a.exigencia}</strong>
                </div>
                {a.local && a.local !== "Não Localizado" && (
                  <p className="edital-annotation-meta">Onde procurar na proposta: {a.local}</p>
                )}
                {a.nota && <p className="edital-annotation-nota">{a.nota}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
      {ok.length > 0 && (
        <p className="edital-annotations-ok">
          <CheckCircle2 size={13} /> {ok.length} exigência(s) atendida(s)
        </p>
      )}
    </div>
  );
}

function ComplianceRow({ item, exigencias, projectDefault, onLink, onCheck, onSetDefault, busyFile }) {
  const [open, setOpen] = useState(false);
  const rowBusy = busyFile === item.filename;
  const hasIssues = (item.non_compliant_count || 0) > 0 || (item.partial_count || 0) > 0;
  const effectiveLinked = item.linked_exigencia || (item.linked_source === "project_default" ? projectDefault : null);
  const selectValue = item.linked_exigencia || "";

  return (
    <div className={`edital-row${open ? " edital-row--open" : ""}${item.needs_edital ? " edital-row--needs" : ""}`}>
      <div className="edital-row-header">
        <button type="button" className="edital-row-toggle" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>
        <span className="edital-row-name">{item.filename}</span>
        <span className="edital-row-profile">{item.profile_label || getProfileLabel(item.profile)}</span>
        {item.needs_edital ? (
          <span className="edital-badge edital-badge--warn">
            <AlertTriangle size={12} /> Sem edital
          </span>
        ) : item.needs_verification ? (
          <span className="edital-badge edital-badge--info">
            <Wand2 size={12} /> Verificar
          </span>
        ) : item.needs_confirmation ? (
          <span className="edital-badge edital-badge--info">Confirmar edital</span>
        ) : item.score != null ? (
          <span className={`edital-badge edital-badge--score${item.score < 60 ? " edital-badge--low" : ""}`}>
            {item.score}% conforme
          </span>
        ) : null}
        {hasIssues && (
          <span className="edital-badge edital-badge--issue">
            {item.non_compliant_count} não · {item.partial_count} parcial
          </span>
        )}
        <select
          className="edital-select"
          value={selectValue}
          disabled={rowBusy || !exigencias.length}
          onChange={(e) => onLink(item.filename, e.target.value || null)}
          title="Qual edital usar para comparar este documento"
        >
          <option value="">
            {projectDefault && !item.linked_exigencia
              ? `Usar padrão: ${projectDefault}`
              : "Escolher edital…"}
          </option>
          {exigencias.map((ex) => (
            <option key={ex.filename} value={ex.filename}>
              {ex.label || getProfileLabel(ex.profile)}: {ex.filename}
              {ex.filename === projectDefault ? " ★" : ""}
            </option>
          ))}
        </select>
        {!item.needs_edital && effectiveLinked && (
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            disabled={rowBusy}
            onClick={() => onCheck(item.filename)}
            title="Verificar de novo contra o edital"
          >
            <Wand2 size={12} /> Verificar
          </button>
        )}
      </div>
      {open && (
        <div className="edital-row-body">
          <p className="edital-row-message">{item.message}</p>
          {effectiveLinked && (
            <p className="edital-row-linked">
              <Link2 size={12} /> Comparado com: <strong>{effectiveLinked}</strong>
              {effectiveLinked !== projectDefault && exigencias.length > 0 && (
                <button
                  type="button"
                  className="edital-link-btn"
                  disabled={rowBusy}
                  onClick={() => onSetDefault(effectiveLinked)}
                >
                  tornar padrão do projeto
                </button>
              )}
            </p>
          )}
          <AnnotationList annotations={item.annotations} />
        </div>
      )}
    </div>
  );
}

export default function EditalCompliancePanel({
  documents = [],
  refreshKey = 0,
  onUpdated,
  onRequestUpload,
  embedded = false,
  hideNoExigenciaBanner = false,
}) {
  const { showToast } = useToast();
  const [summary, setSummary] = useState({ items: [], exigencia_documents: [] });
  const [loading, setLoading] = useState(false);
  const [busyFile, setBusyFile] = useState(null);
  const [batchRunning, setBatchRunning] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!documents.length) return;
    setLoading(true);
    setError("");
    try {
      const data = await fetchEditalComplianceSummary();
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

  const handleLink = async (filename, exigencia) => {
    setBusyFile(filename);
    try {
      await setDocumentLinkedExigencia(filename, exigencia);
      if (exigencia) {
        const result = await runEditalComplianceCheck(filename);
        const n = result.non_compliant_count || 0;
        const p = result.partial_count || 0;
        showToast(
          n || p
            ? `Verificação concluída: ${n} não atendida(s), ${p} parcial(is).`
            : "Verificação concluída — documento alinhado ao edital.",
          n > 0 ? "warning" : "success"
        );
      }
      await load();
      onUpdated?.();
    } catch (err) {
      setError(err.message);
      showToast(err.message, "error");
    } finally {
      setBusyFile(null);
    }
  };

  const handleCheck = async (filename) => {
    setBusyFile(filename);
    try {
      const result = await runEditalComplianceCheck(filename);
      const n = result.non_compliant_count || 0;
      showToast(
        n ? `${n} exigência(s) não atendida(s) — veja as anotações.` : "Nenhuma pendência grave encontrada.",
        n ? "warning" : "success"
      );
      await load();
      onUpdated?.();
    } catch (err) {
      setError(err.message);
      showToast(err.message, "error");
    } finally {
      setBusyFile(null);
    }
  };

  const handleSetDefault = async (filename) => {
    setBusyFile("default");
    try {
      await setProjectDefaultExigencia(filename);
      showToast(`«${filename}» é agora o edital padrão do projeto.`, "success");
      await load();
      onUpdated?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyFile(null);
    }
  };

  const handleBatchVerify = async () => {
    setBatchRunning(true);
    setError("");
    try {
      const result = await runBatchEditalComplianceCheck();
      if (!result.ok) {
        showToast(result.message || "Não foi possível verificar em lote.", "warning");
      } else {
        const n = result.processed?.length || 0;
        const errN = result.errors?.length || 0;
        showToast(
          errN
            ? `${n} verificado(s), ${errN} com erro.`
            : n
              ? `${n} documento(s) verificado(s) contra o edital.`
              : result.message || "Nenhum pendente.",
          errN ? "warning" : n ? "success" : "info"
        );
      }
      await load();
      onUpdated?.();
    } catch (err) {
      setError(err.message);
      showToast(err.message, "error");
    } finally {
      setBatchRunning(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const exportItems = items.filter((i) => i.annotations?.length || i.score != null);
      if (!exportItems.length) {
        showToast("Verifique os documentos antes de exportar o relatório.", "warning");
        return;
      }
      await exportEditalComplianceDocx("Projeto DocNexo", exportItems);
      showToast("Relatório de conformidade exportado.", "success");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setExporting(false);
    }
  };

  if (!documents.length) return null;

  const exigencias = summary.exigencia_documents || [];
  const items = summary.items || [];
  const needsEdital = summary.needs_edital_count ?? 0;
  const needsVerify = summary.needs_verification_count ?? 0;
  const withIssues = summary.documents_with_issues ?? 0;
  const projectDefault = summary.project_default_exigencia;

  if (!items.length && !exigencias.length && !embedded) return null;

  const wrapperClass = embedded ? "edital-compliance-panel edital-compliance-panel--embedded" : "card edital-compliance-panel";

  return (
    <div className={wrapperClass}>
      {!embedded && (
        <div className="edital-panel-head">
          <h3 className="card-title">
            <Scale size={16} /> Verificação contra o Edital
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
        <div className="edital-panel-head edital-panel-head--embedded edital-panel-head--tools">
          <div className="edital-panel-toolbar">
            {summary.has_exigencia && (needsVerify > 0 || needsEdital > 0) && (
              <button
                type="button"
                className="btn btn-primary btn-xs"
                onClick={handleBatchVerify}
                disabled={batchRunning || loading}
              >
                <ListChecks size={12} /> {batchRunning ? "Verificando…" : "Verificar todos"}
              </button>
            )}
            {summary.has_exigencia && items.some((i) => i.annotations?.length) && (
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={handleExport}
                disabled={exporting}
              >
                <Download size={12} /> {exporting ? "…" : "Exportar DOCX"}
              </button>
            )}
          </div>
          <button type="button" className="btn btn-secondary btn-xs" onClick={load} disabled={loading}>
            <RefreshCw size={12} className={loading ? "spin-icon" : ""} /> Atualizar
          </button>
        </div>
      )}

      {!embedded && (
        <p className="edital-panel-desc">
          Associe o edital a cada documento e clique em <strong>Verificar</strong>.
        </p>
      )}

      {!summary.has_exigencia && hideNoExigenciaBanner && (
        <p className="edital-empty">
          Nenhum edital no projeto. Use o botão <strong>Enviar</strong> no fluxo acima ou envie na área de importação abaixo.
        </p>
      )}

      {!summary.has_exigencia && !hideNoExigenciaBanner && (
        <div className="edital-alert edital-alert--critical">
          <AlertTriangle size={16} />
          <div>
            <strong>Envie o edital primeiro.</strong>
            <p>Sem ele não é possível verificar se propostas e relatórios atendem às exigências.</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={onRequestUpload}>
              <Upload size={14} /> Enviar Edital / TR
            </button>
          </div>
        </div>
      )}

      {projectDefault && (
        <p className="edital-default-line">
          Edital padrão do projeto: <strong>{projectDefault}</strong> (aplicado automaticamente aos novos documentos)
        </p>
      )}

      {needsEdital > 0 && summary.has_exigencia && (
        <div className="edital-alert edital-alert--warn">
          <FileWarning size={14} />
          <span>{needsEdital} documento(s) ainda sem edital — escolha no menu de cada linha.</span>
        </div>
      )}

      {needsVerify > 0 && (
        <div className="edital-alert edital-alert--info">
          <Wand2 size={14} />
          <span>{needsVerify} documento(s) vinculados mas ainda não verificados — clique em Verificar.</span>
        </div>
      )}

      {withIssues > 0 && (
        <div className="edital-alert edital-alert--warn">
          <AlertTriangle size={14} />
          <span>{withIssues} documento(s) com exigências pendentes — expanda a linha para ver detalhes.</span>
        </div>
      )}

      {error && <p className="edital-error">{error}</p>}

      {loading && !items.length ? (
        <p className="edital-empty">Carregando…</p>
      ) : items.length === 0 ? (
        <p className="edital-empty">Nenhum documento para comparar (planilhas e editais não entram aqui).</p>
      ) : (
        <div className="edital-list">
          {items.map((item) => (
            <ComplianceRow
              key={item.filename}
              item={item}
              exigencias={exigencias}
              projectDefault={projectDefault}
              onLink={handleLink}
              onCheck={handleCheck}
              onSetDefault={handleSetDefault}
              busyFile={busyFile}
            />
          ))}
        </div>
      )}
    </div>
  );
}
