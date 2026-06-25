"""Testes de detecção de tipos de empreendimento."""

from utils.enterprise_sectors import detect_enterprise_sectors, list_enterprise_sectors


def test_list_all_sectors():
    items = list_enterprise_sectors()
    assert len(items) == 12
    ids = {i["id"] for i in items}
    assert ids == {
        "rodovia", "ferrovia", "ponte", "aeroporto", "porto",
        "uhe", "pch", "termoeletrica", "ufv", "lt_se",
        "datacenter", "componente_indigena",
    }


def test_detect_ferrovia_from_demo_filename():
    result = detect_enterprise_sectors("", "Edital_Concessao_Ferroviaria_2026.pdf")
    assert result["primary"]
    assert result["primary"]["id"] == "ferrovia"


def test_detect_uhe_content():
    text = """
    USINA HIDRELÉTRICA — UHE SERRA AZUL
    Barragem de concreto, reservatório e casa de força.
    Área inundada e vazão ecológica no rio.
    Programa de migração de peixes.
    """
    result = detect_enterprise_sectors(text, "EIA_UHE_Serra_Azul.pdf")
    assert result["primary"]["id"] == "uhe"
    assert result["primary"]["confidence"] >= 40


def test_detect_ufv():
    text = "Usina fotovoltaica UFV com painéis solares, inversores e parque solar de 150 MW."
    result = detect_enterprise_sectors(text, "RIMA_UFV_Solar.pdf")
    assert any(s["id"] == "ufv" for s in result["sectors"])


def test_detect_componente_indigena():
    text = """
    COMPONENTE INDÍGENA
    Terras indígenas na área de influência. Consulta à FUNAI.
    Comunidades indígenas e estudo etnográfico (PCIB).
    """
    result = detect_enterprise_sectors(text, "PCIB_Componente_Indigena.pdf")
    assert result["primary"]["id"] == "componente_indigena"


def test_detect_lt_se():
    text = "Linha de transmissão 500 kV, torres, faixa de servidão e subestação SE Norte."
    result = detect_enterprise_sectors(text, "EIA_LT_500kV.docx")
    assert any(s["id"] == "lt_se" for s in result["sectors"])
