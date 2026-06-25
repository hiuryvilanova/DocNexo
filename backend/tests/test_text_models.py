"""Testes de detecção de tipos e modelos de texto."""

from utils.text_models import detect_text_models, list_text_models


def test_list_text_models():
    items = list_text_models()
    assert len(items) >= 15
    ids = {i["id"] for i in items}
    assert "proposta_tecnica" in ids
    assert "pae_plano_emergencia" in ids


def test_detect_termo_referencia_content():
    text = """
    TERMO DE REFERÊNCIA
    1. OBJETO DA CONTRATAÇÃO
    O presente termo de referência define o escopo e as especificações.
    2. JUSTIFICATIVA
    3. CRITÉRIOS DE JULGAMENTO
    Especificações técnicas mensuráveis e obrigações do contratado.
    """
    result = detect_text_models(text, "Documento_Licitacao.pdf", "termo_referencia")
    assert result["primary"]["id"] == "termo_referencia"


def test_detect_edital_content():
    text = """
    EDITAL DE LICITAÇÃO
 1. OBJETO
 O presente edital tem por objeto a contratação de serviços.
 2. HABILITAÇÃO
 Documentos de habilitação conforme Lei 14.133.
 3. PROPOSTA E PRAZOS
 """
    result = detect_text_models(text, "Edital_Concessao.pdf", "edital")
    assert result["primary"]
    assert result["primary"]["id"] == "edital_licitacao"
    assert len(result["models"]) >= 1


def test_detect_proposta_and_abnt_signals():
    text = """
    PROPOSTA TÉCNICA
 1 Introdução
 1.1 Contexto
 Metodologia de execução e equipe técnica qualificada.
 2 Metodologia
 Cronograma de atividades e atendimento ao edital.
 3 Conclusão
 Referências bibliográficas.
 """
    result = detect_text_models(text, "Proposta_Tecnica_v1.docx", "proposta")
    ids = {m["id"] for m in result["models"]}
    assert "proposta_tecnica" in ids or "relatorio_tecnico" in ids
    assert result["suggested_standard"]


def test_detect_pae():
    text = """
    PLANO DE ATENDIMENTO A EMERGÊNCIAS
 Cenários de emergência e acionamento da equipe de resposta.
 Procedimentos de comunicação e contingência operacional.
 """
    result = detect_text_models(text, "Plano_Emergencia.docx", "plano")
    assert result["primary"]["id"] == "pae_plano_emergencia"


def test_detect_planilha_profile():
    result = detect_text_models("", "dados.xlsx", "planilha")
    assert result["primary"]["id"] == "planilha_operacional"


def test_detect_eia_rima_licenciamento():
    text = """
    ESTUDO DE IMPACTO AMBIENTAL — EIA
    1. CARACTERIZAÇÃO DO EMPREENDIMENTO
    2. DIAGNÓSTICO AMBIENTAL
    2.1 Meio físico
    2.2 Meio biótico
    2.3 Meio socioeconômico
    3. AVALIAÇÃO DOS IMPACTOS AMBIENTAIS
    4. MEDIDAS MITIGADORAS E COMPENSATÓRIAS
    5. PROGRAMA DE MONITORAMENTO AMBIENTAL

    RELATÓRIO DE IMPACTO AMBIENTAL — RIMA
    SUMÁRIO EXECUTIVO
    Este relatório sintetiza o EIA para o processo de licenciamento ambiental,
    apresentando os impactos e as medidas para proteger o meio ambiente.
    """
    result = detect_text_models(text, "EIA_RIMA_Empreendimento.pdf", "licenciamento")
    ids = {m["id"] for m in result["models"]}
    assert "eia_estudo" in ids or "rima_relatorio" in ids or "eia_rima" in ids
    assert result["suggested_standard"] == "eia_rima_conama"
    assert result["primary"]["confidence"] >= 40
