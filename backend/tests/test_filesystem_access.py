import os
import tempfile

import pytest


def test_filesystem_import_stores_source_path(client_auth, monkeypatch, tmp_path):
    sample = tmp_path / "local_doc.txt"
    sample.write_text("Documento importado direto do disco local.", encoding="utf-8")

    res = client_auth.post(
        "/api/fs/import",
        json={"paths": [str(sample)], "recursive": False},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["total_imported"] == 1
    assert data["imported"][0]["source_path"] == str(sample)

    docs = client_auth.get("/api/documents").json()
    doc = next(d for d in docs if d["filename"] == "local_doc.txt")
    assert doc["source_path"] == str(sample)


def test_filesystem_preview(client_auth, tmp_path):
    sample = tmp_path / "preview_me.txt"
    sample.write_text("Conteudo de preview local", encoding="utf-8")

    res = client_auth.get("/api/fs/preview", params={"path": str(sample)})
    assert res.status_code == 200
    data = res.json()
    assert "preview local" in data["text"]
    assert data["filename"] == "preview_me.txt"


def test_reveal_source_endpoint(client_auth, monkeypatch, tmp_path):
    sample = tmp_path / "reveal_me.txt"
    sample.write_text("teste reveal", encoding="utf-8")

    client_auth.post("/api/fs/import", json={"paths": [str(sample)], "recursive": False})

    called = []

    def fake_reveal(path):
        called.append(path)
        return {"path": path, "action": "reveal"}

    monkeypatch.setattr("routers.documents.fs.reveal_in_os", fake_reveal)

    res = client_auth.post("/api/documents/reveal_me.txt/reveal-source")
    assert res.status_code == 200
    assert called == [str(sample)]
