"""Passos de progresso agrupados por tema do documento."""

from __future__ import annotations

from typing import Any

import database as db
from utils.document_profiles import PROFILE_META, infer_document_profile
from utils.text_models import detect_text_models, TEXT_MODELS
from utils.enterprise_sectors import detect_enterprise_sectors, ENTERPRISE_SECTORS

# Temas operacionais — linguagem para o time de campo
DOCUMENT_THEMES: list[dict[str, Any]] = [
    {
        "id": "licitacao_exigencia",
        "label": "Licitação — Edital e Termo de Referência",
        "short_label": "Edital / TR",
        "description": "Documentos que definem as exigências do certame.",
        "profiles": ("edital", "termo_referencia"),
        "model_ids": ("edital_licitacao", "termo_referencia"),
        "step_ids": ("received", "analyzed", "norma", "project_default"),
    },
    {
        "id": "proposta",
        "label": "Proposta técnica",
        "short_label": "Proposta",
        "description": "Respostas do proponente ao edital.",
        "profiles": ("proposta",),
        "model_ids": ("proposta_tecnica", "proposta_comercial"),
        "step_ids": ("received", "analyzed", "norma", "edital_linked", "edital_verified", "gaps_mapped"),
    },
    {
        "id": "licenciamento",
        "label": "Licenciamento ambiental (EIA / RIMA)",
        "short_label": "EIA / RIMA",
        "description": "Estudos e relatórios de impacto ambiental.",
        "profiles": ("licenciamento",),
        "model_ids": ("eia_estudo", "rima_relatorio", "eia_rima", "licenciamento_ambiental"),
        "step_ids": ("received", "analyzed", "norma", "edital_linked", "edital_verified", "gaps_mapped"),
    },
    {
        "id": "planos",
        "label": "Planos ambientais (PAE / PRAD / PCA)",
        "short_label": "PAE / PRAD",
        "description": "Planos de emergência, recuperação e contingência.",
        "profiles": ("plano",),
        "model_ids": ("pae_plano_emergencia", "prad_recuperacao", "pca_ambiental"),
        "step_ids": ("received", "analyzed", "norma", "gaps_mapped"),
    },
    {
        "id": "planilha",
        "label": "Planilhas operacionais",
        "short_label": "Planilha",
        "description": "Dados tabulares — incidentes, custos e cenários.",
        "profiles": ("planilha",),
        "model_ids": (),
        "step_ids": ("received", "analyzed", "scenarios"),
    },
    {
        "id": "tecnico",
        "label": "Documentos técnicos gerais",
        "short_label": "Técnico",
        "description": "Relatórios, memoriais e textos sem classificação específica.",
        "profiles": ("texto",),
        "model_ids": ("relatorio_tecnico", "memorial_descritivo", "parecer_tecnico"),
        "step_ids": ("received", "analyzed", "norma", "gaps_mapped"),
    },
]

STEP_CATALOG: dict[str, dict[str, str]] = {
    "received": {
        "label": "Arquivo enviado ao projeto",
        "action_hint": "Faça upload na aba Enviar Arquivos.",
        "action": "upload",
    },
    "analyzed": {
        "label": "Análise automática concluída",
        "action_hint": "Aguarde a análise ou clique em Analisar no documento.",
        "action": "documents",
    },
    "norma": {
        "label": "Norma de formatação definida",
        "action_hint": "Use Configurar normas no painel de formatação.",
        "action": "normas",
    },
    "project_default": {
        "label": "Edital padrão do projeto definido",
        "action_hint": "Marque um edital/TR como padrão no painel de verificação.",
        "action": "edital",
    },
    "edital_linked": {
        "label": "Vinculado ao edital ou TR",
        "action_hint": "Escolha o edital no painel Verificação contra o Edital.",
        "action": "edital",
    },
    "edital_verified": {
        "label": "Verificação contra edital realizada",
        "action_hint": "Clique em Verificar na linha do documento.",
        "action": "edital",
    },
    "gaps_mapped": {
        "label": "Lacunas mapeadas na análise",
        "action_hint": "Revise lacunas no módulo Lacunas ou expanda o documento.",
        "action": "gaps",
    },
    "scenarios": {
        "label": "Cenários de emergência gerados",
        "action_hint": "Abra Análise de Planilhas para explorar cenários.",
        "action": "spreadsheets",
    },
}


