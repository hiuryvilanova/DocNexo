import asyncio
import os

import database as db
from utils.analyzer import (
    analyze_spreadsheet_data,
    detect_document_gaps,
    run_document_audit,
)
from utils.doc_parser import extract_text_from_file
from services.predictive import run_predictive_analysis
from services.writing_suggestions import build_writing_suggestions
from services.revision_marks import build_revision_marks
from services.precision_analysis import analyze_document_precision
from services.analysis_context import enrich_document_text
from utils.document_profiles import infer_document_profile
from utils.text_models import detect_text_models
from utils.enterprise_sectors import detect_enterprise_sectors


def _is_spreadsheet(mime_type: str, filename: str) -> bool:
    mime = (mime_type or "").lower()
    name = (filename or "").lower()
    return (
        "sheet" in mime
        or "csv" in mime
        or "excel" in mime
        or "spreadsheet" in mime
        or name.endswith((".csv", ".xlsx", ".xls"))
    )


def _build_summary(doc_type: str, gaps: list, predictive: dict, spreadsheet: dict, writing_count: int = 0) -> str:
    if doc_type == "spreadsheet":
        if spreadsheet.get("error"):
            return f"Erro na planilha: {spreadsheet['error']}"
        total = spreadsheet.get("total_incidents", 0)
        scenarios = len(spreadsheet.get("scenarios", []))
        return (
            f"Planilha analisada: {total} ocorrência(s) encontrada(s)"
            + (f" e {scenarios} cenário(s) de emergência gerado(s)." if scenarios else ".")
            + (f" {writing_count} sugestão(ões) de redação para o PAE." if writing_count else "")
        )

    parts = ["Documento analisado automaticamente."]
    if gaps:
        alta = sum(1 for g in gaps if str(g.get("severidade", "")).lower() in ("alta", "high"))
        parts.append(f"{len(gaps)} lacuna(s) detectada(s)" + (f" ({alta} de alta severidade)." if alta else "."))
    if predictive and predictive.get("win_probability") is not None:
        parts.append(f"Chance estimada de aprovação: {predictive['win_probability']}%.")
    if writing_count:
        parts.append(f"{writing_count} sugestão(ões) de redação disponível(is).")
    return " ".join(parts)


def _append_precision_summary(parts: list, precision: dict | None) -> None:
    if not precision:
        return
    conf = precision.get("overall_confidence")
    n = precision.get("findings_count", 0)
    if conf is not None:
        parts.append(f"Confiança da análise: {int(conf * 100)}% ({n} achado(s) com evidência no texto).")


def _analyze_spreadsheet_sync(project_id: int, filename: str, doc: dict) -> dict:
    filepath = doc.get("filepath")
    if not filepath or not os.path.exists(filepath):
        raise ValueError("Arquivo físico da planilha não localizado.")
    with open(filepath, "rb") as f:
        content = f.read()
    _text, _mime, data = extract_text_from_file(filename, content)
    if not data:
        raise ValueError("Planilha sem dados tabulares estruturados.")
    stats = analyze_spreadsheet_data(data)
    writing = build_writing_suggestions(doc_type="spreadsheet", spreadsheet=stats)
    profile = infer_document_profile(filename, doc.get("mime_type"))
    text_models = detect_text_models("", filename, profile)
    enterprise_sectors = detect_enterprise_sectors("", filename)
    result = {
        "filename": filename,
        "doc_type": "spreadsheet",
        "profile": profile,
        "text_models": text_models,
        "enterprise_sectors": enterprise_sectors,
        "spreadsheet": stats,
        "writing_suggestions": writing,
        "summary": _build_summary("spreadsheet", [], {}, stats, len(writing)),
        "analyzed_at": _now_iso(),
    }
    db.save_document_analysis(project_id, filename, result)
    return result


def _finalize_text_analysis(
    project_id: int,
    filename: str,
    doc: dict,
    audit_report: str,
    gaps: list,
    text: str,
) -> dict:
    precision = analyze_document_precision(text)
    predictive = run_predictive_analysis(text, precision)
    writing = build_writing_suggestions(gaps)
    revision_marks = build_revision_marks(text, audit_report, gaps, precision)
    profile = infer_document_profile(filename, doc.get("mime_type"))
    text_models = detect_text_models(text, filename, profile)
    enterprise_sectors = detect_enterprise_sectors(text, filename)
    result = {
        "filename": filename,
        "doc_type": "text",
        "profile": profile,
        "text_models": text_models,
        "enterprise_sectors": enterprise_sectors,
        "audit": audit_report,
        "gaps": gaps,
        "predictive": predictive,
        "writing_suggestions": writing,
        "revision_marks": revision_marks,
        "precision": {
            "overall_confidence": precision.get("overall_confidence"),
            "accuracy_mode": precision.get("accuracy_mode"),
            "findings_count": len(precision.get("findings") or []),
            "high_severity_count": sum(
                1 for f in (precision.get("findings") or []) if f.get("severity") == "alta"
            ),
        },
        "analyzed_at": _now_iso(),
    }
    parts = _build_summary("text", gaps, predictive, {}, len(writing)).split(". ")
    _append_precision_summary(parts, result["precision"])
    if text_models.get("primary"):
        p = text_models["primary"]
        parts.append(f"Modelo de texto: {p['label']} ({p['confidence']}% de confiança).")
    if enterprise_sectors.get("primary"):
        s = enterprise_sectors["primary"]
        parts.append(f"Empreendimento: {s['label']} ({s['confidence']}% de confiança).")
    result["summary"] = ". ".join(parts) if parts else _build_summary("text", gaps, predictive, {}, len(writing))
    db.save_document_analysis(project_id, filename, result)
    return result


async def auto_analyze_document(project_id: int, filename: str, settings: dict | None = None) -> dict:
    settings_dict = settings if settings else {}
    doc = db.get_document(project_id, filename)
    if not doc:
        raise ValueError(f"Documento '{filename}' não encontrado.")

    if _is_spreadsheet(doc.get("mime_type", ""), filename):
        return await asyncio.to_thread(_analyze_spreadsheet_sync, project_id, filename, doc)

    text = doc.get("text_content") or ""
    if not text.strip():
        raise ValueError("Documento sem texto extraível para análise.")

    enriched = enrich_document_text(project_id, filename, text)
    audit_report = await run_document_audit(enriched, settings_dict)
    gaps = await detect_document_gaps(enriched, settings_dict)
    result = await asyncio.to_thread(
        _finalize_text_analysis,
        project_id,
        filename,
        doc,
        audit_report,
        gaps,
        text,
    )
    from services.edital_compliance import attach_edital_compliance_to_analysis
    result = await attach_edital_compliance_to_analysis(project_id, filename, result, settings_dict)
    db.save_document_analysis(project_id, filename, result)
    return result


def _now_iso() -> str:
    from datetime import datetime, timezone

    return datetime.now(timezone.utc).isoformat()
