"""Conformidade de documentos com edital/TR de referência."""

from __future__ import annotations

import hashlib

import database as db
from services.reference_standards import build_reference_prompt_block
from utils.analyzer import generate_compliance_matrix
from utils.document_profiles import PROFILE_META, infer_document_profile
from utils.text_standards import build_text_standard_prompt_block

EXIGENCIA_PROFILES = frozenset({"edital", "termo_referencia"})
COMPARE_PROFILES = frozenset({"proposta", "plano", "licenciamento", "texto"})
SKIP_PROFILES = frozenset({"planilha", "edital", "termo_referencia"})


def list_exigencia_documents(project_id: int) -> list[dict]:
    docs = db.list_documents(project_id)
    return [
        d for d in docs
        if infer_document_profile(d["filename"], d.get("mime_type")) in EXIGENCIA_PROFILES
    ]


def _content_fingerprint(doc_text: str, exigencia_text: str, linked: str) -> str:
    raw = f"{linked}|{len(doc_text)}|{doc_text[:800]}|{len(exigencia_text)}|{exigencia_text[:800]}"
    return hashlib.sha256(raw.encode("utf-8", errors="ignore")).hexdigest()[:16]


def _normalize_status(value: str | None) -> str:
    raw = (value or "").strip().lower()
    if raw in ("sim", "s", "yes", "atendido"):
        return "sim"
    if "parcial" in raw:
        return "parcial"
    if raw in ("não", "nao", "n", "no"):
        return "nao"
    return "indefinido"


def _status_to_type(status: str) -> str:
    if status == "sim":
        return "ok"
    if status == "parcial":
        return "partial"
    if status == "nao":
        return "non_compliant"
    return "unknown"


def build_annotations_from_matrix(items: list[dict]) -> list[dict]:
    annotations = []
    for item in items or []:
        status = _normalize_status(item.get("atendido"))
        ann_type = _status_to_type(status)
        nota_parts = []
        if ann_type in ("partial", "non_compliant"):
            if item.get("evidencia"):
                nota_parts.append(f"Evidência: {item['evidencia']}")
            if item.get("risco"):
                nota_parts.append(f"Risco: {item['risco']}")
            if item.get("sugestao"):
                nota_parts.append(f"Correção sugerida: {item['sugestao']}")
        elif ann_type == "ok" and item.get("sugestao") and item["sugestao"].lower() not in ("nenhuma", "nenhum", "—", "-"):
            nota_parts.append(item["sugestao"])

        annotations.append({
            "exigencia": item.get("exigencia") or "Exigência",
            "status": status,
            "type": ann_type,
            "local": item.get("local"),
            "evidencia": item.get("evidencia"),
            "risco": item.get("risco"),
            "nota": " ".join(nota_parts) if nota_parts else None,
            "sugestao": item.get("sugestao"),
        })
    return annotations


def _score_from_annotations(annotations: list[dict]) -> int | None:
    if not annotations:
        return None
    weights = {"ok": 100, "partial": 50, "non_compliant": 0, "unknown": 0}
    total = sum(weights.get(a["type"], 0) for a in annotations)
    return round(total / len(annotations))


def _pick_auto_exigencia(exigencias: list[dict], doc_profile: str) -> dict | None:
    if not exigencias:
        return None
    edital = next(
        (e for e in exigencias if infer_document_profile(e["filename"], e.get("mime_type")) == "edital"),
        None,
    )
    tr = next(
        (e for e in exigencias if infer_document_profile(e["filename"], e.get("mime_type")) == "termo_referencia"),
        None,
    )
    if doc_profile == "proposta" and tr:
        return tr
    return edital or tr or exigencias[0]