def _step_def(step_id: str) -> dict:
    meta = STEP_CATALOG.get(step_id, {})
    return {
        "id": step_id,
        "label": meta.get("label", step_id),
        "action_hint": meta.get("action_hint", ""),
        "action": meta.get("action"),
    }


def _resolve_theme_for_document(
    profile: str,
    text_models: dict | None,
) -> dict:
    primary_model = (text_models or {}).get("primary", {}).get("id")
    for theme in DOCUMENT_THEMES:
        if profile in theme["profiles"]:
            sub = None
            if primary_model and primary_model in TEXT_MODELS:
                sub = TEXT_MODELS[primary_model].get("label")
            return {
                "theme_id": theme["id"],
                "theme_label": theme["label"],
                "theme_short": theme["short_label"],
                "subtheme": sub,
            }
    fallback = DOCUMENT_THEMES[-1]
    return {
        "theme_id": fallback["id"],
        "theme_label": fallback["label"],
        "theme_short": fallback["short_label"],
        "subtheme": None,
    }


def _eval_step(
    step_id: str,
    doc: dict,
    analysis: dict | None,
    project_default_exigencia: str | None,
) -> dict:
    profile = doc.get("profile") or infer_document_profile(doc["filename"], doc.get("mime_type"))
    stored_std = doc.get("text_standard") or "auto"
    compliance = (analysis or {}).get("edital_compliance") or {}
    gaps = (analysis or {}).get("gaps") or []
    spreadsheet = (analysis or {}).get("spreadsheet") or {}

    done = False
    detail = ""

    if step_id == "received":
        done = True
        detail = "Arquivo presente no projeto."
    elif step_id == "analyzed":
        done = analysis is not None
        detail = "Análise disponível." if done else "Aguardando análise."
    elif step_id == "norma":
        done = stored_std not in (None, "", "auto")
        detail = f"Norma: {stored_std}" if done else "Ainda em modo automático."
    elif step_id == "project_default":
        done = project_default_exigencia == doc["filename"]
        detail = "Este arquivo é o edital padrão." if done else "Não é o edital padrão do projeto."
    elif step_id == "edital_linked":
        linked = doc.get("linked_exigencia") or compliance.get("linked_exigencia")
        done = bool(linked) or compliance.get("linked_source") in ("project_default", "auto_detected", "document")
        if compliance.get("needs_edital"):
            done = False
        detail = f"Vinculado a «{linked or compliance.get('linked_exigencia', '—')}»." if done else "Sem edital associado."
    elif step_id == "edital_verified":
        done = bool(compliance.get("annotations")) and not compliance.get("needs_verification")
        if compliance.get("score") is not None:
            detail = f"Conformidade: {compliance['score']}%."
        elif done:
            detail = "Verificação concluída."
        else:
            detail = compliance.get("message") or "Clique em Verificar."
    elif step_id == "gaps_mapped":
        done = analysis is not None and isinstance(gaps, list)
        detail = f"{len(gaps)} lacuna(s) identificada(s)." if done else "Análise de lacunas pendente."
    elif step_id == "scenarios":
        scenarios = spreadsheet.get("scenarios") or []
        done = len(scenarios) > 0
        detail = f"{len(scenarios)} cenário(s)." if done else "Gere cenários na análise de planilha."

    status = "done" if done else "pending"
    if step_id == "gaps_mapped" and done and len(gaps) > 0:
        alta = sum(1 for g in gaps if str(g.get("severidade", "")).lower().startswith("alta"))
        if alta > 0:
            status = "attention"
            detail += f" {alta} de alta severidade."

    return {
        "id": step_id,
        "label": _step_def(step_id)["label"],
        "action_hint": _step_def(step_id)["action_hint"],
        "action": _step_def(step_id).get("action"),
        "status": status,
        "done": done,
        "detail": detail.strip(),
    }


