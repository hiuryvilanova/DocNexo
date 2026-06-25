"""Política de padrão por tipo de documento — referência do projeto ou norma do catálogo."""

from __future__ import annotations

from typing import Any, Optional

import database as db
from services.reference_standards import list_reference_documents
from utils.document_profiles import PROFILE_META, infer_document_profile
from utils.text_standards import (
    TEXT_STANDARDS,
    resolve_effective_meta,
    suggest_text_standard_for_document,
)
from utils.text_models import detect_text_models
from utils.enterprise_sectors import detect_enterprise_sectors

# Norma obrigatória por perfil quando não há documento padrão no projeto
PROFILE_TYPE_RULES: dict[str, dict[str, Any]] = {
    "edital": {
        "type_label": "Edital",
        "required_standard": "licitacao_in",
        "reference_profiles": ("edital",),
    },
    "termo_referencia": {
        "type_label": "Termo de Referência",
        "required_standard": "licitacao_in",
        "reference_profiles": ("termo_referencia",),
    },
    "proposta": {
        "type_label": "Proposta técnica",
        "required_standard": "abnt_14724",
        "reference_profiles": ("proposta",),
    },
    "licenciamento": {
        "type_label": "Licenciamento ambiental (EIA/RIMA)",
        "required_standard": "eia_rima_conama",
        "reference_profiles": ("licenciamento",),
    },
    "plano": {
        "type_label": "Plano técnico (PAE/PRAD/PCA)",
        "required_standard": "pae_conama",
        "reference_profiles": ("plano",),
    },
    "planilha": {
        "type_label": "Planilha operacional",
        "required_standard": "none",
        "reference_profiles": ("planilha",),
    },
    "texto": {
        "type_label": "Documento técnico",
        "required_standard": "redacao_tecnica",
        "reference_profiles": ("texto", "proposta", "licenciamento", "plano"),
    },
}

def list_type_standard_rules() -> list[dict]:
    items = []
    for profile, rule in PROFILE_TYPE_RULES.items():
        std_id = rule["required_standard"]
        std = TEXT_STANDARDS.get(std_id, {})
        items.append({
            "profile": profile,
            "profile_label": PROFILE_META.get(profile, {}).get("label", profile),
            "type_label": rule["type_label"],
            "required_standard": std_id,
            "required_standard_label": std.get("label", std_id),
            "reference_profiles": list(rule["reference_profiles"]),
        })
    return items


def _find_reference_document(
    project_id: int,
    profile: str,
    text_models: dict | None,
) -> dict | None:
    refs = list_reference_documents(project_id)
    if not refs:
        return None

    rule = PROFILE_TYPE_RULES.get(profile, PROFILE_TYPE_RULES["texto"])
    allowed = set(rule.get("reference_profiles") or (profile,))

    for ref in refs:
        ref_profile = ref.get("profile") or infer_document_profile(
            ref["filename"], ref.get("mime_type")
        )
        if ref_profile in allowed:
            return {
                "filename": ref["filename"],
                "profile": ref_profile,
                "reference_note": ref.get("reference_note"),
                "label": PROFILE_META.get(ref_profile, {}).get("label", ref_profile),
            }

    primary_model_id = (text_models or {}).get("primary", {}).get("id")
    if primary_model_id:
        for ref in refs:
            ref_profile = ref.get("profile") or infer_document_profile(
                ref["filename"], ref.get("mime_type")
            )
            if ref_profile == profile:
                continue
            return {
                "filename": ref["filename"],
                "profile": ref_profile,
                "reference_note": ref.get("reference_note"),
                "label": PROFILE_META.get(ref_profile, {}).get("label", ref_profile),
                "partial_match": True,
            }

    return None


