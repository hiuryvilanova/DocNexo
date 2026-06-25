import os
import tempfile

import pytest
from fastapi.testclient import TestClient

# Usar banco temporário para testes
os.environ["DOCNEXO_SECRET_KEY"] = "test-secret-key-for-pytest-only-32chars"
os.environ["DOCNEXO_DEV_OFFLINE_LOGIN"] = "true"

import database as db
from main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def temp_db(monkeypatch):
    with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as f:
        db_path = f.name
    monkeypatch.setattr(db, "DB_PATH", db_path)
    db.init_db()
    yield
    try:
        os.unlink(db_path)
    except OSError:
        pass


def test_health():
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "healthy"


def test_register_and_login():
    res = client.post("/api/auth/register", json={"username": "testuser", "password": "secret123"})
    assert res.status_code == 200

    res = client.post("/api/auth/login", json={"username": "testuser", "password": "secret123"})
    assert res.status_code == 200
    data = res.json()
    assert "token" in data
    assert data["user"]["username"] == "testuser"
    assert len(data["token"]) > 20


def test_upload_and_list_documents():
    login = client.post("/api/auth/login", json={"username": "admin", "password": "admin"})
    token = login.json()["token"]
    headers = {"Authorization": f"Bearer {token}", "X-Project-ID": "1"}

    content = b"Conteudo de teste do documento tecnico."
    files = {"file": ("teste.txt", content, "text/plain")}
    res = client.post("/api/upload", files=files, headers=headers)
    assert res.status_code == 200
    assert res.json()["filename"] == "teste.txt"

    res = client.get("/api/documents", headers=headers)
    assert res.status_code == 200
    filenames = [d["filename"] for d in res.json()]
    assert "teste.txt" in filenames


def test_seed_demo_includes_spreadsheet():
    login = client.post("/api/auth/login", json={"username": "admin", "password": "admin"})
    token = login.json()["token"]
    headers = {"Authorization": f"Bearer {token}", "X-Project-ID": "1"}

    res = client.post("/api/documents/seed-demo", headers=headers)
    assert res.status_code == 200
    data = res.json()
    assert data["count"] == 4
    assert "Planilha_Acidentes_Operacionais_2025.xlsx" in data["seeded"]

    res = client.get("/api/documents", headers=headers)
    docs = {d["filename"]: d for d in res.json()}
    sheet = docs["Planilha_Acidentes_Operacionais_2025.xlsx"]
    assert sheet["has_data"] is True
    assert "sheet" in sheet["mime_type"]


def test_auto_analyze_text_document():
    login = client.post("/api/auth/login", json={"username": "admin", "password": "admin"})
    token = login.json()["token"]
    headers = {"Authorization": f"Bearer {token}", "X-Project-ID": "1"}

    files = {"file": ("analise_auto.txt", b"Proposta com prazo de 15 dias e cronograma de 45 dias.", "text/plain")}
    client.post("/api/upload", files=files, headers=headers)

    res = client.post("/api/documents/analise_auto.txt/analyze", headers=headers, json={})
    assert res.status_code == 200
    data = res.json()
    assert data["doc_type"] == "text"
    assert data["audit"]
    assert isinstance(data["gaps"], list)
    assert isinstance(data["writing_suggestions"], list)
    assert len(data["writing_suggestions"]) >= 1
    assert "win_probability" in data["predictive"]
    assert data["summary"]
    assert isinstance(data.get("revision_marks"), list)
    assert len(data["revision_marks"]) >= 1


def test_list_stored_analyses():
    login = client.post("/api/auth/login", json={"username": "admin", "password": "admin"})
    token = login.json()["token"]
    headers = {"Authorization": f"Bearer {token}", "X-Project-ID": "1"}

    files = {"file": ("stored_analysis.txt", b"Proposta com prazo de 15 dias.", "text/plain")}
    client.post("/api/upload", files=files, headers=headers)
    client.post("/api/documents/stored_analysis.txt/analyze", headers=headers, json={})

    res = client.get("/api/documents/analyses", headers=headers)
    assert res.status_code == 200
    analyses = res.json()
    assert any(a["filename"] == "stored_analysis.txt" for a in analyses)


def test_document_history_after_update():
    login = client.post("/api/auth/login", json={"username": "admin", "password": "admin"})
    token = login.json()["token"]
    headers = {"Authorization": f"Bearer {token}", "X-Project-ID": "1"}

    files = {"file": ("historico.txt", b"Versao 1", "text/plain")}
    client.post("/api/upload", files=files, headers=headers)
    client.put(
        "/api/documents/historico.txt",
        json={"text": "Versao 2"},
        headers=headers,
    )

    res = client.get("/api/documents/historico.txt/history", headers=headers)
    assert res.status_code == 200
    history = res.json()
    assert len(history) >= 2


def test_text_standards_catalog_and_document():
    login = client.post("/api/auth/login", json={"username": "admin", "password": "admin"})
    token = login.json()["token"]
    headers = {"Authorization": f"Bearer {token}", "X-Project-ID": "1"}

    res = client.get("/api/text-standards")
    assert res.status_code == 200
    items = res.json()["items"]
    assert any(i["id"] == "abnt_14724" for i in items)

    text = (
        "1 Introdução\n"
        "1.1 Contexto\n"
        "Desenvolvimento do documento.\n"
        "2 Conclusão\n"
        "Referências bibliográficas.\n"
    )
    files = {"file": ("norma_abnt.txt", text.encode("utf-8"), "text/plain")}
    client.post("/api/upload", files=files, headers=headers)

    res = client.post("/api/documents/apply-text-standards", headers=headers, json={})
    assert res.status_code == 200
    assert res.json()["count"] >= 1

    res = client.put(
        "/api/documents/norma_abnt.txt/text-standard",
        json={"text_standard": "abnt_14724"},
        headers=headers,
    )
    assert res.status_code == 200
    assert res.json()["effective_standard"] == "abnt_14724"

    res = client.get("/api/documents/text-standards/summary", headers=headers)
    assert res.status_code == 200
    summary = res.json()
    row = next(i for i in summary["items"] if i["filename"] == "norma_abnt.txt")
    assert row["text_standard"] == "abnt_14724"
    assert row["compliance"]["standard_id"] == "abnt_14724"
    assert row["compliance"]["score"] is not None
    assert "type_policy" in row
    assert row["type_policy"]["adoption_mode"] in ("catalog", "reference", "reference_partial")

    res = client.get("/api/document-type-standards")
    assert res.status_code == 200
    assert res.json()["total"] >= 7

    res = client.post("/api/documents/apply-type-standards", headers=headers, json={})
    assert res.status_code == 200
    assert "updated" in res.json()
