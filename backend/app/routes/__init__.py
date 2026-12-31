"""FastAPI route modules package."""

from app.routes.dashboard import router as dashboard_router
from app.routes.health import router as health_router

__all__ = ["health_router", "dashboard_router"]
