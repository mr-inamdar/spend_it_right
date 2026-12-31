"""Pydantic schemas for dashboard, campaigns, influencers, AI agents, and optimizer."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class CampaignBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=160)
    category: str = Field(default="Tech & AI", max_length=80)
    status: Literal["Active", "Planning", "Optimizing", "Completed", "Paused"] = "Planning"
    budget: float = Field(..., gt=0, le=10_000_000)
    target_audience: str = Field(..., min_length=2, max_length=160)
    workspace: str = Field(default="Apex Studio · Q4", max_length=80)


class CampaignCreate(CampaignBase):
    pass


class CampaignStatusUpdate(BaseModel):
    status: Literal["Active", "Planning", "Optimizing", "Completed", "Paused"]


class CampaignOut(CampaignBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    spent: float
    predicted_reach: int
    predicted_views: int
    actual_views: int
    roi_estimate: float
    risk_level: str
    is_demo: bool
    created_at: datetime


class InfluencerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    handle: str
    platform: str
    category: str
    followers: int
    engagement_rate: float
    avg_views: int
    estimated_cost: float
    audience_fit_score: float
    risk_score: float
    predicted_roi: float
    analysed: bool
    is_demo: bool
    last_analysed_at: datetime | None = None


class AIInsightOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    kind: str
    title: str
    description: str
    impact: str
    metric_label: str | None = None
    action_route: str | None = None


class TrendPointOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    period: str
    predicted_views: int
    actual_views: int
    spend: float
    conversions: int
    engagement_rate: float


class DashboardKPIs(BaseModel):
    total_campaign_budget: float
    active_campaigns: int
    influencers_analysed: int
    predicted_campaign_reach: int
    total_campaigns: int
    avg_roi_estimate: float


class BudgetSlice(BaseModel):
    name: str
    value: float
    category: str


class ViewsComparisonPoint(BaseModel):
    name: str
    predicted_views: int
    actual_views: int


class EngagementPoint(BaseModel):
    name: str
    platform: str
    engagement_rate: float
    audience_fit: float


class NotificationItem(BaseModel):
    id: str
    title: str
    message: str
    severity: Literal["info", "success", "warning"]
    route: str


class OverviewResponse(BaseModel):
    data_source: str
    is_demo_data: bool
    kpis: DashboardKPIs
    budget_distribution: list[BudgetSlice]
    predicted_vs_actual: list[ViewsComparisonPoint]
    performance_trends: list[TrendPointOut]
    influencer_engagement: list[EngagementPoint]
    insights: list[AIInsightOut]
    recent_campaigns: list[CampaignOut]
    notifications: list[NotificationItem]


class OptimizerRequest(BaseModel):
    total_budget: float = Field(..., ge=1000, le=5_000_000)
    risk_tolerance: Literal["conservative", "balanced", "aggressive"] = "balanced"
    category: str | None = None


class AllocationItem(BaseModel):
    influencer_id: int
    name: str
    handle: str
    platform: str
    category: str
    allocated_budget: float
    allocation_pct: float
    predicted_views: int
    predicted_roi: float
    risk_score: float


class OptimizerResponse(BaseModel):
    total_budget: float
    allocated_total: float
    risk_tolerance: str
    estimated_total_views: int
    blended_roi: float
    portfolio_risk_score: float
    allocations: list[AllocationItem]
    rationale: str


class AgentAskRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=600)


class AgentAskResponse(BaseModel):
    question: str
    answer: str
    highlights: list[str]
    recommended_route: str | None = None
    data_source: str = "demo_seed"


class SearchResponse(BaseModel):
    query: str
    campaigns: list[CampaignOut]
    influencers: list[InfluencerOut]
