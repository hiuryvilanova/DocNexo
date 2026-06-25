"""Contexto compartilhado para análise de documentos (auto e manual)."""

from __future__ import annotations

import database as db
from services.reference_standards import build_reference_prompt_block
from utils.document_profiles import infer_document_profile
from utils.text_standards import build_text_standard_prompt_block
from utils.text_models import build_text_models_prompt_block, detect_text_models
from utils.enterprise_sectors import build_enterprise_sectors_prompt_block, detect_enterprise_sectors


def enrich_document_text(
    project_id: int,
    filename: str,
    text: str,
    profile: str | None = None,
) -> str:
    """Prefixa o texto com normas, modelos, setores e modelos aprovados — igual às rotas manuais."""
    profile = profile or infer_document_profile(filename)
    doc_row = db.get_document(project_id, filename)
    stored_std = (doc_row or {}).get("text_standard") or "auto"
    text_models = detect_text_models(text, filename, profile)
    sectors = detect_enterprise_sectors(text, filename)
    ref_block = build_reference_prompt_block(project_id, profile=profile)
    std_block = build_text_standard_prompt_block(stored_std, profile, text_models)
    models_block = build_text_models_prompt_block(text_models)
    sectors_block = build_enterprise_sectors_prompt_block(sectors)
    prefix = "\n".join(p for p in [std_block, models_block, sectors_block, ref_block] if p)
    if not prefix:
        return text
    return f"{prefix}\n\nDOCUMENTO EM ANÁLISE:\n{text}"
