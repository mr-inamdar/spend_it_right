"""Spend It Right — FastAPI application entry point."""

import os
from contextlib import asynccontextmanager
from typing import AsyncGenerator

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import SessionLocal, init_db
from app.routes import dashboard_router, health_router
from app.services.seed import seed_demo_data

load_dotenv()

APP_NAME = os.getenv("APP_NAME", "Spend It Right API")
APP_VERSION = os.getenv("APP_VERSION", "0.2.0")
ALLOWED_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]
# Optional regex for preview deployments (e.g. ^https://.*\.vercel\.app$)
ALLOWED_ORIGIN_REGEX = os.getenv("ALLOWED_ORIGIN_REGEX", "").strip() or None


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None, None]:
    """Initialize database schema and seed demo data on startup."""
    init_db()
    with SessionLocal() as db:
        seed_demo_data(db)
    yield


app = FastAPI(
    title=APP_NAME,
    version=APP_VERSION,
    description=(
        "AI-powered creator campaign investment planning platform API. "
        "Includes dashboard analytics, campaigns, influencers, budget optimizer, and AI agents."
    ),
    lifespan=lifespan,
)

cors_kwargs: dict = {
    "allow_origins": ALLOWED_ORIGINS,
    "allow_credentials": True,
    "allow_methods": ["*"],
    "allow_headers": ["*"],
}
if ALLOWED_ORIGIN_REGEX:
    cors_kwargs["allow_origin_regex"] = ALLOWED_ORIGIN_REGEX

app.add_middleware(CORSMiddleware, **cors_kwargs)

app.include_router(health_router, prefix="/api")
app.include_router(dashboard_router, prefix="/api")


@app.get("/", tags=["Root"])
def read_root() -> dict:
    """Basic API discovery endpoint."""
    return {
        "name": APP_NAME,
        "version": APP_VERSION,
        "status": "online",
        "health_url": "/api/health",
        "docs_url": "/docs",
    }
