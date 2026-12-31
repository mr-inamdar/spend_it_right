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
    AIInsightOut,
    BudgetSlice,
    CampaignCreate,
    CampaignOut,
    CampaignStatusUpdate,
    DashboardKPIs,
    EngagementPoint,
    InfluencerOut,
    NotificationItem,
    OptimizerRequest,
    OptimizerResponse,
    OverviewResponse,
    SearchResponse,
    ViewsComparisonPoint,
)
from app.services.optimizer import compute_optimal_allocation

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
    db: Session = Depends(get_db),
) -> list[Campaign]:
    query = db.query(Campaign)
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Campaign.name.ilike(term),
                Campaign.category.ilike(term),
                Campaign.target_audience.ilike(term),
            )
        )
    if status and status != "All":
        query = query.filter(Campaign.status == status)
    return query.order_by(desc(Campaign.created_at)).all()


@router.post("/campaigns", response_model=CampaignOut, status_code=201)
def create_campaign(payload: CampaignCreate, db: Session = Depends(get_db)) -> Campaign:
    predicted_reach, predicted_views, roi_estimate, risk_level = _estimate_campaign_metrics(
        payload.budget, payload.category
    )
    campaign = Campaign(
        name=payload.name.strip(),
        category=payload.category,
        status=payload.status,
        budget=payload.budget,
        spent=0.0,
        target_audience=payload.target_audience.strip(),
        predicted_reach=predicted_reach,
        predicted_views=predicted_views,
        actual_views=0,
        roi_estimate=roi_estimate,
        risk_level=risk_level,
        workspace=payload.workspace,
        is_demo=False,
    )
    db.add(campaign)
    db.commit()
    db.refresh(campaign)
    return campaign


@router.patch("/campaigns/{campaign_id}", response_model=CampaignOut)
def update_campaign_status(
    campaign_id: int,
    payload: CampaignStatusUpdate,
    db: Session = Depends(get_db),
) -> Campaign:
    campaign = db.query(Campaign).filter(Campaign.id == campaign_id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found.")
    campaign.status = payload.status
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


@router.get("/influencers", response_model=list[InfluencerOut])
def list_influencers(
    search: str | None = Query(default=None),
    category: str | None = Query(default=None),
    platform: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[Influencer]:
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
    return query.order_by(desc(Influencer.predicted_roi)).all()


@router.post("/influencers/{influencer_id}/analyze", response_model=InfluencerOut)
def analyze_influencer(influencer_id: int, db: Session = Depends(get_db)) -> Influencer:
    influencer = db.query(Influencer).filter(Influencer.id == influencer_id).first()
    if not influencer:
        raise HTTPException(status_code=404, detail="Influencer not found.")

    # Deterministic scoring formula based on views-to-cost efficiency and engagement
    efficiency = influencer.avg_views / max(influencer.estimated_cost, 1.0)
    fit_score = min(98.0, max(62.0, round(60.0 + influencer.engagement_rate * 4.2 + efficiency * 0.4, 1)))
    risk_score = max(8.0, min(65.0, round(52.0 - influencer.engagement_rate * 4.3, 1)))
    predicted_roi = round(max(1.6, min(4.8, 1.4 + influencer.engagement_rate * 0.28 + (fit_score - 70) * 0.02)), 2)

    influencer.audience_fit_score = fit_score
    influencer.risk_score = risk_score
    influencer.predicted_roi = predicted_roi
    influencer.analysed = True
    influencer.last_analysed_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(influencer)
    return influencer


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
                Campaign.category.ilike(term),
                Campaign.target_audience.ilike(term),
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
