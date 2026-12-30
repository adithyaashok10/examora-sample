import logging
import os
import time
from contextlib import asynccontextmanager
from logging.handlers import RotatingFileHandler

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from backend.app.core.config import settings
from backend.app.database.session import SessionLocal
from backend.app.database.init_db import init_db, ensure_sqlite_schema
from backend.app.api.auth import router as auth_router
from backend.app.api.student import router as student_router
from backend.app.api.exams import router as exams_router
from backend.app.api.questions import router as questions_router
from backend.app.api.documents import router as documents_router
from backend.app.api.accessibility import router as accessibility_router
from backend.app.api.ai import router as ai_router
from backend.app.api.submissions import router as submissions_router
from backend.app.api.admin import router as admin_router


def _configure_logging() -> logging.Logger:
    level = getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO)
    fmt = logging.Formatter("%(asctime)s | %(levelname)s | %(name)s | %(message)s")
    root_logger = logging.getLogger("examora")
    root_logger.setLevel(level)

    if not root_logger.handlers:
        stream_handler = logging.StreamHandler()
        stream_handler.setFormatter(fmt)
        root_logger.addHandler(stream_handler)

        if settings.LOG_FILE:
            log_dir = os.path.dirname(os.path.abspath(settings.LOG_FILE))
            if log_dir:
                os.makedirs(log_dir, exist_ok=True)
            file_handler = RotatingFileHandler(
                settings.LOG_FILE,
                maxBytes=5 * 1024 * 1024,
                backupCount=5,
                encoding="utf-8",
            )
            file_handler.setFormatter(fmt)
            root_logger.addHandler(file_handler)

    return root_logger


logger = _configure_logging()

if settings.SENTRY_DSN:
    try:
        import sentry_sdk  # type: ignore

        sentry_sdk.init(
            dsn=settings.SENTRY_DSN,
            environment=settings.ENVIRONMENT,
            release=f"examora-backend@{settings.PROJECT_VERSION}",
            traces_sample_rate=0.2 if settings.is_production else 1.0,
        )
        logger.info("Sentry error monitoring initialized.")
    except ImportError:
        logger.warning("SENTRY_DSN configured but sentry-sdk package is not installed.")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.validate_production_security()
    db = SessionLocal()
    try:
        init_db(db)
    finally:
        db.close()
    logger.info(
        "Examora backend started (env=%s, docs=%s, upload_dir=%s)",
        settings.ENVIRONMENT,
        settings.docs_enabled,
        settings.UPLOAD_DIR,
    )
    yield


ensure_sqlite_schema()

app = FastAPI(
    title="Examora API",
    description="AI-Assisted Accessible Digital Examination Platform Backend API adhering to WCAG 2.2 AA standards.",
    version=settings.PROJECT_VERSION,
    lifespan=lifespan,
    docs_url="/api/docs" if settings.docs_enabled else None,
    redoc_url="/api/redoc" if settings.docs_enabled else None,
    openapi_url="/api/openapi.json" if settings.docs_enabled else None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.effective_cors_origins(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)


@app.middleware("http")
async def request_logging_and_security_headers(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    duration_ms = (time.perf_counter() - start) * 1000.0

    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    if settings.is_production:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"

    logger.info("%s %s -> %s (%.1fms)", request.method, request.url.path, response.status_code, duration_ms)
    return response


@app.exception_handler(Exception)
async def global_unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled exception on %s %s: %s", request.method, request.url.path, exc)
    detail = "Internal server error" if settings.is_production else str(exc)
    return JSONResponse(status_code=500, content={"detail": detail})


# Include API Routers under /api
app.include_router(auth_router, prefix=settings.API_PREFIX)
app.include_router(student_router, prefix=settings.API_PREFIX)
app.include_router(exams_router, prefix=settings.API_PREFIX)
app.include_router(questions_router, prefix=settings.API_PREFIX)
app.include_router(documents_router, prefix=settings.API_PREFIX)
app.include_router(accessibility_router, prefix=settings.API_PREFIX)
app.include_router(ai_router, prefix=settings.API_PREFIX)
app.include_router(submissions_router, prefix=settings.API_PREFIX)
app.include_router(admin_router, prefix=settings.API_PREFIX)

# Static files for extracted document images and page previews
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=settings.UPLOAD_DIR), name="uploads")


@app.get("/api/health", tags=["Health"])
def health_check():
    db_ok = False
    db = SessionLocal()
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
    except Exception as exc:
        logger.error("Health check DB ping failed: %s", exc)
    finally:
        db.close()

    return {
        "status": "healthy" if db_ok else "degraded",
        "database": "connected" if db_ok else "unreachable",
        "environment": settings.ENVIRONMENT,
        "platform": settings.PROJECT_NAME,
        "version": settings.PROJECT_VERSION,
        "ai_mode": "demo" if settings.AI_DEMO_MODE or not settings.AI_API_KEY else "live",
        "accessibility_engine": "WCAG 2.2 AA Rule-Based & AI-Assisted",
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "backend.app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=not settings.is_production,
        proxy_headers=settings.TRUST_PROXY_HEADERS,
    )
