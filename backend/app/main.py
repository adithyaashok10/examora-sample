import os
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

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


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure database tables and initial demonstration seeds exist
    db = SessionLocal()
    try:
        init_db(db)
    finally:
        db.close()
    yield


ensure_sqlite_schema()

app = FastAPI(
    title="Examora API",
    description="AI-Assisted Accessible Digital Examination Platform Backend API adhering to WCAG 2.2 AA standards.",
    version=settings.PROJECT_VERSION,
    lifespan=lifespan,
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json"
)

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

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
    return {
        "status": "healthy",
        "platform": settings.PROJECT_NAME,
        "version": settings.PROJECT_VERSION,
        "ai_mode": "demo" if settings.AI_DEMO_MODE or not settings.AI_API_KEY else "live",
        "accessibility_engine": "WCAG 2.2 AA Rule-Based & AI-Assisted"
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.app.main:app", host="0.0.0.0", port=8000, reload=True)