def resolve_linked_exigencia(
    project_id: int,
    filename: str,
    profile: str | None = None,
    stored_linked: str | None = None,
) -> dict:
    """Resolve qual edital/TR usar para comparar este documento."""
    profile = profile or infer_document_profile(filename)
    if profile in EXIGENCIA_PROFILES:
        return {
            "filename": None,
            "profile": None,
            "label": None,
            "source": None,
            "needs_association": False,
            "needs_confirmation": False,
            "is_exigencia_document": True,
        }

    exigencias = list_exigencia_documents(project_id)
    project_default = db.get_project_default_exigencia(project_id)
    if project_default and not any(e["filename"] == project_default for e in exigencias):
        db.set_project_default_exigencia(project_id, None)
        project_default = None

    if stored_linked and not any(e["filename"] == stored_linked for e in exigencias):
        db.set_document_linked_exigencia(project_id, filename, None)
        stored_linked = None

    chosen = None
    source = None

    if stored_linked:
        chosen = next((e for e in exigencias if e["filename"] == stored_linked), None)
        if chosen:
            source = "document"
    if not chosen and project_default:
        chosen = next((e for e in exigencias if e["filename"] == project_default), None)
        if chosen:
            source = "project_default"
    if not chosen and exigencias:
        chosen = _pick_auto_exigencia(exigencias, profile)
        source = "auto_detected"

    if chosen:
        prof = infer_document_profile(chosen["filename"], chosen.get("mime_type"))
        needs_confirmation = source == "auto_detected" and not stored_linked and not project_default
        return {
            "filename": chosen["filename"],
            "profile": prof,
            "label": PROFILE_META.get(prof, {}).get("label", prof),
            "source": source,
            "needs_association": False,
            "needs_confirmation": needs_confirmation,
            "is_exigencia_document": False,
        }

    return {
        "filename": None,
        "profile": None,
        "label": None,
        "source": None,
        "needs_association": profile in COMPARE_PROFILES,
        "needs_confirmation": False,
        "is_exigencia_document": False,
    }


def build_compliance_status(
    project_id: int,
    filename: str,
    profile: str | None = None,
    stored_linked: str | None = None,
    matrix_items: list[dict] | None = None,
    analysis: dict | None = None,
    doc_text: str | None = None,
    exigencia_text: str | None = None,
) -> dict:
    """Monta status de conformidade com edital para um documento."""
    profile = profile or infer_document_profile(filename)
    linked = resolve_linked_exigencia(project_id, filename, profile, stored_linked)

    base = {
        "filename": filename,
        "profile": profile,
        "profile_label": PROFILE_META.get(profile, {}).get("label", profile),
    }

    if profile in EXIGENCIA_PROFILES:
        return {
            **base,
            "is_exigencia_document": True,
            "needs_edital": False,
            "needs_association": False,
            "needs_confirmation": False,
            "needs_verification": False,
            "linked_exigencia": None,
            "linked_label": None,
            "score": None,
            "annotations": [],
            "partial_count": 0,
            "non_compliant_count": 0,
            "ok_count": 0,
            "message": "Este arquivo é o edital ou termo de referência — define as exigências do projeto.",
            "matrix_items": [],
        }

    if not linked.get("filename"):
        return {
            **base,
            "is_exigencia_document": False,
            "needs_edital": True,
            "needs_association": True,
            "needs_confirmation": False,
            "needs_verification": False,
            "linked_exigencia": None,
            "linked_label": None,
            "score": None,
            "annotations": [],
            "partial_count": 0,
            "non_compliant_count": 0,
            "ok_count": 0,
            "message": "Envie o Edital ou Termo de Referência e associe a este documento para ver o que falta.",
            "matrix_items": [],
        }

    fingerprint = None
    if doc_text is not None and exigencia_text is not None:
        fingerprint = _content_fingerprint(doc_text, exigencia_text, linked["filename"])

    if analysis and analysis.get("edital_compliance"):
        cached = analysis["edital_compliance"]
        if (
            cached.get("linked_exigencia") == linked.get("filename")
            and cached.get("content_fingerprint") == fingerprint
            and (cached.get("annotations") or not matrix_items)
        ):
            return cached

    items = matrix_items or []
    annotations = build_annotations_from_matrix(items)
    missing = [a for a in annotations if a["type"] == "non_compliant"]
    partial = [a for a in annotations if a["type"] == "partial"]
    ok = [a for a in annotations if a["type"] == "ok"]
    score = _score_from_annotations(annotations)
    needs_verification = not annotations and bool(linked.get("filename"))

    if needs_verification:
        message = (
            f"Vinculado a «{linked['filename']}». Clique em Verificar para ver o que está "
            "de acordo e o que falta."
        )
    elif missing:
        message = (
            f"{len(missing)} exigência(s) não atendida(s) e {len(partial)} parcial(is) "
            f"em relação a «{linked['filename']}»."
        )
    elif partial:
        message = f"{len(partial)} exigência(s) parcialmente atendida(s) — revise as anotações abaixo."
    else:
        message = f"Documento alinhado às exigências de «{linked['filename']}»."

    if linked.get("needs_confirmation"):
        message += " (Edital detectado automaticamente — confirme no seletor se estiver correto.)"

    return {
        **base,
        "is_exigencia_document": False,
        "needs_edital": False,
        "needs_association": False,
        "needs_confirmation": linked.get("needs_confirmation", False),
        "needs_verification": needs_verification,
        "linked_exigencia": linked["filename"],
        "linked_profile": linked.get("profile"),
        "linked_label": linked.get("label"),
        "linked_source": linked.get("source"),
        "content_fingerprint": fingerprint,
        "score": score,
        "annotations": annotations,
        "partial_count": len(partial),
        "non_compliant_count": len(missing),
        "ok_count": len(ok),
        "message": message,
        "matrix_items": items[:20],
    }


