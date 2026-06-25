import React, { useMemo } from "react";
import { buildHighlightSegments } from "../utils/revisionMarks";

export default function HighlightedDocumentText({ text, marks = [], className = "" }) {
  const segments = useMemo(() => buildHighlightSegments(text, marks), [text, marks]);

  return (
    <div className={`highlighted-document-text ${className}`.trim()}>
      {segments.map((seg, i) =>
        seg.mark ? (
          <mark
            key={i}
            className={`revision-mark revision-mark--${seg.mark.type === "edital" ? "edital" : (seg.mark.severity || "media")}`}
            title={seg.mark.reason}
            data-revision-type={seg.mark.type}
          >
            {seg.text}
          </mark>
        ) : (
          <span key={i}>{seg.text}</span>
        )
      )}
    </div>
  );
}
