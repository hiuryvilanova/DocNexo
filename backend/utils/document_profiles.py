"""Perfis de documento e regras de certificação da análise automática."""

from __future__ import annotations

import re
from typing import Any, Optional

PROFILE_IDS = ("edital", "termo_referencia", "proposta", "planilha", "plano", "licenciamento", "texto")

PROFILE_META: dict[str, dict[str, Any]] = {
    "edital": {
        "label": "Edital",
        "description": "Edital de licitação — regras, prazos e condições do certame (Lei 14.133).",
        "workflows": ["matrix", "chat", "research"],
    },
    "termo_referencia": {
        "label": "Termo de Referência",
        "description": "TR — documento com objeto, escopo, especificações e critérios da contratação.",
        "workflows": ["matrix", "chat", "research"],
    },
    "proposta": {
        "label": "Proposta técnica",
        "description": "Proposta ou relatório do proponente — alvo de auditoria, lacunas e preditiva.",
        "workflows": ["auditor", "gaps", "writer", "predictive", "compare", "matrix"],
    },
    "planilha": {
        "label": "Planilha operacional",
        "description": "Dados tabulares (incidentes, custos) — cenários de emergência e PAE.",
        "workflows": ["spreadsheets", "writer"],
    },
    "plano": {
        "label": "Plano técnico",
        "description": "PAE, PRAD, PCA ou plano ambiental específico.",
        "workflows": ["auditor", "gaps", "writer", "chat"],
    },
    "licenciamento": {
        "label": "Licenciamento ambiental",
        "description": "EIA e RIMA — estudo e relatório de impacto para obras com potencial de significativa degradação.",
        "workflows": ["auditor", "gaps", "writer", "chat", "research"],
    },
    "texto": {
        "label": "Documento técnico",
        "description": "Texto genérico sem classificação específica pelo nome.",
        "workflows": ["chat", "auditor"],
    },
}


def infer_document_profile(filename: str, mime_type: Optional[str] = None) -> str:
    """Infere o perfil do arquivo pelo nome e tipo MIME."""
    name = (filename or "").lower()
    mime = (mime_type or "").lower()

    if (
        "sheet" in mime
        or "csv" in mime
        or "excel" in mime
        or "spreadsheet" in mime
        or name.endswith((".csv", ".xlsx", ".xls"))
    ):
        return "planilha"

    if re.search(
        r"termo[_\s\-]?de[_\s\-]?refer|termo[_\s\-]?referencia|termo[_\s\-]?referência"
        r"|referencia[_\s\-]?tecnica|referência[_\s\-]?t[eé]cnica"
        r"|\btr\b|tr[_\s\-\.]|^tr[\._\s\-]",
        name,
    ):
        return "termo_referencia"

    if re.search(r"edital|licita|preg[aã]o|concorr[eê]ncia|dispensa|inexigibilidade", name):
        return "edital"

    if re.search(r"proposta|tecnica|técnica|revisad", name):
        return "proposta"

    if re.search(r"eia|rima|licenciamento|impacto.?ambiental|estudo.?impacto", name):
        return "licenciamento"

    if re.search(r"pae|emergencia|emergência|prad|pca", name):
        return "plano"

    return "texto"


def _check(name: str, ok: bool, message: str) -> dict:
    return {"name": name, "ok": ok, "message": message}


