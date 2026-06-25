import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, CheckCircle, X, Sparkles } from "lucide-react";
import { getUploadSession, dismissUploadSession } from "../utils/analysisCache";
import { getProjectWorkflowSteps, describeUploadSession, navigateWorkflowStep } from "../utils/analysisWorkflow";

export default function UploadWorkflowPanel({ documents, navigate, refreshKey = "" }) {
  const [dismissed, setDismissed] = useState(false);
  const session = getUploadSession();

  useEffect(() => {
    setDismissed(false);
  }, [refreshKey]);

  const steps = useMemo(
    () => (session ? getProjectWorkflowSteps(documents, session.filenames) : []),
    [documents, session, refreshKey]
  );

  if (dismissed || !session || steps.length === 0) return null;

  const primary = steps.find((s) => s.primary) || steps[0];
  const headline = describeUploadSession(session.filenames, documents);
  const shortcuts = steps.slice(0, 5);

  return (
    <div className="card panel-workflow">
      <div className="panel-header">
        <div style={{ flex: 1 }}>
          <p className="panel-title">
            <CheckCircle size={18} className="text-success" />
            Próximos passos
          </p>
          <p className="panel-desc">{headline}</p>

          <ul className="workflow-steps-list">
            {shortcuts.map((step) => (
              <li
                key={step.id}
                className={`workflow-step-item ${step.primary ? "workflow-step-item--primary" : ""}`}
              >
                <button
                  type="button"
                  className="workflow-step-link"
                  onClick={() => navigateWorkflowStep(navigate, step)}
                >
                  {step.label}
                </button>
                <span className="workflow-step-desc">{step.description}</span>
              </li>
            ))}
          </ul>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => navigateWorkflowStep(navigate, primary)}
          >
            <Sparkles size={14} />
            {primary.label}
            <ArrowRight size={14} />
          </button>
        </div>

        <button
          type="button"
          className="icon-btn"
          onClick={() => {
            dismissUploadSession();
            setDismissed(true);
          }}
          title="Fechar checklist desta importação"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
