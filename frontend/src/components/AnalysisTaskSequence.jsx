import React, { useMemo } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Circle,
  Info,
  ListOrdered,
  Sparkles,
} from "lucide-react";
import { buildAnalysisTaskSequence, navigateWorkflowStep } from "../utils/analysisWorkflow";

const STATUS_ICON = {
  alert: AlertTriangle,
  warning: AlertTriangle,
  info: Info,
  ok: CheckCircle2,
  todo: Circle,
};

const STATUS_CLASS = {
  alert: "task-seq-item--alert",
  warning: "task-seq-item--warning",
  info: "task-seq-item--info",
  ok: "task-seq-item--ok",
  todo: "task-seq-item--todo",
};

function TaskBlock({ title, tasks, navigate, showPhaseLabel }) {
  if (!tasks?.length) return null;
  return (
    <div className="task-seq-block">
      {showPhaseLabel && <p className="task-seq-phase-label">{title}</p>}
      <ol className="task-seq-list">
        {tasks.map((task) => {
          const Icon = STATUS_ICON[task.status] || Circle;
          const clickable = task.phase === "action" && task.path && navigate;
          const Tag = clickable ? "button" : "div";
          return (
            <li
              key={`${task.phase}-${task.id}-${task.order}`}
              className={`task-seq-item ${STATUS_CLASS[task.status] || ""}${task.primary ? " task-seq-item--primary" : ""}`}
            >
              <span className="task-seq-num">{task.order}</span>
              <Icon size={14} className="task-seq-icon" aria-hidden />
              <div className="task-seq-body">
                <Tag
                  type={clickable ? "button" : undefined}
                  className={clickable ? "task-seq-title-btn" : "task-seq-title"}
                  onClick={clickable ? () => navigateWorkflowStep(navigate, task) : undefined}
                >
                  {task.title}
                  {task.primary && <span className="task-seq-badge">Prioridade</span>}
                </Tag>
                <p className="task-seq-detail">{task.detail}</p>
                {task.excerpt && (
                  <p className="task-seq-excerpt">"{task.excerpt}"</p>
                )}
              </div>
              {clickable && <ArrowRight size={14} className="task-seq-arrow" />}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default function AnalysisTaskSequence({
  analysis,
  filename,
  docMeta = {},
  navigate,
  compact = false,
  title,
}) {
  const sequence = useMemo(
    () => buildAnalysisTaskSequence(analysis, filename, docMeta),
    [analysis, filename, docMeta]
  );

  if (!sequence.all.length) return null;

  const primaryAction = sequence.actions.find((a) => a.primary) || sequence.actions[0];

  if (compact) {
    return (
      <div className="task-seq task-seq--compact">
        <p className="task-seq-headline">
          <ListOrdered size={14} />
          {sequence.attention.length > 0
            ? `${sequence.attention.length} ponto(s) de atenção · ${sequence.actions.length} ação(ões)`
            : `${sequence.essential.length} info(s) · ${sequence.actions.length} próximo(s) passo(s)`}
        </p>
        <ol className="task-seq-list task-seq-list--compact">
          {sequence.all.slice(0, 6).map((task) => (
            <li key={task.order} className={`task-seq-item ${STATUS_CLASS[task.status]}`}>
              <span className="task-seq-num">{task.order}</span>
              <span className="task-seq-detail">{task.title}</span>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  return (
    <div className="task-seq card panel-task-sequence">
      <div className="task-seq-header">
        <p className="panel-title" style={{ margin: 0 }}>
          <ListOrdered size={16} />
          {title || `Sequência de tarefas — ${filename}`}
        </p>
        <p className="panel-desc" style={{ marginTop: "6px", fontSize: "12px" }}>
          Informações essenciais e alertas com base na análise atual do documento.
        </p>
      </div>

      <TaskBlock title="Informações essenciais" tasks={sequence.essential} navigate={navigate} showPhaseLabel />
      <TaskBlock title="Pontos de atenção" tasks={sequence.attention} navigate={navigate} showPhaseLabel />
      <TaskBlock title="Próximas ações" tasks={sequence.actions} navigate={navigate} showPhaseLabel />

      {primaryAction && navigate && (
        <button
          type="button"
          className="btn btn-primary btn-sm"
          style={{ marginTop: "12px" }}
          onClick={() => navigateWorkflowStep(navigate, primaryAction)}
        >
          <Sparkles size={14} />
          Iniciar: {primaryAction.title}
          <ArrowRight size={14} />
        </button>
      )}
    </div>
  );
}
