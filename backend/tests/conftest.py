import os
import tempfile

import pytest
from fastapi.testclient import TestClient

os.environ["DOCNEXO_SECRET_KEY"] = "test-secret-key-for-pytest-only"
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


@pytest.fixture
def client_auth():
    login = client.post("/api/auth/login", json={"username": "admin", "password": "admin"})
    token = login.json()["token"]
    headers = {"Authorization": f"Bearer {token}", "X-Project-ID": "1"}

    class AuthClient:
        def get(self, url, **kwargs):
            h = {**headers, **kwargs.pop("headers", {})}
            return client.get(url, headers=h, **kwargs)

        def post(self, url, **kwargs):
            h = {**headers, **kwargs.pop("headers", {})}
            return client.post(url, headers=h, **kwargs)

    return AuthClient()
