"""Pydantic schemas for dashboard, campaigns, influencers, AI agents, and optimizer."""

from datetime import date, datetime
import math
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

CampaignObjective = Literal[
    "Brand Awareness",
    "Engagement",
    "Product Launch",
    "Website Traffic",
    "Conversions",
]

CampaignStatus = Literal["Active", "Planning", "Optimizing", "Completed", "Paused"]

CampaignPlatform = Literal[
    "Instagram",
    "YouTube",
    "TikTok",
    "LinkedIn",
    "X (Twitter)",
    "Facebook",
    "Multi-Platform",
]


def _strip_required(value: str, field_label: str, min_len: int = 1) -> str:
    cleaned = value.strip()
    if len(cleaned) < min_len:
        if min_len == 1:
            raise ValueError(f"{field_label} cannot be empty.")
        raise ValueError(f"{field_label} must be at least {min_len} characters.")
    return cleaned


def _validate_positive_budget(value: float) -> float:
    if not math.isfinite(value) or value <= 0:
        raise ValueError("Budget must be a positive number greater than 0.")
    if value > 1_000_000_000:
        raise ValueError("Budget cannot exceed ₹1,00,00,00,000.")
    return round(float(value), 2)


class CampaignBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=160)
    brand_name: str = Field(default="", max_length=120)
    product_service: str = Field(default="", max_length=160)
    description: str = Field(default="", max_length=2000)
    objective: CampaignObjective = "Brand Awareness"
    category: str = Field(default="Tech & AI", max_length=80)
    status: CampaignStatus = "Planning"
    budget: float = Field(..., gt=0, le=1_000_000_000)
    target_audience: str = Field(..., min_length=1, max_length=160)
    target_location: str = Field(default="", max_length=160)
    preferred_platform: str = Field(default="Instagram", max_length=60)
    start_date: date | None = None
    end_date: date | None = None
    workspace: str = Field(default="Apex Studio · Q4", max_length=80)


class CampaignCreate(BaseModel):
    name: str = Field(..., max_length=160)
    brand_name: str = Field(..., max_length=120)
    product_service: str = Field(..., max_length=160)
    description: str = Field(default="", max_length=2000)
    objective: CampaignObjective
    category: str = Field(default="Tech & AI", max_length=80)
    status: CampaignStatus = "Planning"
    budget: float
    target_audience: str = Field(..., max_length=160)
    target_location: str = Field(..., max_length=160)
    preferred_platform: CampaignPlatform
    start_date: date
    end_date: date
    workspace: str = Field(default="Apex Studio · Q4", max_length=80)

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        return _strip_required(v, "Campaign name", min_len=2)

    @field_validator("brand_name")
    @classmethod
    def validate_brand_name(cls, v: str) -> str:
        return _strip_required(v, "Brand name", min_len=1)

    @field_validator("product_service")
    @classmethod
    def validate_product_service(cls, v: str) -> str:
        return _strip_required(v, "Product/service", min_len=1)

    @field_validator("description")
    @classmethod
    def validate_description(cls, v: str) -> str:
        return v.strip()

    @field_validator("target_audience")
    @classmethod
    def validate_target_audience(cls, v: str) -> str:
        return _strip_required(v, "Target audience", min_len=2)

    @field_validator("target_location")
    @classmethod
    def validate_target_location(cls, v: str) -> str:
        return _strip_required(v, "Target location", min_len=2)

    @field_validator("category")
    @classmethod
    def validate_category(cls, v: str) -> str:
        cleaned = v.strip()
        return cleaned or "Tech & AI"

    @field_validator("workspace")
    @classmethod
    def validate_workspace(cls, v: str) -> str:
        cleaned = v.strip()
        return cleaned or "Apex Studio · Q4"

    @field_validator("budget")
    @classmethod
    def validate_budget(cls, v: float) -> float:
        return _validate_positive_budget(v)

    @model_validator(mode="after")
    def validate_date_range(self) -> "CampaignCreate":
        if self.end_date < self.start_date:
            raise ValueError("Campaign end date cannot precede start date.")
        return self


class CampaignUpdate(BaseModel):
    """Partial update schema (supports status-only PATCH and full/partial edits)."""

    name: str | None = Field(default=None, max_length=160)
    brand_name: str | None = Field(default=None, max_length=120)
    product_service: str | None = Field(default=None, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    objective: CampaignObjective | None = None
    category: str | None = Field(default=None, max_length=80)
    status: CampaignStatus | None = None
    budget: float | None = None
    spent: float | None = Field(default=None, ge=0, le=1_000_000_000)
    target_audience: str | None = Field(default=None, max_length=160)
    target_location: str | None = Field(default=None, max_length=160)
    preferred_platform: CampaignPlatform | None = None
    start_date: date | None = None
    end_date: date | None = None
    workspace: str | None = Field(default=None, max_length=80)

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str | None) -> str | None:
        return _strip_required(v, "Campaign name", min_len=2) if v is not None else None

    @field_validator("brand_name")
    @classmethod
    def validate_brand_name(cls, v: str | None) -> str | None:
        return _strip_required(v, "Brand name", min_len=1) if v is not None else None

    @field_validator("product_service")
    @classmethod
    def validate_product_service(cls, v: str | None) -> str | None:
        return _strip_required(v, "Product/service", min_len=1) if v is not None else None

    @field_validator("description")
    @classmethod
    def validate_description(cls, v: str | None) -> str | None:
        return v.strip() if v is not None else None

    @field_validator("target_audience")
    @classmethod
    def validate_target_audience(cls, v: str | None) -> str | None:
        return _strip_required(v, "Target audience", min_len=2) if v is not None else None

    @field_validator("target_location")
    @classmethod
    def validate_target_location(cls, v: str | None) -> str | None:
        return _strip_required(v, "Target location", min_len=2) if v is not None else None

    @field_validator("budget")
    @classmethod
    def validate_budget(cls, v: float | None) -> float | None:
        return _validate_positive_budget(v) if v is not None else None

    @model_validator(mode="after")
    def validate_date_range(self) -> "CampaignUpdate":
        if self.start_date is not None and self.end_date is not None:
            if self.end_date < self.start_date:
                raise ValueError("Campaign end date cannot precede start date.")
        return self


