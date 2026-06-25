import React from "react";
import { CheckCircle, Clock } from "lucide-react";
import { formatDuration } from "../utils/formatDuration";

export default function OperationProgress({
  loading = false,
  elapsedMs = null,
  remainingMs = 0,
  elapsedSoFar = 0,
  progress = 0,
  message = "Processando...",
  onDismiss,
  variant = "block",
  labelDone = "Levou",
}) {
  if (!loading && elapsedMs == null) return null;

  if (loading) {
    const etaText =
      remainingMs > 800
        ? `Aproximadamente ${formatDuration(remainingMs)} restantes`
        : "Finalizando…";

    if (variant === "compact") {
      return (
        <div className="operation-progress operation-progress--compact operation-progress--loading">
          <div className="loading-spinner operation-progress-spinner--sm" />
          <div className="operation-progress-compact-body">
            <span className="operation-progress-compact-msg">{message}</span>
            <span className="operation-progress-meta">
              {etaText} · {formatDuration(elapsedSoFar)} decorridos
            </span>
            <div className="operation-progress-bar" aria-hidden>
              <div className="operation-progress-bar-fill" style={{ width: `${progress}%` }} />
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="operation-progress operation-progress--block operation-progress--loading">
        <div className="loading-spinner" />
        <p className="loading-message">{message}</p>
        <div className="operation-progress-bar" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <div className="operation-progress-bar-fill" style={{ width: `${progress}%` }} />
        </div>
        <p className="operation-progress-eta">{etaText}</p>
        <p className="operation-progress-elapsed-so-far">
          <Clock size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />
          {formatDuration(elapsedSoFar)} decorridos
        </p>
      </div>
    );
  }

  return (
    <div className={`operation-progress operation-progress--done operation-progress--${variant}`}>
      <CheckCircle size={variant === "compact" ? 15 : 18} className="operation-progress-done-icon" />
      <span>
        {labelDone} <strong>{formatDuration(elapsedMs)}</strong>
      </span>
      {onDismiss && (
        <button type="button" className="operation-progress-dismiss" onClick={onDismiss} aria-label="Fechar">
          ×
        </button>
      )}
    </div>
  );
}
