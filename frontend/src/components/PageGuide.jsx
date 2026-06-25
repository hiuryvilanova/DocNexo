import React from "react";
import { Check, Lightbulb, Info } from "lucide-react";

export function InfoBanner({ children, variant = "info", icon: Icon = Info }) {
  const cls = variant === "tip" ? "info-banner info-banner-tip" : variant === "warning" ? "info-banner info-banner-warning" : "info-banner";
  return (
    <div className={cls}>
      <Icon size={16} className="info-banner-icon" />
      <div className="info-banner-text">{children}</div>
    </div>
  );
}

export default function PageGuide({ title = "Como usar", steps = [], activeStep = 0, tip }) {
  return (
    <div className="page-guide card">
      {tip && (
        <InfoBanner variant="tip" icon={Lightbulb}>
          {tip}
        </InfoBanner>
      )}
      {title && <p className="page-guide-title">{title}</p>}
      <div className="guide-steps">
        {steps.map((step, i) => {
          const done = i < activeStep;
          const active = i === activeStep;
          return (
            <div key={i} className={`guide-step ${done ? "done" : ""} ${active ? "active" : ""}`}>
              <span className="guide-step-num">{done ? <Check size={12} /> : i + 1}</span>
              <div className="guide-step-body">
                <strong>{step.label}</strong>
                {step.detail && <span>{step.detail}</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
