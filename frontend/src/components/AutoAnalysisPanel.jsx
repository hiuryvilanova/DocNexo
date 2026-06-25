import React, { useMemo, memo } from "react";
import { CheckCircle, Sparkles } from "lucide-react";
import { getDocumentAnalysis } from "../utils/analysisCache";
import AnalysisTaskSequence from "./AnalysisTaskSequence";
import TextModelBadges from "./TextModelBadges";
import EnterpriseSectorBadges from "./EnterpriseSectorBadges";

export default function AutoAnalysisPanel({ filename, navigate, documents = [] }) {
  const analysis = getDocumentAnalysis(filename);
  const docMeta = useMemo(
    () => documents.find((d) => d.filename === filename) || {},
    [documents, filename]
  );

  if (!analysis) return null;

  return (
    <div className="card panel-analysis">
      <div style={{ display: "flex", gap: "12px", alignItems: "flex-start", marginBottom: "14px" }}>
        <CheckCircle size={18} className="text-success" style={{ flexShrink: 0, marginTop: "2px" }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <p className="panel-title" style={{ fontSize: "13px", marginBottom: "4px" }}>
            <Sparkles size={14} className="text-purple" />
            Análise concluída — {filename}
          </p>
          <p className="panel-desc" style={{ fontSize: "12px", margin: 0 }}>
            {analysis.summary}
          </p>
          {analysis.text_models?.models?.length > 0 && (
            <div style={{ marginTop: "8px", display: "flex", flexWrap: "wrap", gap: "6px" }}>
              <TextModelBadges textModels={analysis.text_models} max={4} />
              <EnterpriseSectorBadges enterpriseSectors={analysis.enterprise_sectors} max={3} />
            </div>
          )}
          {(!analysis.text_models?.models?.length && analysis.enterprise_sectors?.sectors?.length > 0) && (
            <div style={{ marginTop: "8px" }}>
              <EnterpriseSectorBadges enterpriseSectors={analysis.enterprise_sectors} max={4} />
            </div>
          )}
        </div>
      </div>

      <AnalysisTaskSequence
        analysis={analysis}
        filename={filename}
        docMeta={{
          ...docMeta,
          text_models: analysis.text_models,
          enterprise_sectors: analysis.enterprise_sectors,
        }}
        navigate={navigate}
      />
    </div>
  );
}

export const AnalysisBadge = memo(function AnalysisBadge({ filename }) {
  const analysis = getDocumentAnalysis(filename);
  if (!analysis) return null;
  return (
    <span className="badge badge-success badge-analyzed">
      <CheckCircle size={10} style={{ marginRight: "3px" }} /> Analisado
    </span>
  );
});