def certify_profile(profile: str, analysis: Optional[dict]) -> dict:
    """
    Valida se a análise automática atende aos requisitos do perfil.
    Retorna certified=True somente quando todos os checks passam.
    """
    if profile not in PROFILE_META:
        return {
            "profile": profile,
            "certified": False,
            "checks": [_check("perfil", False, f"Perfil desconhecido: {profile}")],
        }

    if not analysis:
        return {
            "profile": profile,
            "label": PROFILE_META[profile]["label"],
            "certified": False,
            "checks": [_check("análise", False, "Documento ainda não analisado.")],
        }

    checks: list[dict] = []

    if profile == "planilha":
        checks.append(
            _check(
                "tipo planilha",
                analysis.get("doc_type") == "spreadsheet",
                "doc_type deve ser spreadsheet",
            )
        )
        sheet = analysis.get("spreadsheet") or {}
        rows = sheet.get("rows") or []
        scenarios = sheet.get("scenarios") or []
        checks.append(
            _check("dados tabulares", len(rows) > 0, f"{len(rows)} linha(s) na grade")
        )
        checks.append(
            _check("cenários PAE", len(scenarios) > 0, f"{len(scenarios)} cenário(s) gerado(s)")
        )
        writing = analysis.get("writing_suggestions") or []
        checks.append(
            _check(
                "sugestões de redação",
                len(writing) > 0,
                f"{len(writing)} sugestão(ões) para o PAE",
            )
        )

    elif profile == "edital":
        checks.append(
            _check("documento de texto", analysis.get("doc_type") == "text", "texto extraído")
        )
        audit = analysis.get("audit") or ""
        checks.append(
            _check("auditoria", len(str(audit).strip()) > 50, "parecer de auditoria disponível")
        )
        checks.append(
            _check("resumo", bool(analysis.get("summary")), "resumo da análise gerado")
        )

    elif profile == "termo_referencia":
        checks.append(
            _check("documento de texto", analysis.get("doc_type") == "text", "texto extraído")
        )
        checks.append(
            _check("auditoria", len(str(analysis.get("audit") or "").strip()) > 50, "parecer disponível")
        )
        checks.append(
            _check("resumo", bool(analysis.get("summary")), "resumo da análise gerado")
        )
        tm = analysis.get("text_models") or {}
        tr_hit = any(
            m.get("id") in ("termo_referencia", "edital_licitacao")
            for m in (tm.get("models") or [])
        )
        checks.append(
            _check(
                "modelo TR/licitação",
                tr_hit or tm.get("primary"),
                "tipo de documento exigente identificado no conteúdo",
            )
        )

    elif profile == "proposta":
        checks.append(
            _check("documento de texto", analysis.get("doc_type") == "text", "texto extraído")
        )
        gaps = analysis.get("gaps")
        checks.append(
            _check("lacunas", isinstance(gaps, list), f"{len(gaps or [])} lacuna(s) mapeada(s)")
        )
        pred = analysis.get("predictive") or {}
        checks.append(
            _check(
                "análise preditiva",
                pred.get("win_probability") is not None,
                f"probabilidade: {pred.get('win_probability', '—')}%",
            )
        )
        checks.append(
            _check(
                "auditoria",
                len(str(analysis.get("audit") or "").strip()) > 50,
                "parecer de auditoria disponível",
            )
        )
        writing = analysis.get("writing_suggestions") or []
        checks.append(
            _check(
                "sugestões de redação",
                len(writing) > 0,
                f"{len(writing)} sugestão(ões) de correção",
            )
        )

    elif profile == "plano":
        checks.append(
            _check("documento de texto", analysis.get("doc_type") == "text", "texto extraído")
        )
        checks.append(
            _check(
                "auditoria",
                len(str(analysis.get("audit") or "").strip()) > 50,
                "parecer de auditoria disponível",
            )
        )
        gaps = analysis.get("gaps")
        checks.append(
            _check("lacunas", isinstance(gaps, list), f"{len(gaps or [])} lacuna(s)")
        )

    elif profile == "licenciamento":
        checks.append(
            _check("documento de texto", analysis.get("doc_type") == "text", "texto extraído")
        )
        checks.append(
            _check("auditoria", len(str(analysis.get("audit") or "").strip()) > 50, "parecer disponível")
        )
        gaps = analysis.get("gaps")
        checks.append(
            _check("lacunas ambientais", isinstance(gaps, list), f"{len(gaps or [])} lacuna(s) mapeada(s)")
        )
        tm = analysis.get("text_models") or {}
        models = tm.get("models") or []
        eia_ids = {"eia_estudo", "rima_relatorio", "eia_rima", "licenciamento_ambiental"}
        has_eia = any(m.get("id") in eia_ids for m in models)
        checks.append(
            _check(
                "tipo EIA/RIMA identificado",
                has_eia or tm.get("primary"),
                "modelo de licenciamento detectado no conteúdo",
            )
        )
        checks.append(
            _check("resumo", bool(analysis.get("summary")), "resumo da análise gerado")
        )

    else:  # texto
        checks.append(
            _check("documento de texto", analysis.get("doc_type") == "text", "texto extraído")
        )
        checks.append(
            _check("resumo", bool(analysis.get("summary")), "resumo da análise")
        )
        checks.append(
            _check(
                "auditoria ou lacunas",
                bool(analysis.get("audit")) or isinstance(analysis.get("gaps"), list),
                "pelo menos auditoria ou lacunas",
            )
        )

    certified = all(c["ok"] for c in checks)
    return {
        "profile": profile,
        "label": PROFILE_META[profile]["label"],
        "certified": certified,
        "checks": checks,
    }


def certify_project_documents(documents: list[dict], analyses_by_filename: dict[str, dict]) -> dict:
    """Certifica todos os documentos do projeto agrupados por perfil."""
    items = []
    by_profile: dict[str, list] = {p: [] for p in PROFILE_IDS}

    for doc in documents:
        filename = doc["filename"]
        profile = infer_document_profile(filename, doc.get("mime_type"))
        analysis = analyses_by_filename.get(filename)
        cert = certify_profile(profile, analysis)
        entry = {
            "filename": filename,
            "profile": profile,
            "label": PROFILE_META[profile]["label"],
            **cert,
        }
        items.append(entry)
        by_profile[profile].append(entry)

    profile_summary = []
    for pid in PROFILE_IDS:
        group = by_profile[pid]
        if not group:
            continue
        certified_count = sum(1 for g in group if g["certified"])
        profile_summary.append({
            "profile": pid,
            "label": PROFILE_META[pid]["label"],
            "description": PROFILE_META[pid]["description"],
            "workflows": PROFILE_META[pid]["workflows"],
            "document_count": len(group),
            "certified_count": certified_count,
            "all_certified": certified_count == len(group),
            "documents": group,
        })

    all_certified = all(i["certified"] for i in items) if items else False

    return {
        "all_certified": all_certified,
        "total_documents": len(items),
        "certified_documents": sum(1 for i in items if i["certified"]),
        "profiles": profile_summary,
        "documents": items,
    }