def resolve_document_type_policy(
    project_id: int,
    filename: str,
    profile: str,
    mime_type: str | None,
    text_content: str | None,
    stored_standard: str | None = None,
    text_models: dict | None = None,
    enterprise_sectors: dict | None = None,
) -> dict:
    """
    Define se o documento deve seguir um padrão de referência do projeto
    ou adotar a norma do catálogo para o seu tipo.
    """
    rule = PROFILE_TYPE_RULES.get(profile, PROFILE_TYPE_RULES["texto"])

    if text_models is None and text_content:
        text_models = detect_text_models(text_content or "", filename, profile)
    if enterprise_sectors is None and profile != "planilha":
        enterprise_sectors = detect_enterprise_sectors(text_content or "", filename)

    required_standard = suggest_text_standard_for_document(
        profile, text_models, enterprise_sectors
    )
    required_meta = TEXT_STANDARDS.get(required_standard, {})

    reference = _find_reference_document(project_id, profile, text_models)

    if reference and not reference.get("partial_match"):
        adoption_mode = "reference"
        adoption_message = (
            f"Seguir o documento padrão «{reference['filename']}» "
            f"({reference.get('label', 'referência')}) como modelo para este tipo."
        )
        recommended_stored = "auto"
    elif reference and reference.get("partial_match"):
        adoption_mode = "reference_partial"
        adoption_message = (
            f"Há padrão «{reference['filename']}», mas de outro subtipo. "
            f"Adote também a norma {required_meta.get('label', required_standard)}."
        )
        recommended_stored = required_standard if required_standard != "none" else "auto"
    else:
        adoption_mode = "catalog"
        if required_standard == "none":
            adoption_message = "Nenhuma norma de formatação obrigatória para este tipo."
            recommended_stored = "none"
        else:
            adoption_message = (
                f"Sem documento padrão do tipo «{rule['type_label']}» no projeto — "
                f"adotar norma {required_meta.get('label', required_standard)}."
            )
            recommended_stored = required_standard

    stored = stored_standard or "auto"
    effective = resolve_effective_meta(stored, profile, text_models)
    needs_apply = (
        adoption_mode in ("catalog", "reference_partial")
        and required_standard != "none"
        and (stored in (None, "", "auto") or stored != required_standard)
    )

    return {
        "profile": profile,
        "profile_label": PROFILE_META.get(profile, {}).get("label", profile),
        "type_label": rule["type_label"],
        "required_standard": required_standard,
        "required_standard_label": required_meta.get("label", required_standard),
        "required_standard_short": required_meta.get("short_label", required_standard),
        "reference_document": reference,
        "has_reference": bool(reference),
        "adoption_mode": adoption_mode,
        "adoption_message": adoption_message,
        "recommended_stored_standard": recommended_stored,
        "needs_catalog_apply": needs_apply,
        "text_model_primary": text_models.get("primary") if text_models else None,
        "enterprise_sector_primary": enterprise_sectors.get("primary") if enterprise_sectors else None,
        "effective_standard": effective.get("effective_id"),
        "effective_label": effective.get("label"),
    }


def apply_type_standards_for_project(project_id: int, force: bool = False) -> dict:
    """Aplica normas do catálogo onde não há documento padrão do mesmo tipo."""
    docs = db.list_documents(project_id)
    updated = []
    skipped = []

    for d in docs:
        profile = d.get("profile") or infer_document_profile(d["filename"], d.get("mime_type"))
        stored = d.get("text_standard") or "auto"
        full = db.get_document(project_id, d["filename"])
        content = (full or {}).get("text_content") or ""

        policy = resolve_document_type_policy(
            project_id,
            d["filename"],
            profile,
            d.get("mime_type"),
            content,
            stored_standard=stored,
        )

        if policy["adoption_mode"] == "reference" and not force:
            skipped.append({
                "filename": d["filename"],
                "reason": "reference_available",
                "reference": policy["reference_document"]["filename"],
            })
            continue

        if not policy["needs_catalog_apply"] and not force:
            skipped.append({
                "filename": d["filename"],
                "reason": "already_configured",
                "text_standard": stored,
            })
            continue

        target = policy["recommended_stored_standard"]
        if target == policy.get("effective_standard") and stored not in (None, "", "auto") and not force:
            skipped.append({"filename": d["filename"], "reason": "unchanged"})
            continue

        db.set_document_text_standard(project_id, d["filename"], target)
        updated.append({
            "filename": d["filename"],
            "profile": profile,
            "type_label": policy["type_label"],
            "text_standard": target,
            "adoption_mode": policy["adoption_mode"],
            "effective_label": policy["required_standard_label"],
            "message": policy["adoption_message"],
        })

    return {"updated": updated, "skipped": skipped, "count": len(updated)}