class CampaignStatusUpdate(BaseModel):
    status: CampaignStatus


class CampaignOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    brand_name: str = ""
    product_service: str = ""
    description: str = ""
    objective: str = "Brand Awareness"
    category: str
    status: str
    budget: float
    spent: float
    target_audience: str
    target_location: str = ""
    preferred_platform: str = "Instagram"
    start_date: date | None = None
    end_date: date | None = None
    predicted_reach: int
    predicted_views: int
    actual_views: int
    roi_estimate: float
    risk_level: str
    workspace: str
    is_demo: bool
    created_at: datetime
    updated_at: datetime | None = None


class PredictionIntervalOut(BaseModel):
    low: int
    high: int
    confidence_level: float
    sigma_log: float


class InfluencerPredictionOut(BaseModel):
    expected_campaign_views: int
    expected_views_interval: PredictionIntervalOut
    estimated_engagement: int
    estimated_engagement_interval: PredictionIntervalOut
    predicted_engagement_rate: float
    predicted_performance_score: float
    score_breakdown: dict[str, float]
    explanations: list[str]
    imputed_fields: list[str]
    models_used: dict[str, str]
    data_source: str
    is_synthetic: bool
    disclaimer: str


class InfluencerPredictRequest(BaseModel):
    influencer_id: int | None = None
    followers: float | None = Field(default=None, ge=0, le=500_000_000)
    avg_views: float | None = Field(default=None, ge=0, le=500_000_000)
    avg_likes: float | None = Field(default=None, ge=0, le=100_000_000)
    avg_comments: float | None = Field(default=None, ge=0, le=20_000_000)
    engagement_rate: float | None = Field(default=None, ge=0, le=100)
    platform: str | None = Field(default=None, max_length=60)
    category: str | None = Field(default=None, max_length=80)
    audience_relevance: float | None = Field(default=None, ge=0, le=100)

    @model_validator(mode="after")
    def validate_source(self) -> "InfluencerPredictRequest":
        if self.influencer_id is None and (self.followers is None or self.avg_views is None):
            raise ValueError(
                "Provide either an influencer_id or both followers and avg_views to generate a prediction."
            )
        return self


class InfluencerPredictResponse(InfluencerPredictionOut):
    influencer_id: int | None = None
    inputs_used: dict[str, float | str | None]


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
    avg_likes: int | None = None
    avg_comments: int | None = None
    estimated_cost: float
    audience_fit_score: float
    risk_score: float
    predicted_roi: float
    analysed: bool
    is_demo: bool
    last_analysed_at: datetime | None = None
    ml_prediction: InfluencerPredictionOut | None = None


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


class BudgetRunRequest(BaseModel):
    total_budget: float = Field(..., ge=0, le=1_000_000_000)
    campaign_id: int | None = None
    creator_ids: list[int] | None = None
    target_audience: str | None = Field(default=None, max_length=200)
    objective: CampaignObjective | None = None
    reserve_pct: float = Field(default=10.0, ge=0, le=50)
    min_allocation_pct: float = Field(default=5.0, ge=0, le=50)
    max_allocation_pct: float = Field(default=40.0, ge=5, le=100)
    max_acceptable_risk: float = Field(default=38.0, ge=0, le=100)
    risk_tolerance: Literal["conservative", "balanced", "aggressive"] = "balanced"

    @model_validator(mode="after")
    def validate_bounds(self) -> "BudgetRunRequest":
        if self.min_allocation_pct > self.max_allocation_pct:
            raise ValueError("min_allocation_pct cannot exceed max_allocation_pct.")
        return self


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


class AgentRunRequest(BaseModel):
    campaign_id: int | None = None


class CopilotMessageHistoryItem(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., max_length=2000)


class CopilotChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000)
    campaign_id: int | None = None
    session_state: dict | None = None
    conversation_history: list[CopilotMessageHistoryItem] = Field(default_factory=list)

    @field_validator("message")
    @classmethod
    def validate_message(cls, v: str) -> str:
        return _strip_required(v, "Message", min_len=1)


class CopilotApproveRequest(BaseModel):
    proposed_state: dict
    campaign_id: int | None = None
    persist_budget_to_campaign: bool = False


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
