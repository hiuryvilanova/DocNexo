"""Testes da política de padrão por tipo de documento."""

import database as db
from utils.document_type_standards import (
    list_type_standard_rules,
    resolve_document_type_policy,
    apply_type_standards_for_project,
)


def _new_project(name: str) -> int:
    db.ensure_offline_admin_user()
    return db.create_project(1, name)["id"]


def _seed_doc(pid: int, filename: str, mime: str, text: str):
    db.add_document(pid, filename, mime, len(text.encode("utf-8")), f"/tmp/{filename}", text)


def test_list_type_standard_rules_covers_profiles():
    rules = list_type_standard_rules()
    profiles = {r["profile"] for r in rules}
    assert "edital" in profiles
    assert "termo_referencia" in profiles
    assert "licenciamento" in profiles
    row = next(r for r in rules if r["profile"] == "edital")
    assert row["required_standard"] == "licitacao_in"


def test_resolve_catalog_when_no_reference():
    pid = _new_project("Teste tipo")
    _seed_doc(pid, "Proposta_Tecnica_A.txt", "text/plain", "Proposta técnica do empreendimento.")

    policy = resolve_document_type_policy(
        pid,
        "Proposta_Tecnica_A.txt",
        "proposta",
        "text/plain",
        "Proposta técnica do empreendimento.",
        stored_standard="auto",
    )
    assert policy["adoption_mode"] == "catalog"
    assert policy["required_standard"] == "abnt_14724"
    assert policy["needs_catalog_apply"] is True
    assert policy["has_reference"] is False


def test_resolve_reference_when_same_type_exists():
    pid = _new_project("Teste ref")
    _seed_doc(pid, "Edital_Modelo.pdf", "application/pdf", "Edital de licitação modelo.")
    db.set_document_reference_standard(pid, "Edital_Modelo.pdf", True, "Modelo oficial")
    _seed_doc(pid, "Edital_Novo.pdf", "application/pdf", "Novo edital.")

    policy = resolve_document_type_policy(
        pid,
        "Edital_Novo.pdf",
        "edital",
        "application/pdf",
        "Novo edital.",
        stored_standard="auto",
    )
    assert policy["adoption_mode"] == "reference"
    assert policy["has_reference"] is True
    assert policy["reference_document"]["filename"] == "Edital_Modelo.pdf"
    assert policy["needs_catalog_apply"] is False


def test_apply_type_standards_skips_reference():
    pid = _new_project("Aplicar tipo")
    _seed_doc(
        pid,
        "Termo_Referencia_Modelo.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Termo de referência.",
    )
    db.set_document_reference_standard(pid, "Termo_Referencia_Modelo.docx", True)
    _seed_doc(
        pid,
        "Termo_Referencia_Novo.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Novo TR.",
    )

    result = apply_type_standards_for_project(pid)
    skipped = {s["filename"] for s in result["skipped"]}
    assert "Termo_Referencia_Novo.docx" in skipped
    assert result["count"] == 0


def test_apply_type_standards_sets_catalog_norm():
    pid = _new_project("Aplicar catálogo")
    _seed_doc(pid, "Proposta_Tecnica_Sem_Ref.txt", "text/plain", "Proposta sem referência.")

    result = apply_type_standards_for_project(pid)
    assert result["count"] == 1
    doc = db.get_document(pid, "Proposta_Tecnica_Sem_Ref.txt")
    assert doc["text_standard"] == "abnt_14724"
