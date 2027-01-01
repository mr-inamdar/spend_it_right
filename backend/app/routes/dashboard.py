"""Core API routes for dashboard analytics, campaigns, influencers, optimizer, and AI agents."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc, or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.domain import AIInsight, Campaign, Influencer, PerformanceTrendPoint
from app.schemas.dashboard import (
    AgentAskRequest,
    AgentAskResponse,
    AgentRunRequest,
    AIInsightOut,
    BudgetRunRequest,
    BudgetSlice,
    CampaignCreate,
    CampaignOut,
    CampaignUpdate,
    CopilotApproveRequest,
    CopilotChatRequest,
    DashboardKPIs,
    EngagementPoint,
    InfluencerOut,
    InfluencerPredictionOut,
    InfluencerPredictRequest,
    InfluencerPredictResponse,
    NotificationItem,
    OptimizerRequest,
    OptimizerResponse,
    OverviewResponse,
    SearchResponse,
    ViewsComparisonPoint,
)
from app.agents import (
    run_all_agents,
    run_campaign_auditor,
    run_influencer_intel,
    run_trend_scout,
)
from app.ml.predictor import (
    get_model_metrics,
    predict_campaign_performance,
    score_influencer_record,
)
from app.services.copilot import (
    approve_copilot_strategy,
    chat_with_copilot,
    get_llm_status,
)
from app.services.optimizer import compute_optimal_allocation, run_budget_optimization

router = APIRouter(tags=["Dashboard"])


def _estimate_campaign_metrics(budget: float, category: str) -> tuple[int, int, float, str]:
    """Derive deterministic initial reach, views, ROI, and risk for new campaigns."""
    category_multipliers = {
        "Tech & AI": (36.5, 12.2, 3.4, "Low"),
        "Beauty & Skincare": (38.0, 13.0, 3.0, "Low"),
        "Fitness & Wellness": (35.0, 11.8, 3.1, "Low"),
        "Gaming": (44.0, 14.5, 3.2, "Medium"),
        "Fashion": (31.0, 10.5, 2.5, "Medium"),
    }
    reach_mult, view_mult, roi, risk = category_multipliers.get(
        category, (34.0, 11.5, 2.9, "Medium")
    )
    if budget >= 60000:
        risk = "Medium" if risk == "Low" else "High"
    return int(budget * reach_mult), int(budget * view_mult), roi, risk


@router.get("/dashboard/overview", response_model=OverviewResponse)
def get_dashboard_overview(db: Session = Depends(get_db)) -> OverviewResponse:
    """Return aggregated KPIs, chart datasets, AI insights, and recent campaigns."""
    campaigns = db.query(Campaign).order_by(desc(Campaign.created_at)).all()
    influencers = db.query(Influencer).order_by(desc(Influencer.engagement_rate)).all()
    trends = (
        db.query(PerformanceTrendPoint)
        .order_by(PerformanceTrendPoint.sort_order.asc())
        .all()
    )
    insights = db.query(AIInsight).order_by(AIInsight.id.asc()).all()

    total_budget = round(sum(c.budget for c in campaigns), 2)
    active_count = sum(1 for c in campaigns if c.status in ("Active", "Optimizing"))
    analysed_count = sum(1 for i in influencers if i.analysed)
    predicted_reach = sum(c.predicted_reach for c in campaigns)
    avg_roi = (
        round(sum(c.roi_estimate for c in campaigns) / len(campaigns), 2)
        if campaigns
        else 0.0
    )

    budget_distribution = [
        BudgetSlice(name=c.name, value=c.budget, category=c.category)
        for c in sorted(campaigns, key=lambda x: x.budget, reverse=True)[:6]
    ]

    predicted_vs_actual = [
        ViewsComparisonPoint(
            name=c.name.split()[0] + (" " + c.name.split()[1] if len(c.name.split()) > 1 else ""),
            predicted_views=c.predicted_views,
            actual_views=c.actual_views,
        )
        for c in campaigns[:6]
    ]

    influencer_engagement = [
        EngagementPoint(
            name=i.name,
            platform=i.platform,
            engagement_rate=i.engagement_rate,
            audience_fit=i.audience_fit_score,
        )
        for i in influencers[:6]
    ]

    notifications: list[NotificationItem] = []
    high_risk = [c for c in campaigns if c.risk_level == "High"]
    if high_risk:
        notifications.append(
            NotificationItem(
                id=f"risk-{high_risk[0].id}",
                title="High-risk campaign flagged",
                message=f"{high_risk[0].name} needs audience fit review before scaling.",
                severity="warning",
                route="/campaigns",
            )
        )
    unanalysed = [i for i in influencers if not i.analysed]
    if unanalysed:
        notifications.append(
            NotificationItem(
                id=f"inf-{unanalysed[0].id}",
                title="Creator awaiting analysis",
                message=f"{unanalysed[0].name} ({unanalysed[0].handle}) is ready for AI scoring.",
                severity="info",
                route="/influencers",
            )
        )
    notifications.append(
        NotificationItem(
            id="opt-ready",
            title="Budget reallocation available",
            message="Shifting 18% to mid-tier Tech & Skincare projects +220K views.",
            severity="success",
            route="/budget-optimizer",
        )
    )

    is_demo = any(c.is_demo for c in campaigns)

    return OverviewResponse(
        data_source="demo_seed",
        is_demo_data=is_demo,
        kpis=DashboardKPIs(
            total_campaign_budget=total_budget,
            active_campaigns=active_count,
            influencers_analysed=analysed_count,
            predicted_campaign_reach=predicted_reach,
            total_campaigns=len(campaigns),
            avg_roi_estimate=avg_roi,
        ),
        budget_distribution=budget_distribution,
        predicted_vs_actual=predicted_vs_actual,
        performance_trends=trends,
        influencer_engagement=influencer_engagement,
        insights=insights,
        recent_campaigns=campaigns[:6],
        notifications=notifications,
    )


@router.get("/campaigns", response_model=list[CampaignOut])
def list_campaigns(
    search: str | None = Query(default=None),
    status: str | None = Query(default=None),
    objective: str | None = Query(default=None),
    platform: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[Campaign]:
    query = db.query(Campaign)
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Campaign.name.ilike(term),
                Campaign.brand_name.ilike(term),
                Campaign.product_service.ilike(term),
                Campaign.objective.ilike(term),
                Campaign.category.ilike(term),
                Campaign.target_audience.ilike(term),
                Campaign.target_location.ilike(term),
                Campaign.preferred_platform.ilike(term),
            )
        )
    if status and status != "All":
        query = query.filter(Campaign.status == status)
    if objective and objective != "All":
        query = query.filter(Campaign.objective == objective)
    if platform and platform != "All":
        query = query.filter(Campaign.preferred_platform == platform)
    return query.order_by(desc(Campaign.created_at)).all()


@router.get("/campaigns/{campaign_id}", response_model=CampaignOut)
def get_campaign(campaign_id: int, db: Session = Depends(get_db)) -> Campaign:
    campaign = db.query(Campaign).filter(Campaign.id == campaign_id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found.")
    return campaign


@router.post("/campaigns", response_model=CampaignOut, status_code=201)
def create_campaign(payload: CampaignCreate, db: Session = Depends(get_db)) -> Campaign:
    predicted_reach, predicted_views, roi_estimate, risk_level = _estimate_campaign_metrics(
        payload.budget, payload.category
    )
    now = datetime.now(timezone.utc)
    campaign = Campaign(
        name=payload.name,
        brand_name=payload.brand_name,
        product_service=payload.product_service,
        description=payload.description,
        objective=payload.objective,
        category=payload.category,
        status=payload.status,
        budget=payload.budget,
        spent=0.0,
        target_audience=payload.target_audience,
        target_location=payload.target_location,
        preferred_platform=payload.preferred_platform,
        start_date=payload.start_date,
        end_date=payload.end_date,
        predicted_reach=predicted_reach,
        predicted_views=predicted_views,
        actual_views=0,
        roi_estimate=roi_estimate,
        risk_level=risk_level,
        workspace=payload.workspace,
        is_demo=False,
        created_at=now,
        updated_at=now,
    )
    db.add(campaign)
    db.commit()
    db.refresh(campaign)
    return campaign


@router.put("/campaigns/{campaign_id}", response_model=CampaignOut)
def update_campaign(
    campaign_id: int,
    payload: CampaignCreate,
    db: Session = Depends(get_db),
) -> Campaign:
    campaign = db.query(Campaign).filter(Campaign.id == campaign_id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found.")

    metrics_changed = campaign.budget != payload.budget or campaign.category != payload.category
    campaign.name = payload.name
    campaign.brand_name = payload.brand_name
    campaign.product_service = payload.product_service
    campaign.description = payload.description
    campaign.objective = payload.objective
    campaign.category = payload.category
    campaign.status = payload.status
    campaign.budget = payload.budget
    campaign.target_audience = payload.target_audience
    campaign.target_location = payload.target_location
    campaign.preferred_platform = payload.preferred_platform
    campaign.start_date = payload.start_date
    campaign.end_date = payload.end_date
    campaign.workspace = payload.workspace
    if metrics_changed:
        reach, views, roi, risk = _estimate_campaign_metrics(payload.budget, payload.category)
        campaign.predicted_reach = reach
        campaign.predicted_views = views
        campaign.roi_estimate = roi
        campaign.risk_level = risk
    campaign.updated_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(campaign)
    return campaign


@router.patch("/campaigns/{campaign_id}", response_model=CampaignOut)
def patch_campaign(
    campaign_id: int,
    payload: CampaignUpdate,
    db: Session = Depends(get_db),
) -> Campaign:
    campaign = db.query(Campaign).filter(Campaign.id == campaign_id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found.")

    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        return campaign

    merged_start = updates.get("start_date", campaign.start_date)
    merged_end = updates.get("end_date", campaign.end_date)
    if merged_start is not None and merged_end is not None and merged_end < merged_start:
        raise HTTPException(
            status_code=422,
            detail="Campaign end date cannot precede start date.",
        )

    metrics_changed = (
        ("budget" in updates and updates["budget"] != campaign.budget)
        or ("category" in updates and updates["category"] != campaign.category)
    )

    for field, value in updates.items():
        if value is not None:
            setattr(campaign, field, value)

    if metrics_changed:
        reach, views, roi, risk = _estimate_campaign_metrics(campaign.budget, campaign.category)
        campaign.predicted_reach = reach
        campaign.predicted_views = views
        campaign.roi_estimate = roi
        campaign.risk_level = risk

    campaign.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(campaign)
    return campaign


@router.delete("/campaigns/{campaign_id}")
def delete_campaign(campaign_id: int, db: Session = Depends(get_db)) -> dict:
    campaign = db.query(Campaign).filter(Campaign.id == campaign_id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found.")
    db.delete(campaign)
    db.commit()
    return {"deleted": True, "id": campaign_id}


def _serialize_influencer(influencer: Influencer) -> InfluencerOut:
    """Attach live ML performance prediction to an influencer ORM record."""
    data = InfluencerOut.model_validate(influencer)
    data.ml_prediction = InfluencerPredictionOut.model_validate(score_influencer_record(influencer))
    return data


@router.get("/influencers", response_model=list[InfluencerOut])
def list_influencers(
    search: str | None = Query(default=None),
    category: str | None = Query(default=None),
    platform: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[InfluencerOut]:
    query = db.query(Influencer)
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Influencer.name.ilike(term),
                Influencer.handle.ilike(term),
                Influencer.category.ilike(term),
            )
        )
    if category and category != "All":
        query = query.filter(Influencer.category == category)
    if platform and platform != "All":
        query = query.filter(Influencer.platform == platform)
    rows = query.order_by(desc(Influencer.predicted_roi)).all()
    return [_serialize_influencer(inf) for inf in rows]


@router.post("/influencers/predict", response_model=InfluencerPredictResponse)
def predict_influencer(
    payload: InfluencerPredictRequest,
    db: Session = Depends(get_db),
) -> InfluencerPredictResponse:
    """Predict expected campaign views, engagement, performance score, and uncertainty."""
    features: dict = {
        "followers": payload.followers,
        "avg_views": payload.avg_views,
        "avg_likes": payload.avg_likes,
        "avg_comments": payload.avg_comments,
        "engagement_rate": payload.engagement_rate,
        "platform": payload.platform,
        "category": payload.category,
        "audience_relevance": payload.audience_relevance,
    }

    if payload.influencer_id is not None:
        influencer = db.query(Influencer).filter(Influencer.id == payload.influencer_id).first()
        if not influencer:
            raise HTTPException(status_code=404, detail="Influencer not found.")
        defaults = {
            "followers": influencer.followers,
            "avg_views": influencer.avg_views,
            "avg_likes": influencer.avg_likes,
            "avg_comments": influencer.avg_comments,
            "engagement_rate": influencer.engagement_rate,
            "platform": influencer.platform,
            "category": influencer.category,
            "audience_relevance": influencer.audience_fit_score,
        }
        for key, default_val in defaults.items():
            if features[key] is None:
                features[key] = default_val

    prediction = predict_campaign_performance(features)
    return InfluencerPredictResponse(
        influencer_id=payload.influencer_id,
        inputs_used=features,
        **prediction,
    )


@router.post("/influencers/{influencer_id}/analyze", response_model=InfluencerOut)
def analyze_influencer(influencer_id: int, db: Session = Depends(get_db)) -> InfluencerOut:
    influencer = db.query(Influencer).filter(Influencer.id == influencer_id).first()
    if not influencer:
        raise HTTPException(status_code=404, detail="Influencer not found.")

    ml_pred = score_influencer_record(influencer)
    perf_score = ml_pred["predicted_performance_score"]
    efficiency = ml_pred["expected_campaign_views"] / max(influencer.estimated_cost, 1.0)
    fit_score = min(98.0, max(55.0, round(perf_score * 0.55 + influencer.audience_fit_score * 0.45, 1)))
    risk_score = max(8.0, min(68.0, round(54.0 - influencer.engagement_rate * 4.1 - (perf_score - 60) * 0.15, 1)))
    predicted_roi = round(max(1.5, min(4.9, 1.3 + ml_pred["predicted_engagement_rate"] * 0.25 + efficiency * 0.04)), 2)

    influencer.audience_fit_score = fit_score
    influencer.risk_score = risk_score
    influencer.predicted_roi = predicted_roi
    influencer.analysed = True
    influencer.last_analysed_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(influencer)
    out = InfluencerOut.model_validate(influencer)
    out.ml_prediction = InfluencerPredictionOut.model_validate(score_influencer_record(influencer))
    return out


@router.get("/ml/metrics")
def read_ml_metrics() -> dict:
    """Return measured held-out evaluation metrics, baselines, and synthetic data disclaimer."""
    return get_model_metrics()


@router.get("/insights", response_model=list[AIInsightOut])
def list_insights(db: Session = Depends(get_db)) -> list[AIInsight]:
    return db.query(AIInsight).order_by(AIInsight.id.asc()).all()


@router.post("/optimizer/allocate", response_model=OptimizerResponse)
def optimize_budget(payload: OptimizerRequest, db: Session = Depends(get_db)) -> OptimizerResponse:
    influencers = db.query(Influencer).all()
    return compute_optimal_allocation(
        influencers=influencers,
        total_budget=payload.total_budget,
        risk_tolerance=payload.risk_tolerance,
        category=payload.category if payload.category and payload.category != "All" else None,
    )


@router.post("/optimizer/run")
def run_optimizer_engine(payload: BudgetRunRequest, db: Session = Depends(get_db)) -> dict:
    """Run constrained SciPy SLSQP budget optimization using ML, Trend Scout, and Auditor."""
    if payload.campaign_id is not None:
        exists = db.query(Campaign.id).filter(Campaign.id == payload.campaign_id).first()
        if not exists:
            raise HTTPException(status_code=404, detail="Campaign not found.")
    return run_budget_optimization(
        db=db,
        total_budget=payload.total_budget,
        campaign_id=payload.campaign_id,
        creator_ids=payload.creator_ids,
        target_audience=payload.target_audience,
        objective=payload.objective,
        reserve_pct=payload.reserve_pct,
        min_allocation_pct=payload.min_allocation_pct,
        max_allocation_pct=payload.max_allocation_pct,
        max_acceptable_risk=payload.max_acceptable_risk,
        risk_tolerance=payload.risk_tolerance,
    )


def _validate_optional_campaign(db: Session, payload: AgentRunRequest | None) -> int | None:
    campaign_id = payload.campaign_id if payload else None
    if campaign_id is not None:
        exists = db.query(Campaign.id).filter(Campaign.id == campaign_id).first()
        if not exists:
            raise HTTPException(status_code=404, detail="Campaign not found.")
    return campaign_id


@router.post("/agents/trend-scout")
def run_trend_scout_endpoint(
    payload: AgentRunRequest | None = None,
    db: Session = Depends(get_db),
) -> dict:
    """Run Agent 1 (Trend Scout) on SQLite trend, campaign, and creator data."""
    campaign_id = _validate_optional_campaign(db, payload)
    return run_trend_scout(db, campaign_id=campaign_id)


@router.post("/agents/influencer-intel")
def run_influencer_intel_endpoint(
    payload: AgentRunRequest | None = None,
    db: Session = Depends(get_db),
) -> dict:
    """Run Agent 2 (Influencer Intel) using the Phase 4 ML prediction pipeline."""
    campaign_id = _validate_optional_campaign(db, payload)
    return run_influencer_intel(db, campaign_id=campaign_id)


@router.post("/agents/campaign-auditor")
def run_campaign_auditor_endpoint(
    payload: AgentRunRequest | None = None,
    db: Session = Depends(get_db),
) -> dict:
    """Run Agent 3 (Campaign Auditor) for anomalies, data quality, and risk."""
    campaign_id = _validate_optional_campaign(db, payload)
    return run_campaign_auditor(db, campaign_id=campaign_id)


@router.post("/agents/run-all")
def run_all_agents_endpoint(
    payload: AgentRunRequest | None = None,
    db: Session = Depends(get_db),
) -> dict:
    """Run all three independent agents and return unified Decision Engine output."""
    campaign_id = _validate_optional_campaign(db, payload)
    return run_all_agents(db, campaign_id=campaign_id)


@router.get("/copilot/status")
def copilot_status() -> dict:
    """Report backend LLM availability (never exposes API keys)."""
    return get_llm_status()


@router.post("/copilot/chat")
def copilot_chat(payload: CopilotChatRequest, db: Session = Depends(get_db)) -> dict:
    """Interactive AI Campaign Co-Pilot grounded in SQLite, ML, agents, and optimizer."""
    if payload.campaign_id is not None:
        exists = db.query(Campaign.id).filter(Campaign.id == payload.campaign_id).first()
        if not exists:
            raise HTTPException(status_code=404, detail="Campaign not found.")
    history = [item.model_dump() for item in payload.conversation_history]
    return chat_with_copilot(
        db=db,
        message=payload.message,
        campaign_id=payload.campaign_id,
        session_state=payload.session_state,
        conversation_history=history,
    )


@router.post("/copilot/approve")
def copilot_approve(payload: CopilotApproveRequest, db: Session = Depends(get_db)) -> dict:
    """Explicit manager approval endpoint for Co-Pilot revised strategies."""
    if payload.campaign_id is not None:
        exists = db.query(Campaign.id).filter(Campaign.id == payload.campaign_id).first()
        if not exists:
            raise HTTPException(status_code=404, detail="Campaign not found.")
    return approve_copilot_strategy(
        db=db,
        proposed_state=payload.proposed_state,
        campaign_id=payload.campaign_id,
        persist_budget_to_campaign=payload.persist_budget_to_campaign,
    )


@router.post("/agents/ask", response_model=AgentAskResponse)
def ask_ai_agent(payload: AgentAskRequest, db: Session = Depends(get_db)) -> AgentAskResponse:
    """Data-grounded AI assistant querying live SQLite campaigns and influencers."""
    q = payload.question.lower()
    campaigns = db.query(Campaign).all()
    influencers = db.query(Influencer).order_by(desc(Influencer.predicted_roi)).all()
    total_budget = sum(c.budget for c in campaigns)

    if any(word in q for word in ("risk", "warn", "problem", "issue", "safe")):
        risky_campaigns = sorted(
            campaigns,
            key=lambda c: {"High": 3, "Medium": 2, "Low": 1}.get(c.risk_level, 1),
            reverse=True,
        )[:2]
        risky_creators = sorted(influencers, key=lambda i: i.risk_score, reverse=True)[:2]
        names = ", ".join(f"{c.name} ({c.risk_level} risk)" for c in risky_campaigns)
        creators = ", ".join(f"{i.name} (risk {i.risk_score}/100)" for i in risky_creators)
        return AgentAskResponse(
            question=payload.question,
            answer=(
                f"Highest-risk campaigns currently in your workspace are {names}. "
                f"At the creator level, {creators} carry elevated saturation or cost-efficiency risk. "
                "Consider capping spend until audience overlap improves."
            ),
            highlights=[
                f"Flagged campaign: {risky_campaigns[0].name}" if risky_campaigns else "No high-risk campaigns",
                f"Highest creator risk: {risky_creators[0].name} ({risky_creators[0].risk_score}/100)" if risky_creators else "All creators low risk",
            ],
            recommended_route="/campaigns",
        )

    if any(word in q for word in ("budget", "allocat", "spend", "optimiz", "roi")):
        opt = compute_optimal_allocation(influencers, max(total_budget, 50000), "balanced")
        top3 = opt.allocations[:3]
        breakdown = ", ".join(f"{a.name} ({a.allocation_pct}%)" for a in top3)
        return AgentAskResponse(
            question=payload.question,
            answer=(
                f"Across ${total_budget:,.0f} total campaign budget, the balanced optimizer recommends "
                f"anchoring spend with {breakdown}. This portfolio targets ~{opt.estimated_total_views:,} views "
                f"at a blended {opt.blended_roi}x ROI."
            ),
            highlights=[
                f"Blended projected ROI: {opt.blended_roi}x",
                f"Portfolio risk score: {opt.portfolio_risk_score}/100",
                f"Top pick: {top3[0].name} (${top3[0].allocated_budget:,.0f})" if top3 else "No creators found",
            ],
            recommended_route="/budget-optimizer",
        )

    if any(word in q for word in ("creator", "influencer", "who", "top", "best", "engage")):
        top3 = influencers[:3]
        summary = "; ".join(
            f"{i.name} ({i.platform}, {i.engagement_rate}% ER, {i.predicted_roi}x ROI)"
            for i in top3
        )
        return AgentAskResponse(
            question=payload.question,
            answer=(
                f"Your highest-performing creators ranked by predicted ROI are: {summary}. "
                "Mid-tier Tech & Skincare creators currently deliver the strongest balance of engagement and low risk."
            ),
            highlights=[
                f"#1 ROI: {top3[0].name} ({top3[0].predicted_roi}x)" if top3 else "No creators",
                f"Highest engagement: {max(influencers, key=lambda i: i.engagement_rate).name}" if influencers else "N/A",
            ],
            recommended_route="/influencers",
        )

    total_reach = sum(c.predicted_reach for c in campaigns)
    active_count = sum(1 for c in campaigns if c.status in ("Active", "Optimizing"))
    return AgentAskResponse(
        question=payload.question,
        answer=(
            f"Your workspace tracks {len(campaigns)} campaigns ({active_count} active/optimizing) "
            f"with ${total_budget:,.0f} committed budget and {total_reach:,} predicted reach. "
            f"You can ask specifically about top creators, budget optimization, or campaign risks."
        ),
        highlights=[
            f"Total budget: ${total_budget:,.0f}",
            f"Predicted reach: {total_reach:,}",
            f"Analysed creators: {sum(1 for i in influencers if i.analysed)}/{len(influencers)}",
        ],
        recommended_route="/",
    )


@router.get("/search", response_model=SearchResponse)
def global_search(q: str = Query(..., min_length=1), db: Session = Depends(get_db)) -> SearchResponse:
    term = f"%{q.strip()}%"
    campaigns = (
        db.query(Campaign)
        .filter(
            or_(
                Campaign.name.ilike(term),
                Campaign.brand_name.ilike(term),
                Campaign.product_service.ilike(term),
                Campaign.objective.ilike(term),
                Campaign.category.ilike(term),
                Campaign.target_audience.ilike(term),
                Campaign.preferred_platform.ilike(term),
            )
        )
        .limit(5)
        .all()
    )
    influencers = (
        db.query(Influencer)
        .filter(
            or_(
                Influencer.name.ilike(term),
                Influencer.handle.ilike(term),
                Influencer.category.ilike(term),
                Influencer.platform.ilike(term),
            )
        )
        .limit(5)
        .all()
    )
    return SearchResponse(query=q, campaigns=campaigns, influencers=influencers)
