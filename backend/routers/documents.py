import os
import asyncio
from typing import Optional

from fastapi import APIRouter, File, Header, HTTPException, Request, UploadFile
from pydantic import BaseModel

import database as db
from config import FS_OS_ACTIONS_ENABLED, UPLOAD_DIR
from dependencies import get_active_project, get_doc_text_or_raise
from schemas import UpdateDocumentRequest
from schemas import SettingsSchema, ReferenceStandardRequest, TextStandardRequest, ApplyTextStandardsRequest, LinkedExigenciaRequest, DefaultExigenciaRequest
from services.auto_analyze import auto_analyze_document
from services.demo_seed import seed_project_demo_documents
from utils.doc_parser import extract_text_from_file
from utils.document_profiles import certify_project_documents, infer_document_profile, PROFILE_META
from utils.text_standards import (
    list_text_standards,
    resolve_effective_meta,
    suggest_text_standard,
    suggest_text_standard_for_document,
    check_text_standard_compliance,
)
from utils.text_models import detect_text_models, list_text_models
from utils.enterprise_sectors import (
    detect_enterprise_sectors,
    list_enterprise_sectors,
    build_enterprise_sectors_prompt_block,
)
from utils.document_type_standards import (
    resolve_document_type_policy,
    apply_type_standards_for_project,
    list_type_standard_rules,
)
from services.edital_compliance import (
    compliance_summary_for_project,
    compute_edital_compliance,
    batch_compute_edital_compliance,
    list_exigencia_documents,
    cleanup_after_exigencia_deleted,
)
from services import filesystem as fs
from security import rate_limit_upload, read_upload_bounded, sanitize_upload_filename

router = APIRouter(prefix="/api", tags=["documents"])

os.makedirs(UPLOAD_DIR, exist_ok=True)


class DocumentAnalyzeRequest(BaseModel):
    settings: Optional[SettingsSchema] = None


