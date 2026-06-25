import React from "react";
import { AlertTriangle, FileWarning } from "lucide-react";
import { revisionSummary } from "../utils/revisionMarks";

const TYPE_LABELS = {
  contradiction: "Contradição",
  evidence: "Evidência fraca",
  gap: "Lacuna",
  audit: "Auditoria",
};

export default function RevisionNoticePanel({ marks = [], compact = false }) {
  const summary = revisionSummary(marks);
  if (!summary) return null;

  return (
    <div className={`revision-notice-panel${summary.alta > 0 ? " revision-notice-panel--alert" : ""}`}>
      <div className="revision-notice-header">
        <FileWarning size={16} />
        <span>{summary.message}</span>
      </div>
      {!compact && (
        <ul className="revision-notice-list">
          {marks.map((m, i) => (
            <li key={`${m.text}-${i}`} className={`revision-notice-item revision-notice-item--${m.severity}`}>
              <AlertTriangle size={12} />
              <div>
                <strong className="revision-notice-phrase">"{m.text.length > 60 ? `${m.text.slice(0, 60)}…` : m.text}"</strong>
                <span className="revision-notice-meta">
                  {TYPE_LABELS[m.type] || "Revisão"} · {m.severity === "alta" ? "Alta" : "Média"}
                </span>
                <p className="revision-notice-reason">{m.reason}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
