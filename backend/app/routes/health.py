"""Health-check and system diagnostics routes."""

import importlib.metadata
import os
import platform
from datetime import datetime, timezone

from fastapi import APIRouter

from app.database import check_database_connection
from app.schemas.health import DatabaseStatus, HealthResponse, StackVersions

router = APIRouter(tags=["Health"])


def _get_package_version(package_name: str) -> str:
    """Read installed package version without heavy runtime imports."""
    try:
        return importlib.metadata.version(package_name)
    except importlib.metadata.PackageNotFoundError:
        return "not-installed"


@router.get("/health", response_model=HealthResponse, summary="API and database health check")
def get_health() -> HealthResponse:
    """Return live status for the API server, SQLite database, and ML stack."""
    db_status = check_database_connection()
    overall_status = "healthy" if db_status["status"] == "connected" else "degraded"

    return HealthResponse(
        status=overall_status,
        app_name=os.getenv("APP_NAME", "Spend It Right API"),
        version=os.getenv("APP_VERSION", "0.1.0"),
        environment=os.getenv("ENVIRONMENT", "development"),
        timestamp=datetime.now(timezone.utc).isoformat(),
        database=DatabaseStatus(**db_status),
        stack=StackVersions(
            python=platform.python_version(),
            fastapi=_get_package_version("fastapi"),
            pandas=_get_package_version("pandas"),
            numpy=_get_package_version("numpy"),
            scikit_learn=_get_package_version("scikit-learn"),
        ),
    )
