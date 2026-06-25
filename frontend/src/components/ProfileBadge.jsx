import React, { memo, useMemo } from "react";
import { CheckCircle, AlertCircle } from "lucide-react";
import { getDocumentAnalysis } from "../utils/analysisCache";
import {
  inferDocumentProfile,
  certifyProfile,
  getProfileLabel,
  PROFILE_META,
} from "../utils/documentProfiles";

export default memo(function ProfileBadge({ filename, mimeType = "", showCert = true, compact = false }) {
  const profile = inferDocumentProfile(filename, mimeType);
  const meta = PROFILE_META[profile] || PROFILE_META.texto;
  const analysis = getDocumentAnalysis(filename);
  const cert = showCert && analysis ? certifyProfile(profile, analysis) : null;

  return (
    <span
      className={`doc-profile-badge ${meta.badgeClass}${cert ? (cert.certified ? " doc-profile-badge--cert" : " doc-profile-badge--pending") : ""}`}
      title={
        cert
          ? cert.certified
            ? `${meta.label} certificado — todos os requisitos atendidos`
            : `${meta.label} — análise incompleta para este perfil`
          : meta.description
      }
    >
      {meta.label}
      {cert && !compact && (
        cert.certified ? (
          <CheckCircle size={11} className="doc-profile-cert-icon" aria-label="Certificado" />
        ) : (
          <AlertCircle size={11} className="doc-profile-cert-icon doc-profile-cert-icon--warn" aria-label="Pendente" />
        )
      )}
    </span>
  );
});

export const ProfileCertSummary = memo(function ProfileCertSummary({ documents = [] }) {
  const groups = useMemo(() => {
    const g = {};
    documents.forEach((doc) => {
      const profile = inferDocumentProfile(doc.filename, doc.mime_type);
      if (!g[profile]) g[profile] = { total: 0, certified: 0, label: getProfileLabel(profile) };
      g[profile].total += 1;
      const analysis = getDocumentAnalysis(doc.filename);
      if (analysis && certifyProfile(profile, analysis).certified) {
        g[profile].certified += 1;
      }
    });
    return g;
  }, [documents]);

  const entries = Object.entries(groups);
  if (!entries.length) return null;

  const allOk = entries.every(([, g]) => g.certified === g.total);

  return (
    <div className={`profile-cert-summary${allOk ? " profile-cert-summary--ok" : ""}`}>
      <span className="profile-cert-summary-title">
        {allOk ? "Todos os perfis certificados" : "Certificação por perfil"}
      </span>
      <div className="profile-cert-summary-grid">
        {entries.map(([profile, g]) => (
          <span key={profile} className={`profile-cert-chip ${g.certified === g.total ? "profile-cert-chip--ok" : ""}`}>
            {g.label}: {g.certified}/{g.total}
          </span>
        ))}
      </div>
    </div>
  );
});
