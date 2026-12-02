import pytest
from fastapi.testclient import TestClient

from backend.db import build
from backend.main import app


@pytest.fixture
def client(tmp_path, monkeypatch):
    """A client for the backend, on a fresh database of its own."""
    path = tmp_path / "undercover.db"
    monkeypatch.setenv("UNDERCOVER_DB", str(path))
    build(path)
    return TestClient(app)
