"""Testes de inferência e certificação de perfis de documento."""

import os

import pytest
from fastapi.testclient import TestClient

os.environ["DOCNEXO_SECRET_KEY"] = "test-secret-key-for-pytest-only"
os.environ["DOCNEXO_DEV_OFFLINE_LOGIN"] = "true"

import database as db
from main import app
from utils.document_profiles import certify_profile, infer_document_profile

client = TestClient(app)

DEMO_FILES = {
    "Edital_Concessao_Ferroviaria_2026.pdf": "edital",
    "Proposta_Tecnica_NexoEngenharia_v1.docx": "proposta",
    "Proposta_Tecnica_NexoEngenharia_v2_Revisada.docx": "proposta",
    "Planilha_Acidentes_Operacionais_2025.xlsx": "planilha",
}


@pytest.fixture(autouse=True)
def temp_db(monkeypatch, tmp_path):
    db_path = str(tmp_path / "profiles.db")
    monkeypatch.setattr(db, "DB_PATH", db_path)
    db.init_db()
    yield


def _auth_headers():
    login = client.post("/api/auth/login", json={"username": "admin", "password": "admin"})
    token = login.json()["token"]
    return {"Authorization": f"Bearer {token}", "X-Project-ID": "1"}


@pytest.mark.parametrize("filename,expected", list(DEMO_FILES.items()))
def test_infer_demo_profiles(filename, expected):
    assert infer_document_profile(filename) == expected


def test_infer_plano_profile():
    assert infer_document_profile("Plano_Emergencia_PAE.docx") == "plano"
    assert infer_document_profile("PRAD_Area_Degradada.pdf") == "plano"


def test_infer_licenciamento_profile():
    assert infer_document_profile("EIA_Empreendimento_Ferroviario.pdf") == "licenciamento"
    assert infer_document_profile("RIMA_Sintese_Publica.docx") == "licenciamento"
    assert infer_document_profile("Estudo_Impacto_Ambiental_v2.pdf") == "licenciamento"


def test_infer_termo_referencia_profile():
    assert infer_document_profile("Termo_Referencia_Tecnico_2026.pdf") == "termo_referencia"
    assert infer_document_profile("TR_Servicos_Ambientais.docx") == "termo_referencia"
    assert infer_document_profile("termo_de_referencia_licitacao.pdf") == "termo_referencia"


def test_infer_edital_separate_from_tr():
    assert infer_document_profile("Edital_Concessao_Ferroviaria_2026.pdf") == "edital"
    assert infer_document_profile("Edital_Pregao_Eletronico.pdf") == "edital"


def test_infer_texto_fallback():
    assert infer_document_profile("relatorio_tecnico_geral.txt") == "texto"


def test_certify_all_demo_profiles_after_seed_and_analyze():
    headers = _auth_headers()

    res = client.post("/api/documents/seed-demo", headers=headers)
    assert res.status_code == 200
    seeded = res.json()["seeded"]

    for filename in seeded:
        analyze = client.post(f"/api/documents/{filename}/analyze", headers=headers, json={})
        assert analyze.status_code == 200, f"Falha ao analisar {filename}: {analyze.text}"
        data = analyze.json()
        expected_profile = DEMO_FILES[filename]
        assert data.get("profile") == expected_profile, filename
        cert = certify_profile(expected_profile, data)
        assert cert["certified"], f"{filename} ({expected_profile}): {cert['checks']}"

    certify_res = client.get("/api/documents/profiles/certify", headers=headers)
    assert certify_res.status_code == 200
    report = certify_res.json()
    assert report["total_documents"] == 4
    assert report["certified_documents"] == 4
    assert report["all_certified"] is True

    profile_ids = {p["profile"] for p in report["profiles"]}
    assert profile_ids == {"edital", "proposta", "planilha"}
    assert all(p["all_certified"] for p in report["profiles"])

    docs = client.get("/api/documents", headers=headers).json()
    for doc in docs:
        assert doc["profile"] == DEMO_FILES[doc["filename"]]
