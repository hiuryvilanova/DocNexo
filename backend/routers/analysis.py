import io
import os
from typing import Optional

from fastapi import APIRouter, Header, HTTPException
from fastapi.responses import StreamingResponse

import database as db
from dependencies import get_active_project, get_doc_text_or_raise
from schemas import (
    AnalysisRequest,
    CompareRequest,
    MatrixRequest,
    WritingRequest,
)
from services.predictive import run_predictive_analysis
from services.reference_standards import build_reference_prompt_block
from utils.text_standards import build_text_standard_prompt_block
from utils.text_models import build_text_models_prompt_block, detect_text_models
from utils.enterprise_sectors import build_enterprise_sectors_prompt_block, detect_enterprise_sectors
from services.analysis_context import enrich_document_text
from utils.document_profiles import infer_document_profile
from utils.analyzer import (
    analyze_spreadsheet_data,
    compute_text_diff,
    detect_document_gaps,
    generate_compliance_matrix,
    run_document_audit,
)
from utils.ai_client import run_ai_task
from utils.doc_parser import extract_text_from_file

router = APIRouter(prefix="/api", tags=["analysis"])


def _settings_dict(settings):
    return settings.model_dump() if settings else {}


@router.post("/compare")
async def compare_documents(
    req: CompareRequest,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    proj_id = get_active_project(authorization, x_project_id)
    text_a = get_doc_text_or_raise(proj_id, req.file_a)
    text_b = get_doc_text_or_raise(proj_id, req.file_b)
    diff_results = compute_text_diff(text_a, text_b)

    prompt = f"""
    Faça uma análise técnica comparando o Documento A e o Documento B.
    Explique o impacto das mudanças no projeto, focando em riscos e pontos positivos.

    DOCUMENTO A ({req.file_a}):
    {text_a[:4000]}

    DOCUMENTO B ({req.file_b}):
    {text_b[:4000]}
    """
    system_prompt = "Você é um consultor técnico sênior. Forneça uma análise concisa e objetiva em markdown."
    settings_dict = _settings_dict(req.settings)
    diff_results["ai_commentary"] = await run_ai_task("compare", prompt, system_prompt, settings_dict)
    return diff_results


@router.post("/matrix")
async def build_matrix(
    req: MatrixRequest,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    proj_id = get_active_project(authorization, x_project_id)
    edital = get_doc_text_or_raise(proj_id, req.file_edital)
    proposta = get_doc_text_or_raise(proj_id, req.file_proposta)
    ref_block = build_reference_prompt_block(proj_id, profile="proposta")
    std_block = build_text_standard_prompt_block("abnt_14724", "proposta")
    combined_ref = "\n".join(p for p in [std_block, ref_block] if p)
    settings_dict = _settings_dict(req.settings)
    matrix_items = await generate_compliance_matrix(
        edital, proposta, settings_dict, reference_context=combined_ref
    )
    return {"items": matrix_items}


@router.post("/gaps")
async def gap_analysis(
    req: AnalysisRequest,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    proj_id = get_active_project(authorization, x_project_id)
    text = get_doc_text_or_raise(proj_id, req.filename)
    text = enrich_document_text(proj_id, req.filename, text)
    settings_dict = _settings_dict(req.settings)
    gaps = await detect_document_gaps(text, settings_dict)
    return {"items": gaps}


@router.post("/spreadsheet")
def spreadsheet_analysis(
    req: AnalysisRequest,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    proj_id = get_active_project(authorization, x_project_id)
    doc = db.get_document(proj_id, req.filename)
    if not doc:
        raise HTTPException(status_code=404, detail="Planilha não localizada no projeto.")
    filepath = doc.get("filepath")
    if not filepath or not os.path.exists(filepath):
        raise HTTPException(status_code=404, detail="Arquivo físico da planilha não localizado no servidor.")
    try:
        with open(filepath, "rb") as f:
            content = f.read()
        _text_repr, _mime, data = extract_text_from_file(req.filename, content)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erro ao ler planilha: {e}")
    if not data:
        raise HTTPException(status_code=400, detail="Este arquivo não possui dados tabulares estruturados (XLSX ou CSV).")
    return analyze_spreadsheet_data(data)


@router.post("/audit")
async def audit_document(
    req: AnalysisRequest,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    proj_id = get_active_project(authorization, x_project_id)
    text = get_doc_text_or_raise(proj_id, req.filename)
    text = enrich_document_text(proj_id, req.filename, text).replace(
        "DOCUMENTO EM ANÁLISE:", "DOCUMENTO EM AUDITORIA:"
    )
    settings_dict = _settings_dict(req.settings)
    audit_report = await run_document_audit(text, settings_dict)
    return {"report": audit_report}


@router.post("/write")
async def write_assistance(
    req: WritingRequest,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    proj_id = get_active_project(authorization, x_project_id)
    ref_block = build_reference_prompt_block(proj_id, profile="proposta")
    std_block = build_text_standard_prompt_block("abnt_14724", "proposta")
    prompt_str = f"""
    Melhore ou reescreva o texto abaixo de acordo com as instruções.
    Tom de linguagem desejado: {req.tone}
    Instrução especial: {req.prompt}

    {std_block}
    {ref_block}

    Texto original:
    {req.text}
    """
    system_prompt = (
        f"Você é um redator técnico e revisor de propostas. Reescreva o texto em tom {req.tone}. "
        "Retorne apenas a sugestão reescrita, sem introduções ou explicações secundárias."
    )
    settings_dict = _settings_dict(req.settings)
    suggested_text = await run_ai_task("writer", prompt_str, system_prompt, settings_dict)
    return {"suggested_text": suggested_text}


@router.post("/predict")
def predictive_analysis(
    req: AnalysisRequest,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    proj_id = get_active_project(authorization, x_project_id)
    text = get_doc_text_or_raise(proj_id, req.filename)
    return run_predictive_analysis(text)