async def compute_edital_compliance(
    project_id: int,
    filename: str,
    settings: dict | None = None,
) -> dict:
    """Executa cruzamento edital × documento e retorna anotações."""
    doc = db.get_document(project_id, filename)
    if not doc:
        raise ValueError(f"Documento '{filename}' não encontrado.")

    profile = infer_document_profile(filename, doc.get("mime_type"))
    if profile in SKIP_PROFILES and profile not in COMPARE_PROFILES:
        if profile in EXIGENCIA_PROFILES:
            return build_compliance_status(project_id, filename, profile, doc.get("linked_exigencia"))
        return build_compliance_status(project_id, filename, profile, doc.get("linked_exigencia"))

    stored_linked = doc.get("linked_exigencia")
    linked = resolve_linked_exigencia(project_id, filename, profile, stored_linked)

    if not linked.get("filename"):
        return build_compliance_status(project_id, filename, profile, stored_linked)

    exigencia_doc = db.get_document(project_id, linked["filename"])
    if not exigencia_doc or not (exigencia_doc.get("text_content") or "").strip():
        status = build_compliance_status(project_id, filename, profile, stored_linked)
        status["message"] = f"«{linked['filename']}» não tem texto legível — reenvie o arquivo."
        return status

    doc_text = (doc.get("text_content") or "").strip()
    if not doc_text:
        status = build_compliance_status(project_id, filename, profile, stored_linked)
        status["message"] = "Este documento não tem texto extraído — não é possível verificar o edital."
        return status

    exigencia_text = exigencia_doc["text_content"].strip()
    ref_block = build_reference_prompt_block(project_id, profile=profile)
    std_block = build_text_standard_prompt_block(
        doc.get("text_standard") or "auto",
        profile,
    )
    reference_context = "\n".join(p for p in [std_block, ref_block] if p)

    matrix_items = await generate_compliance_matrix(
        exigencia_text,
        doc_text,
        settings or {},
        reference_context=reference_context,
    )
    return build_compliance_status(
        project_id,
        filename,
        profile,
        stored_linked,
        matrix_items=matrix_items,
        doc_text=doc_text,
        exigencia_text=exigencia_text,
    )


async def attach_edital_compliance_to_analysis(
    project_id: int,
    filename: str,
    analysis: dict,
    settings: dict | None = None,
) -> dict:
    """Anexa bloco edital_compliance ao resultado da análise."""
    profile = analysis.get("profile") or infer_document_profile(filename)
    if profile == "planilha":
        return analysis

    compliance = await compute_edital_compliance(project_id, filename, settings)
    analysis["edital_compliance"] = compliance

    if compliance.get("needs_edital"):
        analysis.setdefault("summary", "")
        analysis["summary"] += " Envie e associe o Edital/TR para verificar exigências."
    elif compliance.get("non_compliant_count", 0) > 0:
        n = compliance["non_compliant_count"]
        p = compliance.get("partial_count", 0)
        analysis.setdefault("summary", "")
        analysis["summary"] += f" Edital: {n} não atendida(s), {p} parcial(is)."

    return analysis