def build_document_theme_steps(
    project_id: int,
    doc: dict,
    analysis: dict | None,
    project_default_exigencia: str | None,
) -> dict:
    profile = doc.get("profile") or infer_document_profile(doc["filename"], doc.get("mime_type"))
    content = ""
    full = db.get_document(project_id, doc["filename"])
    if full:
        content = full.get("text_content") or ""
    text_models = (analysis or {}).get("text_models")
    if not text_models and content:
        text_models = detect_text_models(content, doc["filename"], profile)
    enterprise_sectors = (analysis or {}).get("enterprise_sectors")
    if not enterprise_sectors:
        enterprise_sectors = detect_enterprise_sectors(content, doc["filename"])

    theme_info = _resolve_theme_for_document(profile, text_models)
    theme_cfg = next(t for t in DOCUMENT_THEMES if t["id"] == theme_info["theme_id"])
    steps = [
        _eval_step(sid, doc, analysis, project_default_exigencia)
        for sid in theme_cfg["step_ids"]
    ]
    done_count = sum(1 for s in steps if s["done"])
    sector_primary = (enterprise_sectors or {}).get("primary")

    return {
        "filename": doc["filename"],
        "profile": profile,
        "profile_label": PROFILE_META.get(profile, {}).get("label", profile),
        "theme_id": theme_info["theme_id"],
        "theme_label": theme_info["theme_label"],
        "subtheme": theme_info.get("subtheme"),
        "sector": sector_primary,
        "steps": steps,
        "steps_done": done_count,
        "steps_total": len(steps),
        "progress_pct": round(100 * done_count / len(steps)) if steps else 0,
        "analyzed_at": (analysis or {}).get("analyzed_at"),
    }


def build_theme_progress_summary(project_id: int) -> dict:
    """Agrupa documentos e passos por tema."""
    docs = db.list_documents(project_id)
    project_default = db.get_project_default_exigencia(project_id)
    by_theme: dict[str, dict] = {}

    for theme in DOCUMENT_THEMES:
        by_theme[theme["id"]] = {
            "id": theme["id"],
            "label": theme["label"],
            "short_label": theme["short_label"],
            "description": theme["description"],
            "documents": [],
            "aggregate_steps": [],
            "steps_done": 0,
            "steps_total": 0,
            "progress_pct": 0,
        }

    all_doc_steps: list[dict] = []

    for d in docs:
        analysis = db.get_document_analysis_record(project_id, d["filename"])
        doc_steps = build_document_theme_steps(project_id, d, analysis, project_default)
        all_doc_steps.append(doc_steps)
        bucket = by_theme.get(doc_steps["theme_id"])
        if bucket:
            bucket["documents"].append(doc_steps)

    themes_out = []
    for theme in DOCUMENT_THEMES:
        bucket = by_theme[theme["id"]]
        if not bucket["documents"]:
            continue

        step_ids = theme["step_ids"]
        aggregate = []
        for sid in step_ids:
            step_meta = _step_def(sid)
            docs_with_step = [doc for doc in bucket["documents"] if any(s["id"] == sid for s in doc["steps"])]
            done_docs = sum(
                1 for doc in docs_with_step
                for s in doc["steps"] if s["id"] == sid and s["done"]
            )
            total_docs = len(docs_with_step)
            all_done = total_docs > 0 and done_docs == total_docs
            any_attention = any(
                s["status"] == "attention"
                for doc in bucket["documents"]
                for s in doc["steps"] if s["id"] == sid
            )
            status = "done" if all_done else ("attention" if any_attention else "pending")
            aggregate.append({
                "id": sid,
                "label": step_meta["label"],
                "action_hint": step_meta["action_hint"],
                "status": status,
                "done_count": done_docs,
                "total_count": total_docs,
                "detail": f"{done_docs}/{total_docs} documento(s)" if total_docs else "—",
            })

        total_steps = len(step_ids) * len(bucket["documents"])
        done_steps = sum(doc["steps_done"] for doc in bucket["documents"])
        bucket["aggregate_steps"] = aggregate
        bucket["steps_done"] = done_steps
        bucket["steps_total"] = total_steps
        bucket["progress_pct"] = round(100 * done_steps / total_steps) if total_steps else 0
        bucket["document_count"] = len(bucket["documents"])
        themes_out.append(bucket)

    return {
        "themes": themes_out,
        "documents": all_doc_steps,
        "total_themes": len(themes_out),
        "total_documents": len(all_doc_steps),
    }
