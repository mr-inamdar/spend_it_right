"""SQLAlchemy ORM models for Spend It Right."""

from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, Date, DateTime, Float, Integer, String, Text

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Campaign(Base):
    __tablename__ = "campaigns"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(160), nullable=False, index=True)
    brand_name = Column(String(120), nullable=False, default="")
    product_service = Column(String(160), nullable=False, default="")
    description = Column(Text, nullable=False, default="")
    objective = Column(String(60), nullable=False, default="Brand Awareness", index=True)
    category = Column(String(80), nullable=False, default="Lifestyle")
    status = Column(String(40), nullable=False, default="Active", index=True)
    budget = Column(Float, nullable=False)
    spent = Column(Float, nullable=False, default=0.0)
    target_audience = Column(String(160), nullable=False)
    target_location = Column(String(160), nullable=False, default="")
    preferred_platform = Column(String(60), nullable=False, default="Instagram", index=True)
    start_date = Column(Date, nullable=True)
    end_date = Column(Date, nullable=True)
    predicted_reach = Column(Integer, nullable=False, default=0)
    predicted_views = Column(Integer, nullable=False, default=0)
    actual_views = Column(Integer, nullable=False, default=0)
    roi_estimate = Column(Float, nullable=False, default=1.0)
    risk_level = Column(String(30), nullable=False, default="Low")
    workspace = Column(String(80), nullable=False, default="Apex Studio · Q4")
    is_demo = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=True)


class Influencer(Base):
    __tablename__ = "influencers"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False, index=True)
    handle = Column(String(100), nullable=False, unique=True)
    platform = Column(String(40), nullable=False)
    category = Column(String(80), nullable=False, index=True)
    followers = Column(Integer, nullable=False)
    engagement_rate = Column(Float, nullable=False)
    avg_views = Column(Integer, nullable=False)
    avg_likes = Column(Integer, nullable=True)
    avg_comments = Column(Integer, nullable=True)
    estimated_cost = Column(Float, nullable=False)
    audience_fit_score = Column(Float, nullable=False, default=80.0)
    risk_score = Column(Float, nullable=False, default=20.0)
    predicted_roi = Column(Float, nullable=False, default=2.2)
    analysed = Column(Boolean, nullable=False, default=True)
    is_demo = Column(Boolean, nullable=False, default=True)
    last_analysed_at = Column(DateTime, default=utcnow, nullable=True)


class PerformanceTrendPoint(Base):
    __tablename__ = "performance_trends"

    id = Column(Integer, primary_key=True, index=True)
    period = Column(String(30), nullable=False, unique=True)
    sort_order = Column(Integer, nullable=False, default=0)
    predicted_views = Column(Integer, nullable=False)
    actual_views = Column(Integer, nullable=False)
    spend = Column(Float, nullable=False)
    conversions = Column(Integer, nullable=False)
    engagement_rate = Column(Float, nullable=False)


class AIInsight(Base):
    __tablename__ = "ai_insights"

    id = Column(Integer, primary_key=True, index=True)
    kind = Column(String(40), nullable=False, index=True)  # trend | creator | risk | optimization
    title = Column(String(180), nullable=False)
    description = Column(Text, nullable=False)
    impact = Column(String(40), nullable=False, default="Medium")
    metric_label = Column(String(80), nullable=True)
    action_route = Column(String(80), nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)
