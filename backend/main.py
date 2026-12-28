"""FastAPI application entrypoint."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.auth import router as auth_router
from api.health import router as health_router
from api.interview import router as interview_router
from api.process import router as process_router
from api.reel import router as reel_router
from api.upload import router as upload_router
from core.config import get_settings
from core.exceptions import register_exception_handlers


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    settings = get_settings()

    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Backend API for the AI-Native Autonomous Testimonial System: "
            "dynamic AI video interviews and automated 9:16 vertical reel generation."
        ),
        docs_url="/docs",
        redoc_url="/redoc",
    )

    register_exception_handlers(application)

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    application.include_router(health_router)
    application.include_router(auth_router)
    application.include_router(interview_router)
    application.include_router(upload_router)
    application.include_router(process_router)
    application.include_router(reel_router)

    @application.get("/", tags=["root"])
    async def root() -> dict[str, str]:
        return {
            "service": settings.app_name,
            "version": settings.app_version,
            "docs": "/docs",
            "health": "/health",
        }

    return application


app = create_app()
