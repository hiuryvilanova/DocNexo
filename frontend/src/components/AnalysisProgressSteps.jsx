import React from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { ANALYSIS_PIPELINE_STEPS } from "../utils/analysisWorkflow";

/** Checklist exibida por padrão enquanto a análise automática está em andamento. */
export default function AnalysisProgressSteps({ progress = 0, loading = true }) {
  const activeIndex = loading
    ? Math.min(
        ANALYSIS_PIPELINE_STEPS.length - 1,
        Math.floor((progress / 100) * ANALYSIS_PIPELINE_STEPS.length)
      )
    : ANALYSIS_PIPELINE_STEPS.length;

  return (
    <div className="analysis-pipeline">
      <p className="analysis-pipeline-title">Sequência de análise em andamento</p>
      <ol className="analysis-pipeline-list">
        {ANALYSIS_PIPELINE_STEPS.map((step, idx) => {
          const done = !loading || idx < activeIndex;
          const current = loading && idx === activeIndex;
          return (
            <li
              key={step.id}
              className={`analysis-pipeline-item${done ? " analysis-pipeline-item--done" : ""}${current ? " analysis-pipeline-item--current" : ""}`}
            >
              <span className="analysis-pipeline-marker">
                {current ? (
                  <Loader2 size={14} className="analysis-pipeline-spin" />
                ) : done ? (
                  <CheckCircle2 size={14} />
                ) : (
                  idx + 1
                )}
              </span>
              <div>
                <strong>{step.label}</strong>
                <p>{step.detail}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
