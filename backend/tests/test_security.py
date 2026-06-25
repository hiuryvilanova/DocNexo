import os
import tempfile

import pytest
from fastapi.testclient import TestClient

os.environ["DOCNEXO_SECRET_KEY"] = "test-secret-key-for-pytest-only-32chars"
os.environ["DOCNEXO_DEV_OFFLINE_LOGIN"] = "true"
os.environ["DOCNEXO_FS_OS_ACTIONS"] = "true"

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


def _auth_headers():
    login = client.post("/api/auth/login", json={"username": "admin", "password": "admin"})
    token = login.json()["token"]
    return {"Authorization": f"Bearer {token}", "X-Project-ID": "1"}


def test_legacy_numeric_token_rejected():
    headers = {"Authorization": "Bearer 1", "X-Project-ID": "1"}
    res = client.get("/api/documents", headers=headers)
    assert res.status_code == 401


def test_research_requires_auth():
    res = client.post("/api/research", json={"query": "NBR 10.151"})
    assert res.status_code == 401


def test_chat_requires_auth():
    res = client.post("/api/chat", json={"prompt": "teste"})
    assert res.status_code == 401


def test_upload_rejects_path_traversal():
    headers = _auth_headers()
    files = {"file": ("../../evil.txt", b"conteudo", "text/plain")}
    res = client.post("/api/upload", files=files, headers=headers)
    assert res.status_code == 400


def test_upload_rejects_disallowed_extension():
    headers = _auth_headers()
    files = {"file": ("malware.exe", b"MZ", "application/octet-stream")}
    res = client.post("/api/upload", files=files, headers=headers)
    assert res.status_code == 400


def test_register_weak_password_rejected():
    res = client.post("/api/auth/register", json={"username": "weakuser", "password": "123"})
    assert res.status_code == 422


def test_reference_standard_toggle():
    headers = _auth_headers()
    files = {"file": ("padrao_ref.txt", b"Proposta modelo com PAE e cronograma detalhado.", "text/plain")}
    client.post("/api/upload", files=files, headers=headers)

    res = client.put(
        "/api/documents/padrao_ref.txt/reference-standard",
        headers={**headers, "Content-Type": "application/json"},
        json={"is_reference": True, "reference_note": "Proposta homologada 2024"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["is_reference_standard"] is True
    assert "homologada" in data["reference_note"]

    res = client.get("/api/documents/reference-standards", headers=headers)
    assert res.status_code == 200
    items = res.json()["items"]
    assert any(i["filename"] == "padrao_ref.txt" for i in items)

    res = client.get("/api/documents", headers=headers)
    doc = next(d for d in res.json() if d["filename"] == "padrao_ref.txt")
    assert doc["is_reference_standard"] is True


def test_documents_activity_lists_altered():
    headers = _auth_headers()
    files = {"file": ("ativo_doc.txt", b"Versao inicial do documento.", "text/plain")}
    client.post("/api/upload", files=files, headers=headers)

    client.put(
        "/api/documents/ativo_doc.txt",
        headers={**headers, "Content-Type": "application/json"},
        json={"text": "Versao editada com mais conteudo tecnico."},
    )

    res = client.get("/api/documents/activity", headers=headers)
    assert res.status_code == 200
    data = res.json()
    assert data["total"] >= 1
    item = next(i for i in data["items"] if i["filename"] == "ativo_doc.txt")
    assert item["is_altered"] is True
    assert item["version_count"] >= 2
    assert item["last_edited_at"]
    assert "ativo_doc.txt" in [a["filename"] for a in data["altered"]]
