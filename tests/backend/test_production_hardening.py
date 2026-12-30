import pytest
from fastapi.testclient import TestClient

from backend.app.core.config import Settings
from backend.app.main import app


def test_production_settings_reject_insecure_secret_and_wildcard_cors():
    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        Settings(
            ENVIRONMENT="production",
            SECRET_KEY="examora_super_secret_dev_jwt_key_2026_secure",
            BACKEND_CORS_ORIGINS=["https://examora.edu"],
        ).validate_production_security()

    with pytest.raises(RuntimeError, match="Wildcard"):
        Settings(
            ENVIRONMENT="production",
            SECRET_KEY="a" * 40,
            BACKEND_CORS_ORIGINS=["https://examora.edu", "*"],
        ).validate_production_security()


def test_production_settings_parse_comma_cors_and_disable_docs():
    cfg = Settings(
        ENVIRONMENT="production",
        SECRET_KEY="b" * 48,
        BACKEND_CORS_ORIGINS="https://examora.edu, https://admin.examora.edu",
    )
    cfg.validate_production_security()
    assert cfg.is_production is True
    assert cfg.docs_enabled is False
    assert cfg.effective_cors_origins() == ["https://examora.edu", "https://admin.examora.edu"]


def test_health_check_and_security_headers():
    client = TestClient(app)
    resp = client.get("/api/health")
    assert resp.status_code == 200
    payload = resp.json()
    assert payload["status"] == "healthy"
    assert payload["database"] == "connected"
    assert resp.headers.get("X-Content-Type-Options") == "nosniff"
    assert resp.headers.get("X-Frame-Options") == "DENY"
    assert resp.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"
