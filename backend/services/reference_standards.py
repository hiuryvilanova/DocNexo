"""Documentos marcados como padrão de referência no projeto."""

from __future__ import annotations

import database as db
from utils.document_profiles import infer_document_profile, PROFILE_META


def list_reference_documents(project_id: int) -> list[dict]:
    docs = db.list_documents(project_id)
    return [d for d in docs if d.get("is_reference_standard")]


def build_reference_prompt_block(
    project_id: int,
    profile: str | None = None,
    max_docs: int = 2,
    max_chars_per_doc: int = 2200,
) -> str:
    """
    Monta bloco de contexto com trechos de documentos marcados como padrão.
    Usado em auditoria, lacunas, redação, matriz e chat.
    """
    refs = list_reference_documents(project_id)
    if not refs:
        return ""

    if profile:
        refs = [r for r in refs if r.get("profile") == profile]
    if not refs:
        return ""

    parts = [
        "=== DOCUMENTOS PADRÃO DE REFERÊNCIA (siga como exemplo de boa redação e conformidade) ==="
    ]

    for ref in refs[:max_docs]:
        doc = db.get_document(project_id, ref["filename"])
        if not doc or not (doc.get("text_content") or "").strip():
            continue
        text = doc["text_content"].strip()
        excerpt = text[:max_chars_per_doc]
        if len(text) > max_chars_per_doc:
            excerpt += "\n[… trecho truncado …]"
        label = PROFILE_META.get(ref.get("profile", ""), {}).get("label", "Referência")
        note = (ref.get("reference_note") or "").strip()
        header = f"[{label}] {ref['filename']}"
        if note:
            header += f" — {note}"
        parts.append(f"\n{header}:\n{excerpt}")

    if len(parts) <= 1:
        return ""
    parts.append("\n=== FIM DOS PADRÕES DE REFERÊNCIA ===\n")
    return "\n".join(parts)


def reference_filenames_set(project_id: int) -> set[str]:
    return {d["filename"] for d in list_reference_documents(project_id)}
