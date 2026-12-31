"""Pydantic schemas for health and system status endpoints."""

from pydantic import BaseModel


class DatabaseStatus(BaseModel):
    status: str
    dialect: str
    latency_ms: float
    error: str | None = None


class StackVersions(BaseModel):
    python: str
    fastapi: str
    pandas: str
    numpy: str
    scikit_learn: str


class HealthResponse(BaseModel):
    status: str
    app_name: str
    version: str
    environment: str
    timestamp: str
    database: DatabaseStatus
    stack: StackVersions
