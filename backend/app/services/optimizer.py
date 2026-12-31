"""Budget optimization service using weighted ROI, audience fit, and risk."""

import numpy as np

from app.models.domain import Influencer
from app.schemas.dashboard import AllocationItem, OptimizerResponse


def compute_optimal_allocation(
    influencers: list[Influencer],
    total_budget: float,
    risk_tolerance: str = "balanced",
    category: str | None = None,
) -> OptimizerResponse:
    """Allocate total_budget across eligible creators via risk-adjusted scoring."""
    pool = [
        inf for inf in influencers if not category or inf.category.lower() == category.lower()
    ]
    if not pool:
        pool = influencers

    if not pool:
        return OptimizerResponse(
            total_budget=total_budget,
            allocated_total=0.0,
            risk_tolerance=risk_tolerance,
            estimated_total_views=0,
            blended_roi=0.0,
            portfolio_risk_score=0.0,
            allocations=[],
            rationale="No creators are available in the database for optimization.",
        )

    risk_penalty_map = {
        "conservative": 0.045,
        "balanced": 0.025,
        "aggressive": 0.008,
    }
    risk_penalty = risk_penalty_map.get(risk_tolerance, 0.025)

    rois = np.array([inf.predicted_roi for inf in pool], dtype=float)
    fits = np.array([inf.audience_fit_score / 100.0 for inf in pool], dtype=float)
    engs = np.array([inf.engagement_rate / 10.0 for inf in pool], dtype=float)
    risks = np.array([inf.risk_score for inf in pool], dtype=float)

    raw_scores = (rois * 0.45 + fits * 2.2 + engs * 1.4) - (risks * risk_penalty)
    raw_scores = np.maximum(raw_scores, 0.15)
    weights = raw_scores / np.sum(raw_scores)

    allocations: list[AllocationItem] = []
    total_views = 0
    weighted_roi_sum = 0.0
    weighted_risk_sum = 0.0
    allocated_total = 0.0

    for inf, w in zip(pool, weights):
        budget_share = round(float(total_budget * w), 2)
        efficiency = max(inf.avg_views / max(inf.estimated_cost, 1.0), 1.0)
        est_views = int(round(budget_share * efficiency))

        allocated_total += budget_share
        total_views += est_views
        weighted_roi_sum += inf.predicted_roi * float(w)
        weighted_risk_sum += inf.risk_score * float(w)

        allocations.append(
            AllocationItem(
                influencer_id=inf.id,
                name=inf.name,
                handle=inf.handle,
                platform=inf.platform,
                category=inf.category,
                allocated_budget=budget_share,
                allocation_pct=round(float(w * 100), 1),
                predicted_views=est_views,
                predicted_roi=inf.predicted_roi,
                risk_score=inf.risk_score,
            )
        )

    allocations.sort(key=lambda x: x.allocated_budget, reverse=True)
    top_pick = allocations[0]

    rationale = (
        f"Using a {risk_tolerance} risk profile, the optimizer prioritizes {top_pick.name} "
        f"({top_pick.allocation_pct}% share, {top_pick.predicted_roi}x est. ROI) and "
        f"distributes ${allocated_total:,.0f} across {len(allocations)} creators to target "
        f"{total_views:,} views at a blended {weighted_roi_sum:.2f}x ROI."
    )

    return OptimizerResponse(
        total_budget=round(total_budget, 2),
        allocated_total=round(allocated_total, 2),
        risk_tolerance=risk_tolerance,
        estimated_total_views=total_views,
        blended_roi=round(weighted_roi_sum, 2),
        portfolio_risk_score=round(weighted_risk_sum, 1),
        allocations=allocations,
        rationale=rationale,
    )
