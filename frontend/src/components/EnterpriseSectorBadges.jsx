import React from "react";
import { Building2 } from "lucide-react";
import { categoryTone, sectorList } from "../utils/enterpriseSectors";

export default function EnterpriseSectorBadges({ enterpriseSectors, max = 3, compact = false }) {
  const sectors = sectorList(enterpriseSectors, max);
  if (!sectors.length) return null;

  return (
    <span className="enterprise-sector-badges" title="Tipo de empreendimento identificado no documento">
      {!compact && <Building2 size={10} aria-hidden className="enterprise-sector-badges-icon" />}
      {sectors.map((s) => (
        <span
          key={s.id}
          className={`badge badge-enterprise-sector badge-enterprise-sector--${categoryTone(s.category)}`}
          title={[s.label, s.description, s.signals?.join(" · "), `${s.confidence}%`].filter(Boolean).join(" — ")}
        >
          {s.short_label || s.label}
          <span className="badge-enterprise-sector-conf">{s.confidence}%</span>
        </span>
      ))}
    </span>
  );
}

export function EnterpriseSectorDetailList({ enterpriseSectors }) {
  const sectors = enterpriseSectors?.sectors || [];
  if (!sectors.length) {
    return (
      <p className="enterprise-sectors-empty-detail">
        Nenhum tipo de empreendimento identificado — use termos do setor no texto ou no nome do arquivo.
      </p>
    );
  }

  return (
    <div className="enterprise-sectors-detail">
      <p className="enterprise-sectors-detail-title">Tipo de empreendimento</p>
      <ul className="enterprise-sectors-detail-list">
        {sectors.map((s) => (
          <li key={s.id} className="enterprise-sectors-detail-item">
            <div className="enterprise-sectors-detail-head">
              <span className={`badge badge-enterprise-sector badge-enterprise-sector--${categoryTone(s.category)}`}>
                {s.category}
              </span>
              <strong>{s.label}</strong>
              <span className="enterprise-sectors-detail-conf">{s.confidence}%</span>
            </div>
            <p className="enterprise-sectors-detail-desc">{s.description}</p>
            {s.eia_focus?.length > 0 && (
              <p className="enterprise-sectors-eia-focus">
                <strong>Focos EIA/RIMA:</strong> {s.eia_focus.join(" · ")}
              </p>
            )}
            {s.signals?.length > 0 && (
              <ul className="enterprise-sectors-signals">
                {s.signals.map((sig) => (
                  <li key={sig}>{sig}</li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function EnterpriseSectorCatalog() {
  const catalog = [
    { group: "Transporte", items: ["Rodovia", "Ferrovias", "Pontes", "Aeroportos", "Portos"] },
    { group: "Energia", items: ["UHE", "PCH", "Termoelétricas", "UFV", "LT/SE"] },
    { group: "Outros", items: ["Datacenter", "Componente Indígena"] },
  ];

  return (
    <div className="enterprise-sectors-catalog">
      <p className="enterprise-sectors-catalog-title">Setores reconhecidos automaticamente</p>
      <div className="enterprise-sectors-catalog-grid">
        {catalog.map((g) => (
          <div key={g.group} className="enterprise-sectors-catalog-group">
            <span className="enterprise-sectors-catalog-group-label">{g.group}</span>
            <span className="enterprise-sectors-catalog-items">{g.items.join(" · ")}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
