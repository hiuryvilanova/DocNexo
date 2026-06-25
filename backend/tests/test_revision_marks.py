"""Testes para marcas de revisão no texto."""

from services.revision_marks import build_revision_marks


def test_detects_prazo_contradiction():
    text = "Supressão em 15 dias. Cronograma geral: 45 dias."
    marks = build_revision_marks(text)
    phrases = [m["text"] for m in marks]
    assert "15 dias" in phrases
    assert any(m["type"] == "contradiction" for m in marks)


def test_detects_frota_sinapi():
    text = "Movimentação com frota própria e locação Sinapi 88316."
    marks = build_revision_marks(text)
    assert any(m["text"] == "frota própria" for m in marks)
    assert any(m["severity"] == "alta" for m in marks)


def test_detects_weak_evidence():
    text = "Prevê combate a incêndios de pequenas proporções nas frentes."
    marks = build_revision_marks(text)
    assert any("incêndios" in m["text"] or "incendios" in m["text"].lower() for m in marks)


def test_empty_text_returns_empty():
    assert build_revision_marks("") == []
    assert build_revision_marks("   ") == []