def compliance_summary_for_project(project_id: int) -> dict:
    """Resumo de conformidade edital para documentos comparáveis do projeto."""
    docs = db.list_documents(project_id)
    exigencias = list_exigencia_documents(project_id)
    project_default = db.get_project_default_exigencia(project_id)
    if project_default and not any(e["filename"] == project_default for e in exigencias):
        project_default = None

    items = []
    for d in docs:
        profile = d.get("profile") or infer_document_profile(d["filename"], d.get("mime_type"))
        if profile in SKIP_PROFILES:
            continue
        analysis = db.get_document_analysis_record(project_id, d["filename"])
        if analysis and analysis.get("edital_compliance"):
            status = analysis["edital_compliance"]
        else:
            status = build_compliance_status(
                project_id,
                d["filename"],
                profile,
                d.get("linked_exigencia"),
            )
        items.append(status)

    needs_edital = sum(1 for i in items if i.get("needs_edital"))
    needs_confirmation = sum(1 for i in items if i.get("needs_confirmation"))
    needs_verification = sum(1 for i in items if i.get("needs_verification"))
    with_issues = sum(1 for i in items if (i.get("non_compliant_count") or 0) > 0)

    return {
        "items": items,
        "total": len(items),
        "exigencia_documents": [
            {
                "filename": e["filename"],
                "profile": infer_document_profile(e["filename"], e.get("mime_type")),
                "label": PROFILE_META.get(
                    infer_document_profile(e["filename"], e.get("mime_type")), {}
                ).get("label"),
                "is_project_default": e["filename"] == project_default,
            }
            for e in exigencias
        ],
        "project_default_exigencia": project_default,
        "needs_edital_count": needs_edital,
        "needs_association_count": needs_edital,
        "needs_confirmation_count": needs_confirmation,
        "needs_verification_count": needs_verification,
        "documents_with_issues": with_issues,
        "has_exigencia": len(exigencias) > 0,
    }


def cleanup_after_exigencia_deleted(project_id: int, deleted_filename: str) -> dict:
    """Limpa referências órfãs quando um edital/TR é removido."""
    cleared_default = False
    cleared_links: list[str] = []

    if db.get_project_default_exigencia(project_id) == deleted_filename:
        db.set_project_default_exigencia(project_id, None)
        cleared_default = True

    for d in db.list_documents(project_id):
        if d.get("linked_exigencia") == deleted_filename:
            db.set_document_linked_exigencia(project_id, d["filename"], None)
            cleared_links.append(d["filename"])

    return {"cleared_default": cleared_default, "cleared_links": cleared_links}


def list_batch_edital_targets(project_id: int) -> list[str]:
    """Documentos que precisam de vínculo ou verificação contra edital."""
    summary = compliance_summary_for_project(project_id)
    if not summary.get("has_exigencia"):
        return []
    targets: list[str] = []
    for item in summary.get("items") or []:
        if item.get("is_exigencia_document"):
            continue
        if item.get("needs_verification") or item.get("needs_edital") or item.get("needs_association"):
            targets.append(item["filename"])
    return targets


async def batch_compute_edital_compliance(
    project_id: int,
    settings: dict | None = None,
) -> dict:
    """Vincula edital automaticamente (quando possível) e verifica todos os pendentes."""
    summary = compliance_summary_for_project(project_id)
    if not summary.get("has_exigencia"):
        return {
            "ok": False,
            "message": "Envie um Edital ou Termo de Referência antes da verificação em lote.",
            "processed": [],
            "errors": [],
            "targets": [],
        }

    targets = list_batch_edital_targets(project_id)
    if not targets:
        return {
            "ok": True,
            "message": "Nenhum documento pendente de verificação.",
            "processed": [],
            "errors": [],
            "targets": [],
            "summary": summary,
        }

    processed: list[dict] = []
    errors: list[dict] = []

    for filename in targets:
        try:
            doc = db.get_document(project_id, filename)
            if not doc:
                errors.append({"filename": filename, "error": "Documento não encontrado."})
                continue

            profile = infer_document_profile(filename, doc.get("mime_type"))
            linked = resolve_linked_exigencia(
                project_id, filename, profile, doc.get("linked_exigencia")
            )
            if linked.get("filename") and not doc.get("linked_exigencia"):
                db.set_document_linked_exigencia(project_id, filename, linked["filename"])

            compliance = await compute_edital_compliance(project_id, filename, settings)
            record = db.get_document_analysis_record(project_id, filename)
            if record:
                record["edital_compliance"] = compliance
                db.save_document_analysis(project_id, filename, record)

            processed.append({
                "filename": filename,
                "score": compliance.get("score"),
                "non_compliant_count": compliance.get("non_compliant_count", 0),
                "partial_count": compliance.get("partial_count", 0),
                "needs_verification": compliance.get("needs_verification", False),
            })
        except Exception as exc:
            errors.append({"filename": filename, "error": str(exc)})

    refreshed = compliance_summary_for_project(project_id)
    return {
        "ok": True,
        "message": f"{len(processed)} documento(s) verificado(s).",
        "processed": processed,
        "errors": errors,
        "targets": targets,
        "summary": refreshed,
    }
