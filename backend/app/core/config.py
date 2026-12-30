import json
import os
from typing import List, Optional
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_DEFAULT_DEV_SECRET_KEY = "examora_super_secret_dev_jwt_key_2026_secure"


class Settings(BaseSettings):
    PROJECT_NAME: str = "Examora"
    PROJECT_VERSION: str = "1.0.0"
    API_PREFIX: str = "/api"

    # Environment & Host
    DEBUG: bool = True
    ENVIRONMENT: str = "development"
    ENABLE_OPENAPI_DOCS: Optional[bool] = None
    TRUST_PROXY_HEADERS: bool = True

    # Security & JWT
    SECRET_KEY: str = os.getenv("SECRET_KEY", _DEFAULT_DEV_SECRET_KEY)
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours

    # Database & Connection Pool
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./examora.db")
    DB_POOL_SIZE: int = 10
    DB_MAX_OVERFLOW: int = 20

    # CORS (supports JSON list or comma-separated origins via BACKEND_CORS_ORIGINS env var)
    BACKEND_CORS_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://localhost:8080",
    ]

    # Storage & Uploads
    UPLOAD_DIR: str = os.getenv("UPLOAD_DIR", os.path.join(os.path.dirname(os.path.dirname(__file__)), "uploads"))
    TESSDATA_DIR: str = os.getenv("TESSDATA_DIR", os.path.join(os.path.dirname(os.path.dirname(__file__)), "tessdata"))
    MAX_UPLOAD_SIZE_MB: int = 15
    ALLOWED_EXTENSIONS: List[str] = [".pdf", ".docx"]

    # Logging & Error Monitoring
    LOG_LEVEL: str = os.getenv("LOG_LEVEL", "INFO")
    LOG_FILE: str = os.getenv("LOG_FILE", "")
    SENTRY_DSN: str = os.getenv("SENTRY_DSN", "")

    # AI Engine Configuration
    AI_PROVIDER: str = os.getenv("AI_PROVIDER", "gemini")
    AI_API_KEY: str = os.getenv("AI_API_KEY", "")
    AI_MODEL: str = os.getenv("AI_MODEL", "gemini-1.5-pro")
    AI_DEMO_MODE: bool = os.getenv("AI_DEMO_MODE", "true").lower() in ("true", "1", "t")

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @field_validator("BACKEND_CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, v):
        if isinstance(v, str):
            raw = v.strip()
            if not raw:
                return []
            if raw.startswith("["):
                return json.loads(raw)
            return [origin.strip() for origin in raw.split(",") if origin.strip()]
        return v

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.strip().lower() in ("prod", "production")

    @property
    def docs_enabled(self) -> bool:
        if self.ENABLE_OPENAPI_DOCS is not None:
            return self.ENABLE_OPENAPI_DOCS
        return not self.is_production

    def effective_cors_origins(self) -> List[str]:
        origins = list(self.BACKEND_CORS_ORIGINS)
        if self.is_production:
            return [o for o in origins if o != "*"]
        return origins

    def validate_production_security(self) -> None:
        if not self.is_production:
            return
        if not self.SECRET_KEY or self.SECRET_KEY == _DEFAULT_DEV_SECRET_KEY or len(self.SECRET_KEY) < 32:
            raise RuntimeError(
                "SECURITY ERROR: In production (ENVIRONMENT=production), SECRET_KEY must be set to a unique random secret of at least 32 characters."
            )
        if "*" in self.BACKEND_CORS_ORIGINS:
            raise RuntimeError(
                "SECURITY ERROR: Wildcard '*' CORS origin is disallowed in production when allow_credentials=True."
            )


settings = Settings()
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
if os.path.isdir(settings.TESSDATA_DIR):
    os.environ["TESSDATA_PREFIX"] = os.path.abspath(settings.TESSDATA_DIR)
