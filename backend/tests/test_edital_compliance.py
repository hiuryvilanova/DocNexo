"""Testes de conformidade com edital/TR."""

import database as db
from services.edital_compliance import (
    build_annotations_from_matrix,
    resolve_linked_exigencia,
    build_compliance_status,
    list_exigencia_documents,
    list_batch_edital_targets,
)


def _new_project(name: str) -> int:
    db.ensure_offline_admin_user()
    return db.create_project(1, name)["id"]


def _seed(pid: int, filename: str, mime: str, text: str):
    db.add_document(pid, filename, mime, len(text.encode("utf-8")), f"/tmp/{filename}", text)


def test_build_annotations_categorizes_status():
    items = [
        {"exigencia": "Item A", "atendido": "Sim", "local": "Cap 1", "evidencia": "Ok", "risco": "Nenhum", "sugestao": "Nenhuma"},
        {"exigencia": "Item B", "atendido": "Parcialmente", "evidencia": "Fraco", "risco": "Médio", "sugestao": "Detalhar"},
        {"exigencia": "Item C", "atendido": "Não", "evidencia": "Ausente", "risco": "Alto", "sugestao": "Incluir seção"},
    ]
    anns = build_annotations_from_matrix(items)
    assert len(anns) == 3
    assert anns[0]["type"] == "ok"
    assert anns[1]["type"] == "partial"
    assert anns[2]["type"] == "non_compliant"
    assert anns[2]["nota"]


def test_resolve_linked_exigencia_needs_edital_when_missing():
    pid = _new_project("Sem edital")
    _seed(pid, "Proposta_Tecnica.txt", "text/plain", "Proposta sem edital.")

    linked = resolve_linked_exigencia(pid, "Proposta_Tecnica.txt", "proposta", None)
    assert linked["filename"] is None
    assert linked["needs_association"] is True

    status = build_compliance_status(pid, "Proposta_Tecnica.txt", "proposta", None)
    assert status["needs_edital"] is True
    assert "Envie" in status["message"]


def test_resolve_linked_exigencia_auto_detects_edital():
    pid = _new_project("Com edital")
    _seed(pid, "Edital_Licitacao.pdf", "application/pdf", "Edital de licitação com exigências técnicas.")
    _seed(pid, "Proposta_Tecnica.txt", "text/plain", "Proposta técnica.")

    linked = resolve_linked_exigencia(pid, "Proposta_Tecnica.txt", "proposta", None)
    assert linked["filename"] == "Edital_Licitacao.pdf"
    assert linked["source"] == "auto_detected"

    exigencias = list_exigencia_documents(pid)
    assert len(exigencias) == 1


def test_project_default_exigencia_takes_priority():
    pid = _new_project("Default edital")
    _seed(pid, "Edital_A.pdf", "application/pdf", "Edital A.")
    _seed(pid, "Termo_Referencia.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "TR.")
    _seed(pid, "Proposta.txt", "text/plain", "Proposta.")
    db.set_project_default_exigencia(pid, "Termo_Referencia.docx")

    linked = resolve_linked_exigencia(pid, "Proposta.txt", "proposta", None)
    assert linked["filename"] == "Termo_Referencia.docx"
    assert linked["source"] == "project_default"


def test_list_batch_edital_targets_pending_verification():
    pid = _new_project("Batch targets")
    _seed(pid, "Edital.pdf", "application/pdf", "Edital com exigências.")
    _seed(pid, "Proposta_A.txt", "text/plain", "Proposta A.")
    _seed(pid, "Proposta_B.txt", "text/plain", "Proposta B.")

    targets = list_batch_edital_targets(pid)
    assert "Proposta_A.txt" in targets
    assert "Proposta_B.txt" in targets
    assert "Edital.pdf" not in targets


def test_list_batch_edital_targets_empty_without_exigencia():
    pid = _new_project("Sem exigencia batch")
    _seed(pid, "Proposta.txt", "text/plain", "Só proposta.")
    assert list_batch_edital_targets(pid) == []
