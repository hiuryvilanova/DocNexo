"""Testes do motor de análise de precisão."""

from services.precision_analysis import (
    analyze_document_precision,
    findings_to_audit_markdown,
    findings_to_gaps_list,
)


DEMO_V1 = """
O PAE prevê combate a incêndios de pequenas proporções.
O cronograma estima que a supressão de vegetação dure 15 dias.
No Anexo IV o prazo de supressão é de 45 dias.
Toda a movimentação será realizada com frota própria da contratada.
Prevê-se locação Sinapi 88316 para retroescavadeiras.
Será feito o monitoramento de ruído conforme as normas da ABNT.
"""


def test_detects_15_vs_45_contradiction():
    result = analyze_document_precision(DEMO_V1)
    titles = [f["title"] for f in result["findings"]]
    assert any("15" in t or "prazo" in t.lower() for t in titles)
    assert result["overall_confidence"] >= 0.8


def test_detects_frota_sinapi():
    result = analyze_document_precision(DEMO_V1)
    assert any("frota" in f["title"].lower() for f in result["contradictions"])


def test_weak_monitoring_abnt():
    result = analyze_document_precision(DEMO_V1)
    assert any(f["category"] == "weak_evidence" for f in result["findings"])


def test_audit_includes_confidence():
    precision = analyze_document_precision(DEMO_V1)
    md = findings_to_audit_markdown(precision)
    assert "Confiança da análise" in md
    assert "evidências" in md.lower()


def test_gaps_from_precision():
    precision = analyze_document_precision(DEMO_V1)
    gaps = findings_to_gaps_list(precision)
    assert len(gaps) >= 1
    assert gaps[0].get("modulo")
