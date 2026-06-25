"""Testes de passos por tema de documento."""

import database as db
from utils.theme_progress import (
    build_document_theme_steps,
    build_theme_progress_summary,
    DOCUMENT_THEMES,
)


def _new_project(name: str) -> int:
    db.ensure_offline_admin_user()
    return db.create_project(1, name)["id"]


def _seed(pid: int, filename: str, mime: str, text: str):
    db.add_document(pid, filename, mime, len(text.encode("utf-8")), f"/tmp/{filename}", text)


def test_theme_steps_include_action():
    from utils.theme_progress import _eval_step

    step = _eval_step("edital_verified", {"filename": "x.pdf", "profile": "proposta"}, None, None)
    assert step.get("action") == "edital"
    assert step["status"] == "pending"


def test_theme_for_edital():
    pid = _new_project("Tema edital")
    _seed(pid, "Edital_Licitacao.pdf", "application/pdf", "Edital de licitação com regras e prazos.")
    db.set_project_default_exigencia(pid, "Edital_Licitacao.pdf")

    summary = build_theme_progress_summary(pid)
    assert summary["total_documents"] == 1
    theme = summary["themes"][0]
    assert theme["id"] == "licitacao_exigencia"
    assert theme["document_count"] == 1
    default_step = next(s for s in theme["aggregate_steps"] if s["id"] == "project_default")
    assert default_step["done_count"] == 1


def test_theme_for_proposta_with_steps():
    pid = _new_project("Tema proposta")
    _seed(pid, "Edital.pdf", "application/pdf", "Edital.")
    _seed(pid, "Proposta_Tecnica.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "Proposta técnica com metodologia.")
    db.save_document_analysis(pid, "Proposta_Tecnica.docx", {
        "profile": "proposta",
        "doc_type": "text",
        "gaps": [{"modulo": "PAE", "severidade": "Alta"}],
        "analyzed_at": "2026-01-01T00:00:00",
        "edital_compliance": {
            "linked_exigencia": "Edital.pdf",
            "annotations": [{"type": "ok", "exigencia": "Item 1"}],
            "score": 80,
            "needs_verification": False,
        },
    })

    proposta_doc = next(d for d in db.list_documents(pid) if d["filename"] == "Proposta_Tecnica.docx")
    doc_steps = build_document_theme_steps(
        pid,
        proposta_doc,
        db.get_document_analysis_record(pid, "Proposta_Tecnica.docx"),
        None,
    )
    assert doc_steps["theme_id"] == "proposta"
    assert doc_steps["steps_done"] >= 3
    verified = next(s for s in doc_steps["steps"] if s["id"] == "edital_verified")
    assert verified["done"] is True


def test_empty_themes_not_listed():
    pid = _new_project("Só planilha")
    _seed(pid, "Dados.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "")
    summary = build_theme_progress_summary(pid)
    theme_ids = {t["id"] for t in summary["themes"]}
    assert "planilha" in theme_ids
    assert "proposta" not in theme_ids