@router.get("/documents/profiles/certify")
def certify_document_profiles(
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    """Analisa e certifica todos os documentos do projeto conforme seu perfil."""
    proj_id = get_active_project(authorization, x_project_id)
    documents = db.list_documents(proj_id)
    analyses_raw = db.list_document_analyses(proj_id)
    analyses_by_filename = {row["filename"]: row for row in analyses_raw}
    return certify_project_documents(documents, analyses_by_filename)


@router.get("/documents/analyses")
def list_document_analyses_route(
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    proj_id = get_active_project(authorization, x_project_id)
    return db.list_document_analyses(proj_id)


@router.get("/documents/{filename}/analysis")
def get_stored_analysis_route(
    filename: str,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    proj_id = get_active_project(authorization, x_project_id)
    record = db.get_document_analysis_record(proj_id, filename)
    if not record:
        raise HTTPException(status_code=404, detail="Análise não encontrada para este documento.")
    return record


@router.post("/documents/{filename}/analyze")
async def analyze_document_route(
    filename: str,
    req: DocumentAnalyzeRequest = DocumentAnalyzeRequest(),
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    """Analisa automaticamente um documento recém-adicionado."""
    proj_id = get_active_project(authorization, x_project_id)
    settings = req.settings.model_dump() if req.settings else {}
    try:
        return await auto_analyze_document(proj_id, filename, settings)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erro na análise: {e}")


@router.post("/documents/seed-demo")
def seed_demo_documents(
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    """Carrega documentos de demonstração no projeto ativo (edital, propostas e planilha)."""
    proj_id = get_active_project(authorization, x_project_id)
    return seed_project_demo_documents(proj_id)


@router.post("/upload")
async def upload_document(
    request: Request,
    file: UploadFile = File(...),
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    rate_limit_upload(request)
    try:
        proj_id = get_active_project(authorization, x_project_id)
        content = await read_upload_bounded(file)
        filename = sanitize_upload_filename(file.filename)

        def _process_upload():
            text, mime, _data = extract_text_from_file(filename, content)
            fpath = os.path.join(UPLOAD_DIR, f"{proj_id}_{filename}")
            with open(fpath, "wb") as f:
                f.write(content)
            db.add_document(proj_id, filename, mime, len(content), fpath, text)
            profile = infer_document_profile(filename, mime)
            if profile in ("edital", "termo_referencia") and not db.get_project_default_exigencia(proj_id):
                db.set_project_default_exigencia(proj_id, filename)
            return text, mime

        text, mime = await asyncio.to_thread(_process_upload)
        return {
            "filename": filename,
            "mime_type": mime,
            "size": len(content),
            "text_length": len(text),
            "status": "success",
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=500, detail="Erro ao processar arquivo. Verifique o formato e tente novamente.")


@router.get("/text-standards")
def get_text_standards_catalog():
    """Catálogo de normas de texto (ABNT, licitação, ambiental)."""
    return {"items": list_text_standards()}


@router.get("/text-models")
def get_text_models_catalog():
    """Catálogo de tipos e modelos de texto detectáveis."""
    items = list_text_models()
    return {"items": items, "total": len(items)}


@router.get("/enterprise-sectors")
def get_enterprise_sectors_catalog():
    """Catálogo de tipos de empreendimento (rodovia, UHE, ferrovia, UFV…)."""
    items = list_enterprise_sectors()
    return {"items": items, "total": len(items)}


@router.get("/document-type-standards")
def get_document_type_standards_rules():
    """Regras de norma obrigatória por tipo de documento."""
    return {"items": list_type_standard_rules(), "total": len(list_type_standard_rules())}


@router.get("/documents/text-standards/summary")
def documents_text_standards_summary(
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    """Todos os documentos com norma efetiva e verificação de conformidade."""
    proj_id = get_active_project(authorization, x_project_id)
    docs = db.list_documents(proj_id)
    items = []
    for d in docs:
        profile = d.get("profile") or infer_document_profile(d["filename"], d.get("mime_type"))
        stored = d.get("text_standard") or "auto"
        content = ""
        if profile != "planilha":
            full = db.get_document(proj_id, d["filename"])
            if full and full.get("text_content"):
                content = full["text_content"]
        text_models = detect_text_models(content, d["filename"], profile) if profile != "planilha" or content else detect_text_models("", d["filename"], profile)
        enterprise_sectors = detect_enterprise_sectors(content or "", d["filename"])
        meta = resolve_effective_meta(stored, profile, text_models)
        compliance = None
        if profile != "planilha" and content:
            compliance = check_text_standard_compliance(content, stored, profile, text_models)
        type_policy = resolve_document_type_policy(
            proj_id,
            d["filename"],
            profile,
            d.get("mime_type"),
            content or None,
            stored_standard=stored,
            text_models=text_models,
            enterprise_sectors=enterprise_sectors,
        )
        items.append({
            "filename": d["filename"],
            "profile": profile,
            "mime_type": d.get("mime_type"),
            "text_standard": stored,
            "effective_standard": meta["effective_id"],
            "effective_label": meta["label"],
            "effective_short": meta.get("short_label", meta["label"]),
            "is_suggested": meta["is_suggested"],
            "category": meta.get("category"),
            "description": meta.get("description"),
            "requirements": meta.get("requirements") or [],
            "compliance": compliance,
            "text_models": text_models,
            "enterprise_sectors": enterprise_sectors,
            "type_policy": type_policy,
        })
    pending = sum(1 for i in items if i.get("compliance", {}) and i["compliance"].get("pending"))
    needs_apply = sum(1 for i in items if i.get("type_policy", {}).get("needs_catalog_apply"))
    return {
        "items": items,
        "total": len(items),
        "pending_conformity": pending,
        "needs_type_standard_apply": needs_apply,
    }


@router.put("/documents/{filename}/text-standard")
def set_document_text_standard_route(
    filename: str,
    req: TextStandardRequest,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    proj_id = get_active_project(authorization, x_project_id)
    if not db.get_document(proj_id, filename):
        raise HTTPException(status_code=404, detail="Documento não encontrado.")
    ok = db.set_document_text_standard(proj_id, filename, req.text_standard)
    if not ok:
        raise HTTPException(status_code=500, detail="Não foi possível atualizar a norma de texto.")
    doc = db.get_document(proj_id, filename)
    profile = infer_document_profile(filename, doc.get("mime_type") if doc else "")
    meta = resolve_effective_meta(req.text_standard, profile)
    return {
        "filename": filename,
        "text_standard": req.text_standard,
        "effective_standard": meta["effective_id"],
        "effective_label": meta["label"],
        "status": "updated",
    }


@router.post("/documents/apply-type-standards")
def apply_type_standards_route(
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    """Aplica norma do catálogo por tipo quando não há documento padrão de referência."""
    proj_id = get_active_project(authorization, x_project_id)
    return apply_type_standards_for_project(proj_id)


@router.post("/documents/apply-text-standards")
def apply_suggested_text_standards_route(
    req: ApplyTextStandardsRequest = ApplyTextStandardsRequest(),
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    """Aplica normas por tipo (referência ou catálogo) a documentos em modo automático."""
    proj_id = get_active_project(authorization, x_project_id)
    if req.mode == "by_type":
        return apply_type_standards_for_project(proj_id)
    docs = db.list_documents(proj_id)
    updated = []
    for d in docs:
        stored = d.get("text_standard") or "auto"
        if stored not in (None, "", "auto") and req.mode != "all_auto":
            continue
        profile = d.get("profile") or infer_document_profile(d["filename"], d.get("mime_type"))
        full = db.get_document(proj_id, d["filename"])
        content = (full or {}).get("text_content") or ""
        text_models = detect_text_models(content, d["filename"], profile) if content else None
        enterprise_sectors = detect_enterprise_sectors(content or "", d["filename"]) if profile != "planilha" else None
        suggested = suggest_text_standard_for_document(profile, text_models, enterprise_sectors)
        db.set_document_text_standard(proj_id, d["filename"], "auto" if req.mode == "all_auto" else suggested)
        meta = resolve_effective_meta("auto" if req.mode == "all_auto" else suggested, profile)
        updated.append({
            "filename": d["filename"],
            "text_standard": "auto" if req.mode == "all_auto" else suggested,
            "effective_label": meta["label"],
        })
    return {"updated": updated, "count": len(updated)}


@router.get("/documents/theme-progress")
def documents_theme_progress_route(
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    """Passos de progresso agrupados por tema do documento."""
    from utils.theme_progress import build_theme_progress_summary

    proj_id = get_active_project(authorization, x_project_id)
    return build_theme_progress_summary(proj_id)


@router.get("/documents/activity")
def list_documents_activity_route(
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    """Documentos do projeto com histórico de alterações, datas e resumo da análise."""
    proj_id = get_active_project(authorization, x_project_id)
    items = db.list_documents_activity(proj_id)
    altered = [i for i in items if i.get("is_altered")]
    return {
        "items": items,
        "altered": altered,
        "altered_count": len(altered),
        "total": len(items),
    }


@router.get("/documents/reference-standards")
def list_reference_standards_route(
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    """Lista documentos marcados como padrão de referência no projeto."""
    proj_id = get_active_project(authorization, x_project_id)
    docs = db.list_documents(proj_id)
    refs = [d for d in docs if d.get("is_reference_standard")]
    return {"items": refs, "total": len(refs)}


@router.get("/documents/edital-compliance/summary")
def edital_compliance_summary_route(
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    """Resumo de conformidade com edital/TR para cada documento do projeto."""
    proj_id = get_active_project(authorization, x_project_id)
    return compliance_summary_for_project(proj_id)


@router.get("/documents/exigencia")
def list_exigencia_route(
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    """Lista editais e termos de referência disponíveis no projeto."""
    proj_id = get_active_project(authorization, x_project_id)
    exigencias = list_exigencia_documents(proj_id)
    project_default = db.get_project_default_exigencia(proj_id)
    return {
        "items": exigencias,
        "total": len(exigencias),
        "project_default_exigencia": project_default,
    }


@router.put("/project/default-exigencia")
def set_project_default_exigencia_route(
    req: DefaultExigenciaRequest,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    """Define o edital/TR padrão do projeto para comparações."""
    proj_id = get_active_project(authorization, x_project_id)
    if req.exigencia_filename:
        doc = db.get_document(proj_id, req.exigencia_filename)
        if not doc:
            raise HTTPException(status_code=404, detail="Documento de exigência não encontrado.")
        profile = infer_document_profile(req.exigencia_filename, doc.get("mime_type"))
        if profile not in ("edital", "termo_referencia"):
            raise HTTPException(status_code=400, detail="O documento deve ser Edital ou Termo de Referência.")
    ok = db.set_project_default_exigencia(proj_id, req.exigencia_filename)
    if not ok:
        raise HTTPException(status_code=500, detail="Não foi possível atualizar o edital padrão.")
    return {
        "project_default_exigencia": req.exigencia_filename,
        "label": PROFILE_META.get(
            infer_document_profile(req.exigencia_filename), {}
        ).get("label") if req.exigencia_filename else None,
    }


@router.put("/documents/{filename}/linked-exigencia")
def set_linked_exigencia_route(
    filename: str,
    req: LinkedExigenciaRequest,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    """Associa um edital/TR a este documento para verificação de conformidade."""
    proj_id = get_active_project(authorization, x_project_id)
    doc = db.get_document(proj_id, filename)
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado.")
    if req.exigencia_filename:
        ex_doc = db.get_document(proj_id, req.exigencia_filename)
        if not ex_doc:
            raise HTTPException(status_code=404, detail="Edital/TR não encontrado.")
        ex_profile = infer_document_profile(req.exigencia_filename, ex_doc.get("mime_type"))
        if ex_profile not in ("edital", "termo_referencia"):
            raise HTTPException(status_code=400, detail="Associe apenas Edital ou Termo de Referência.")
    ok = db.set_document_linked_exigencia(proj_id, filename, req.exigencia_filename)
    if not ok:
        raise HTTPException(status_code=500, detail="Não foi possível associar o edital.")
    return {
        "filename": filename,
        "linked_exigencia": req.exigencia_filename,
    }


@router.post("/documents/{filename}/edital-compliance")
async def run_edital_compliance_route(
    filename: str,
    req: DocumentAnalyzeRequest = DocumentAnalyzeRequest(),
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    """Cruza documento com edital associado e gera anotações de conformidade."""
    proj_id = get_active_project(authorization, x_project_id)
    if not db.get_document(proj_id, filename):
        raise HTTPException(status_code=404, detail="Documento não encontrado.")
    settings_dict = req.settings.model_dump() if req.settings else {}
    compliance = await compute_edital_compliance(proj_id, filename, settings_dict)
    record = db.get_document_analysis_record(proj_id, filename)
    if record:
        record["edital_compliance"] = compliance
        db.save_document_analysis(proj_id, filename, record)
    return compliance


@router.post("/documents/edital-compliance/batch")
async def batch_edital_compliance_route(
    req: DocumentAnalyzeRequest = DocumentAnalyzeRequest(),
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    """Verifica em lote todos os documentos pendentes contra o edital/TR."""
    proj_id = get_active_project(authorization, x_project_id)
    settings_dict = req.settings.model_dump() if req.settings else {}
    return await batch_compute_edital_compliance(proj_id, settings_dict)


@router.put("/documents/{filename}/reference-standard")
def set_reference_standard_route(
    filename: str,
    req: ReferenceStandardRequest,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    """Marca ou desmarca um documento como padrão de referência (exemplo a seguir)."""
    proj_id = get_active_project(authorization, x_project_id)
    doc = db.get_document(proj_id, filename)
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado.")

    note = (req.reference_note or "").strip() or None
    if req.is_reference and not note:
        profile = infer_document_profile(filename, doc.get("mime_type"))
        label = PROFILE_META.get(profile, {}).get("label", "Documento técnico")
        note = f"Exemplo de {label} aprovado — use como referência de redação e conformidade."

    ok = db.set_document_reference_standard(proj_id, filename, req.is_reference, note)
    if not ok:
        raise HTTPException(status_code=500, detail="Não foi possível atualizar o padrão de referência.")

    return {
        "filename": filename,
        "is_reference_standard": req.is_reference,
        "reference_note": note if req.is_reference else None,
        "status": "updated",
    }


@router.get("/documents")
def list_documents(authorization: Optional[str] = Header(None), x_project_id: Optional[str] = Header(None)):
    proj_id = get_active_project(authorization, x_project_id)
    return db.list_documents(proj_id)


@router.put("/documents/{filename}")
def update_document(
    filename: str,
    req: UpdateDocumentRequest,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    proj_id = get_active_project(authorization, x_project_id)
    success = db.update_document_text(proj_id, filename, req.text)
    if not success:
        raise HTTPException(status_code=404, detail="Documento não encontrado no projeto.")

    doc = db.get_document(proj_id, filename)
    if doc and doc.get("filepath") and os.path.exists(doc["filepath"]):
        try:
            if filename.split(".")[-1].lower() == "txt":
                with open(doc["filepath"], "w", encoding="utf-8") as f:
                    f.write(req.text)
        except Exception as e:
            print(f"Error saving updated text to disk: {e}")

    return {"filename": filename, "status": "updated", "text_length": len(req.text)}


@router.get("/documents/{filename}/text")
def get_document_text(
    filename: str,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    proj_id = get_active_project(authorization, x_project_id)
    doc = db.get_document(proj_id, filename)
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado.")
    return {"filename": filename, "text": doc["text_content"]}


@router.get("/documents/{filename}/history")
def get_document_history(
    filename: str,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    proj_id = get_active_project(authorization, x_project_id)
    doc = db.get_document(proj_id, filename)
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado.")
    return db.list_document_history(proj_id, filename)


@router.get("/documents/{filename}/history/{version}")
def get_document_version(
    filename: str,
    version: int,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    proj_id = get_active_project(authorization, x_project_id)
    entry = db.get_document_version(proj_id, filename, version)
    if not entry:
        raise HTTPException(status_code=404, detail="Versão não encontrada.")
    return entry


@router.post("/documents/{filename}/history/{version}/restore")
def restore_document_version(
    filename: str,
    version: int,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    proj_id = get_active_project(authorization, x_project_id)
    entry = db.get_document_version(proj_id, filename, version)
    if not entry:
        raise HTTPException(status_code=404, detail="Versão não encontrada.")
    db.update_document_text(proj_id, filename, entry["text_content"])
    return {"filename": filename, "restored_version": version, "status": "restored"}


@router.post("/documents/{filename}/reveal-source")
def reveal_document_source(
    filename: str,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    """Abre no Explorer/Finder o arquivo original importado da máquina local."""
    if not FS_OS_ACTIONS_ENABLED:
        raise HTTPException(
            status_code=403,
            detail="Ação desabilitada no servidor por segurança.",
        )
    proj_id = get_active_project(authorization, x_project_id)
    doc = db.get_document(proj_id, filename)
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado.")
    source = doc.get("source_path")
    if not source:
        raise HTTPException(
            status_code=404,
            detail="Este documento não foi importado do disco local (sem caminho original).",
        )
    try:
        return fs.reveal_in_os(source)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.delete("/documents/{filename}")
def delete_document(
    filename: str,
    authorization: Optional[str] = Header(None),
    x_project_id: Optional[str] = Header(None),
):
    proj_id = get_active_project(authorization, x_project_id)
    doc = db.get_document(proj_id, filename)
    if doc and doc.get("filepath") and os.path.exists(doc["filepath"]):
        try:
            os.remove(doc["filepath"])
        except OSError:
            pass
    success = db.delete_document(proj_id, filename)
    if not success:
        raise HTTPException(status_code=404, detail="Documento não encontrado no banco de dados.")
    profile = infer_document_profile(filename, doc.get("mime_type") if doc else None)
    cleanup = {}
    if profile in ("edital", "termo_referencia"):
        cleanup = cleanup_after_exigencia_deleted(proj_id, filename)
    return {"status": "deleted", "filename": filename, "cleanup": cleanup}
