import React from "react";
import { TEXT_STANDARD_IDS, TEXT_STANDARDS } from "../utils/textStandards";

export default function TextStandardSelect({ value = "auto", profile, onChange, disabled, className = "" }) {
  return (
    <select
      className={`text-standards-select text-standards-select--inline ${className}`}
      value={value || "auto"}
      disabled={disabled}
      onChange={(e) => onChange?.(e.target.value)}
      title={`Norma de texto${profile ? ` (${profile})` : ""}`}
    >
      {TEXT_STANDARD_IDS.map((id) => (
        <option key={id} value={id}>
          {TEXT_STANDARDS[id]?.short_label || TEXT_STANDARDS[id]?.label || id}
        </option>
      ))}
    </select>
  );
}
