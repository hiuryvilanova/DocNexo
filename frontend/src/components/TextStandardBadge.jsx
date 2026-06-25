import React from "react";
import { BookOpen } from "lucide-react";
import { getTextStandardMeta } from "../utils/textStandards";

export default function TextStandardBadge({ textStandard, profile, compliance, compact = false }) {
  const meta = getTextStandardMeta(textStandard, profile);
  if (meta.effectiveId === "none") return null;

  const score = compliance?.score;
  const pending = compliance?.pending;
  const title = [
    meta.label,
    meta.description,
    meta.isSuggested ? "(sugerida pelo perfil)" : "",
    score != null ? `Conformidade: ${score}%` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <span
      className={`badge badge-text-standard${pending ? " badge-text-standard--pending" : ""}${meta.isSuggested ? " badge-text-standard--suggested" : ""}`}
      title={title}
    >
      {!compact && <BookOpen size={10} aria-hidden />}
      {meta.short_label}
      {score != null && <span className="badge-text-standard-score">{score}%</span>}
    </span>
  );
}
