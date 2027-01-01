"""Budget optimization service: legacy heuristic + SciPy SLSQP constrained optimizer."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import numpy as np
from scipy.optimize import minimize
from sqlalchemy.orm import Session

from app.agents.campaign_auditor import run_campaign_auditor
from app.agents.trend_scout import run_trend_scout
from app.ml.predictor import score_influencer_record
from app.models.domain import Campaign, Influencer
from app.schemas.dashboard import AllocationItem, OptimizerResponse

DATA_SOURCE = "synthetic_demo"
PRICING_DISCLAIMER = (
    "Creator costs shown here are illustrative sample prices from the demo database "
    "(not contracted vendor quotes). ML predictions and trend signals are synthetic estimates."
)

OBJECTIVE_WEIGHT_PROFILES: dict[str, dict[str, float]] = {
    "Brand Awareness": {
        "reach": 0.30,
        "ml_score": 0.18,
        "efficiency": 0.22,
        "audience_relevance": 0.15,
        "trend_relevance": 0.15,
    },
    "Engagement": {
        "reach": 0.14,
        "ml_score": 0.32,
        "efficiency": 0.18,
        "audience_relevance": 0.18,
        "trend_relevance": 0.18,
    },
    "Product Launch": {
        "reach": 0.26,
        "ml_score": 0.24,
        "efficiency": 0.16,
        "audience_relevance": 0.18,
        "trend_relevance": 0.16,
    },
    "Website Traffic": {
        "reach": 0.22,
        "ml_score": 0.22,
        "efficiency": 0.26,
        "audience_relevance": 0.16,
        "trend_relevance": 0.14,
    },
    "Conversions": {
        "reach": 0.14,
        "ml_score": 0.24,
        "efficiency": 0.28,
        "audience_relevance": 0.22,
        "trend_relevance": 0.12,
    },
}

RISK_PENALTY_BY_TOLERANCE = {
    "conservative": 0.65,
    "balanced": 0.40,
    "aggressive": 0.18,
}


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


def _risk_tier(score: float) -> str:
    if score >= 35.0:
        return "High"
    if score >= 22.0:
        return "Medium"
    return "Low"


def _compute_baseline_equal_split(
    all_candidates: list[dict[str, Any]],
    total_budget: float,
) -> dict[str, Any]:
    """Simple initial allocation: equal split across all selected creators (no ML/risk filtering)."""
    valid = [c for c in all_candidates if c["cost"] > 0]
    if not valid or total_budget <= 0:
        return {
            "allocated_total": 0.0,
            "projected_views": 0,
            "expected_reach": 0,
            "avg_cost_efficiency": 0.0,
            "portfolio_risk_score": 0.0,
            "high_risk_exposure": 0.0,
            "creator_allocations": [],
        }

    per_creator = round(total_budget / len(valid), 2)
    running = 0.0
    total_views = 0
    weighted_risk = 0.0
    high_risk_exposure = 0.0
    breakdown = []

    for idx, c in enumerate(valid):
        # Ensure sum never exceeds total_budget
        share = per_creator if idx < len(valid) - 1 else round(max(0.0, total_budget - running), 2)
        if running + share > total_budget:
            share = round(max(0.0, total_budget - running), 2)
        running = round(running + share, 2)

        est_views = int(round(share * c["views_per_unit"]))
        total_views += est_views
        weighted_risk += c["risk_score"] * (share / total_budget)
        if c["excluded"]:
            high_risk_exposure = round(high_risk_exposure + share, 2)
        breakdown.append(
            {
                "influencer_id": c["id"],
                "name": c["name"],
                "initial_investment": share,
                "initial_pct": round((share / total_budget) * 100.0, 2),
                "initial_views": est_views,
            }
        )

    eff = round((total_views / max(running, 1.0)) * 1000.0, 1) if running > 0 else 0.0
    return {
        "allocated_total": running,
        "projected_views": total_views,
        "expected_reach": int(round(total_views * 1.45)),
        "avg_cost_efficiency": eff,
        "portfolio_risk_score": round(weighted_risk, 1),
        "high_risk_exposure": high_risk_exposure,
        "creator_allocations": breakdown,
    }


def _safe_predict(
    inf: Influencer,
    audience_relevance: float,
    warnings: list[str],
) -> tuple[float, float, float, list[str], bool]:
    """Call Phase 4 ML predictor with safe fallback if prediction data is missing or fails."""
    try:
        if inf.followers is None or inf.avg_views is None or inf.followers <= 0 or inf.avg_views <= 0:
            raise ValueError("Missing or non-positive followers/avg_views")
        pred = score_influencer_record(inf, audience_relevance=audience_relevance)
        return (
            float(pred["expected_campaign_views"]),
            float(pred["estimated_engagement"]),
            float(pred["predicted_performance_score"]),
            list(pred.get("imputed_fields", [])),
            False,
        )
    except Exception as exc:
        warnings.append(
            f"Prediction fallback used for {inf.name} ({exc}); using conservative historical estimate."
        )
        fallback_views = float(max(inf.avg_views or 0, (inf.followers or 0) * 0.08, 1000.0))
        fallback_eng = fallback_views * max((inf.engagement_rate or 2.0) / 100.0, 0.01)
        return fallback_views, fallback_eng, 45.0, ["ml_prediction_fallback"], True


def _solve_slsqp_allocation(
    eligible: list[dict[str, Any]],
    deployable_budget: float,
    min_pct: float,
    max_pct: float,
) -> tuple[np.ndarray, dict[str, Any]]:
    """Solve concave utility maximization with SciPy SLSQP under budget & min/max constraints."""
    n = len(eligible)
    w_min = max(0.0, min(1.0, min_pct / 100.0))
    w_max = max(0.05, min(1.0, max_pct / 100.0))
    if w_min > w_max:
        w_min = w_max

    # Select largest feasible subset if n * w_min > 1 (drop lowest-utility creators)
    ranked_indices = sorted(range(n), key=lambda i: eligible[i]["utility"], reverse=True)
    if w_min > 0 and n * w_min > 1.0:
        max_k = max(1, int(np.floor(1.0 / w_min)))
        active_indices = ranked_indices[:max_k]
    else:
        active_indices = ranked_indices

    k = len(active_indices)
    utilities = np.array([max(eligible[i]["utility"], 0.05) for i in active_indices], dtype=float)
    sat_scales = np.array(
        [max(eligible[i]["cost"] / max(deployable_budget, 1.0), 0.08) for i in active_indices],
        dtype=float,
    )

    # Cap individual share by both max_allocation_pct and cost-sanity cap (at most 2.5x single package)
    upper_bounds = np.array(
        [
            min(
                w_max,
                max(w_min, (eligible[i]["cost"] * 2.5) / max(deployable_budget, 1.0))
                if deployable_budget > eligible[i]["cost"] * 2.5
                else w_max,
            )
            for i in active_indices
        ],
        dtype=float,
    )
    # Ensure upper bounds can absorb budget if k * w_max >= 1
    if float(np.sum(upper_bounds)) < 1.0 and k * w_max >= 1.0:
        upper_bounds = np.full(k, w_max, dtype=float)

    lower_bounds = np.minimum(np.full(k, w_min, dtype=float), upper_bounds)
    target_sum = min(1.0, float(np.sum(upper_bounds)))

    def neg_utility(w: np.ndarray) -> float:
        return -float(np.sum(utilities * np.log1p(np.maximum(w, 0.0) / sat_scales)))

    def neg_utility_jac(w: np.ndarray) -> np.ndarray:
        return -(utilities / (sat_scales + np.maximum(w, 0.0)))

    # Initial feasible guess proportional to utility, clipped to bounds
    u_sum = float(np.sum(utilities)) or 1.0
    w0 = np.clip((utilities / u_sum) * target_sum, lower_bounds, upper_bounds)

    constraints = [
        {"type": "ineq", "fun": lambda w: 1.0 - float(np.sum(w))},
        {"type": "eq", "fun": lambda w: float(np.sum(w)) - target_sum},
    ]
    bounds = list(zip(lower_bounds.tolist(), upper_bounds.tolist()))

    res = minimize(
        neg_utility,
        w0,
        method="SLSQP",
        jac=neg_utility_jac,
        bounds=bounds,
        constraints=constraints,
        options={"ftol": 1e-10, "maxiter": 300},
    )

    if res.success and np.all(np.isfinite(res.x)):
        w_active = np.clip(res.x, lower_bounds, upper_bounds)
        solver_converged = True
    else:
        # Safe feasible projection fallback if SLSQP hits numerical edge
        w_active = np.clip((utilities / u_sum) * target_sum, lower_bounds, upper_bounds)
        solver_converged = False

    # Enforce sum <= 1.0 strictly
    s = float(np.sum(w_active))
    if s > 1.0:
        w_active = w_active / s

    full_weights = np.zeros(n, dtype=float)
    for pos, orig_idx in enumerate(active_indices):
        full_weights[orig_idx] = float(w_active[pos])

    meta = {
        "solver": "scipy.optimize.SLSQP",
        "converged": solver_converged,
        "message": str(res.message),
        "iterations": int(getattr(res, "nit", 0)),
        "active_creators": k,
        "dropped_for_min_constraint": n - k,
        "effective_max_deployable_pct": round(target_sum * 100.0, 2),
        "objective_value": round(-neg_utility(w_active), 4),
    }
    return full_weights, meta


def run_budget_optimization(
    db: Session,
    *,
    total_budget: float,
    campaign_id: int | None = None,
    creator_ids: list[int] | None = None,
    target_audience: str | None = None,
    objective: str | None = None,
    reserve_pct: float = 10.0,
    min_allocation_pct: float = 5.0,
    max_allocation_pct: float = 40.0,
    max_acceptable_risk: float = 38.0,
    risk_tolerance: str = "balanced",
) -> dict[str, Any]:
    """Run full constrained optimization integrating ML, Trend Scout, and Campaign Auditor."""
    generated_at = datetime.now(timezone.utc).isoformat()
    warnings: list[str] = [PRICING_DISCLAIMER]

    campaign = None
    if campaign_id is not None:
        campaign = db.query(Campaign).filter(Campaign.id == campaign_id).first()

    effective_objective = objective or (campaign.objective if campaign else "Brand Awareness")
    effective_audience = (
        (target_audience or "").strip()
        or (campaign.target_audience if campaign else "General digital audience")
    )
    weights = OBJECTIVE_WEIGHT_PROFILES.get(
        effective_objective, OBJECTIVE_WEIGHT_PROFILES["Brand Awareness"]
    )
    risk_penalty_weight = RISK_PENALTY_BY_TOLERANCE.get(risk_tolerance, 0.40)

    assumptions = [
        f"Utility weights tuned for '{effective_objective}': reach={weights['reach']}, ML performance={weights['ml_score']}, cost efficiency={weights['efficiency']}, audience relevance={weights['audience_relevance']}, trend relevance={weights['trend_relevance']}.",
        f"Risk penalty coefficient ({risk_tolerance}): -{risk_penalty_weight} × (audit_risk_score / 100).",
        f"Concave log-utility models diminishing marginal reach beyond each creator's base package cost.",
        f"Reserve holdback: {reserve_pct:.1f}% kept unspent; individual bounds: {min_allocation_pct:.1f}%–{max_allocation_pct:.1f}% of deployable budget.",
        f"Creators with Campaign Auditor risk score > {max_acceptable_risk:.0f}/100 are excluded automatically.",
    ]

    # Query selected creators
    query = db.query(Influencer)
    if creator_ids is not None:
        query = query.filter(Influencer.id.in_(creator_ids))
    creators = query.order_by(Influencer.id.asc()).all()

    # Pull live signals from Phase 5 agents
    trend_result = run_trend_scout(db, campaign_id=campaign_id)
    auditor_result = run_campaign_auditor(db, campaign_id=campaign_id)

    cat_signal_map = {
        row["category"]: row
        for row in (trend_result.get("details", {}).get("category_summary") or [])
    }
    audit_map = {
        row["id"]: row
        for row in (auditor_result.get("details", {}).get("creator_audits") or [])
    }

    # Build enriched creator candidates
    all_candidates: list[dict[str, Any]] = []
    eligible: list[dict[str, Any]] = []
    excluded: list[dict[str, Any]] = []

    for inf in creators:
        audit = audit_map.get(inf.id, {})
        risk_score = float(audit.get("audit_risk_score", inf.risk_score or 25.0))
        risk_level = audit.get("risk_tier", _risk_tier(risk_score))

        # Audience relevance combines DB fit score + campaign alignment
        aud_rel = float(inf.audience_fit_score or 70.0) / 100.0
        if campaign is not None:
            if inf.category.lower() == (campaign.category or "").lower():
                aud_rel = min(1.0, aud_rel + 0.08)
            else:
                aud_rel = max(0.30, aud_rel - 0.10)
            if (
                campaign.preferred_platform != "Multi-Platform"
                and inf.platform.lower() != (campaign.preferred_platform or "").lower()
            ):
                aud_rel = max(0.30, aud_rel - 0.07)

        # Trend relevance from Trend Scout
        cat_info = cat_signal_map.get(inf.category, {})
        sig = cat_info.get("signal", "Neutral")
        trend_rel = 0.85 if sig == "Growing" else 0.42 if sig == "Declining / Lagging" else 0.65
        if trend_result.get("details", {}).get("top_platform") == inf.platform:
            trend_rel = min(1.0, trend_rel + 0.12)

        exp_views, est_eng, ml_score, imputed, used_fallback = _safe_predict(
            inf, audience_relevance=aud_rel * 100.0, warnings=warnings
        )
        cost = float(inf.estimated_cost or 0.0)
        views_per_unit = exp_views / max(cost, 1.0)

        exclusion_reason = None
        if cost <= 0:
            exclusion_reason = "Invalid or missing creator cost."
        elif risk_score > max_acceptable_risk:
            exclusion_reason = (
                f"Audit risk score ({risk_score:.1f}/100) exceeds maximum acceptable threshold ({max_acceptable_risk:.0f}/100)."
            )

        cand = {
            "id": inf.id,
            "name": inf.name,
            "handle": inf.handle,
            "platform": inf.platform,
            "category": inf.category,
            "followers": inf.followers,
            "cost": cost,
            "predicted_views_base": exp_views,
            "estimated_engagement_base": est_eng,
            "ml_score": ml_score,
            "predicted_roi": float(inf.predicted_roi or 2.0),
            "views_per_unit": views_per_unit,
            "audience_relevance": round(aud_rel, 3),
            "trend_relevance": round(trend_rel, 3),
            "trend_signal": sig,
            "risk_score": round(risk_score, 1),
            "risk_level": risk_level,
            "needs_manual_review": bool(audit.get("needs_manual_review", False)),
            "imputed_fields": imputed,
            "prediction_fallback": used_fallback,
            "excluded": exclusion_reason is not None,
            "exclusion_reason": exclusion_reason,
        }
        all_candidates.append(cand)
        if exclusion_reason:
            excluded.append(
                {
                    "influencer_id": inf.id,
                    "name": inf.name,
                    "handle": inf.handle,
                    "platform": inf.platform,
                    "category": inf.category,
                    "estimated_cost": cost,
                    "risk_score": round(risk_score, 1),
                    "risk_level": risk_level,
                    "reason": exclusion_reason,
                }
            )
        else:
            eligible.append(cand)

    total_budget = round(max(0.0, float(total_budget)), 2)
    reserve_budget = round(total_budget * (max(0.0, min(50.0, reserve_pct)) / 100.0), 2)
    deployable_budget = round(max(0.0, total_budget - reserve_budget), 2)

    baseline = _compute_baseline_equal_split(all_candidates, total_budget)

    # Edge case 1: Zero budget
    if total_budget <= 0:
        return {
            "status": "zero_budget",
            "solver": "scipy.optimize.SLSQP",
            "campaign_id": campaign.id if campaign else None,
            "campaign_name": campaign.name if campaign else None,
            "objective": effective_objective,
            "target_audience": effective_audience,
            "total_budget": 0.0,
            "reserve_pct": reserve_pct,
            "reserve_budget": 0.0,
            "deployable_budget": 0.0,
            "allocated_total": 0.0,
            "unallocated_budget": 0.0,
            "total_accounted_for": 0.0,
            "predicted_campaign_reach": 0,
            "predicted_total_views": 0,
            "estimated_total_engagement": 0,
            "expected_cost_efficiency": 0.0,
            "blended_roi": 0.0,
            "portfolio_risk_score": 0.0,
            "allocations": [],
            "excluded_creators": excluded,
            "comparison": {
                "initial": baseline,
                "optimized": {
                    "allocated_total": 0.0,
                    "projected_views": 0,
                    "expected_reach": 0,
                    "avg_cost_efficiency": 0.0,
                    "portfolio_risk_score": 0.0,
                    "high_risk_exposure": 0.0,
                },
                "delta": {
                    "views_diff": 0,
                    "views_pct": 0.0,
                    "reach_diff": 0,
                    "efficiency_diff": 0.0,
                    "risk_diff": 0.0,
                    "high_risk_exposure_avoided": 0.0,
                },
            },
            "weights_used": weights,
            "assumptions": assumptions,
            "solver_meta": {"solver": "none", "converged": True, "message": "Zero budget supplied."},
            "explanation": "Total campaign budget is ₹0, so no creator investments can be allocated. Increase the budget to run mathematical optimization.",
            "warnings": warnings + ["Total budget must be greater than zero to allocate funds."],
            "data_source": DATA_SOURCE,
            "is_synthetic": True,
            "pricing_disclaimer": PRICING_DISCLAIMER,
            "generated_at": generated_at,
        }

    # Edge case 2: No suitable creators available
    if not eligible:
        return {
            "status": "no_suitable_creators",
            "solver": "scipy.optimize.SLSQP",
            "campaign_id": campaign.id if campaign else None,
            "campaign_name": campaign.name if campaign else None,
            "objective": effective_objective,
            "target_audience": effective_audience,
            "total_budget": total_budget,
            "reserve_pct": reserve_pct,
            "reserve_budget": total_budget,
            "deployable_budget": 0.0,
            "allocated_total": 0.0,
            "unallocated_budget": 0.0,
            "total_accounted_for": total_budget,
            "predicted_campaign_reach": 0,
            "predicted_total_views": 0,
            "estimated_total_engagement": 0,
            "expected_cost_efficiency": 0.0,
            "blended_roi": 0.0,
            "portfolio_risk_score": 0.0,
            "allocations": [],
            "excluded_creators": excluded,
            "comparison": {
                "initial": baseline,
                "optimized": {
                    "allocated_total": 0.0,
                    "projected_views": 0,
                    "expected_reach": 0,
                    "avg_cost_efficiency": 0.0,
                    "portfolio_risk_score": 0.0,
                    "high_risk_exposure": 0.0,
                },
                "delta": {
                    "views_diff": -baseline["projected_views"],
                    "views_pct": -100.0 if baseline["projected_views"] > 0 else 0.0,
                    "reach_diff": -baseline["expected_reach"],
                    "efficiency_diff": -baseline["avg_cost_efficiency"],
                    "risk_diff": -baseline["portfolio_risk_score"],
                    "high_risk_exposure_avoided": baseline["high_risk_exposure"],
                },
            },
            "weights_used": weights,
            "assumptions": assumptions,
            "solver_meta": {"solver": "none", "converged": True, "message": "No eligible creators."},
            "explanation": (
                f"No suitable creators passed eligibility checks (max acceptable risk {max_acceptable_risk:.0f}/100). "
                f"The full budget ({total_budget:,.0f}) is preserved in reserve until creators are vetted or risk limits adjusted."
            ),
            "warnings": warnings + ["Zero eligible creators available under current selection and risk limit."],
            "data_source": DATA_SOURCE,
            "is_synthetic": True,
            "pricing_disclaimer": PRICING_DISCLAIMER,
            "generated_at": generated_at,
        }

    # Edge case 3: Insufficient budget to cover even the cheapest eligible creator package
    min_creator_cost = min(c["cost"] for c in eligible)
    if deployable_budget < min_creator_cost:
        min_required_total = round(min_creator_cost / max(1.0 - reserve_pct / 100.0, 0.01), 2)
        return {
            "status": "insufficient_budget",
            "solver": "scipy.optimize.SLSQP",
            "campaign_id": campaign.id if campaign else None,
            "campaign_name": campaign.name if campaign else None,
            "objective": effective_objective,
            "target_audience": effective_audience,
            "total_budget": total_budget,
            "reserve_pct": reserve_pct,
            "reserve_budget": total_budget,
            "deployable_budget": deployable_budget,
            "allocated_total": 0.0,
            "unallocated_budget": 0.0,
            "total_accounted_for": total_budget,
            "predicted_campaign_reach": 0,
            "predicted_total_views": 0,
            "estimated_total_engagement": 0,
            "expected_cost_efficiency": 0.0,
            "blended_roi": 0.0,
            "portfolio_risk_score": 0.0,
            "allocations": [],
            "excluded_creators": excluded,
            "comparison": {
                "initial": baseline,
                "optimized": {
                    "allocated_total": 0.0,
                    "projected_views": 0,
                    "expected_reach": 0,
                    "avg_cost_efficiency": 0.0,
                    "portfolio_risk_score": 0.0,
                    "high_risk_exposure": 0.0,
                },
                "delta": {
                    "views_diff": -baseline["projected_views"],
                    "views_pct": -100.0 if baseline["projected_views"] > 0 else 0.0,
                    "reach_diff": -baseline["expected_reach"],
                    "efficiency_diff": -baseline["avg_cost_efficiency"],
                    "risk_diff": -baseline["portfolio_risk_score"],
                    "high_risk_exposure_avoided": baseline["high_risk_exposure"],
                },
            },
            "weights_used": weights,
            "assumptions": assumptions,
            "solver_meta": {
                "solver": "none",
                "converged": True,
                "message": f"Deployable budget ({deployable_budget:,.0f}) below minimum creator cost ({min_creator_cost:,.0f}).",
            },
            "explanation": (
                f"After holding {reserve_pct:.1f}% reserve ({reserve_budget:,.0f}), deployable budget ({deployable_budget:,.0f}) "
                f"cannot cover the lowest-cost eligible creator package ({min_creator_cost:,.0f}). "
                f"Increase total budget to at least {min_required_total:,.0f} or lower the reserve percentage."
            ),
            "warnings": warnings
            + [
                f"Insufficient deployable budget: need at least {min_creator_cost:,.0f} deployable (~{min_required_total:,.0f} total with {reserve_pct:.1f}% reserve)."
            ],
            "data_source": DATA_SOURCE,
            "is_synthetic": True,
            "pricing_disclaimer": PRICING_DISCLAIMER,
            "generated_at": generated_at,
        }

    # Normalize metrics across eligible creators for transparent utility computation
    max_views = max(c["predicted_views_base"] for c in eligible) or 1.0
    max_eff = max(c["views_per_unit"] for c in eligible) or 1.0
    for c in eligible:
        reach_norm = c["predicted_views_base"] / max_views
        ml_norm = c["ml_score"] / 100.0
        eff_norm = c["views_per_unit"] / max_eff
        risk_penalty = risk_penalty_weight * (c["risk_score"] / 100.0)
        utility = (
            weights["reach"] * reach_norm
            + weights["ml_score"] * ml_norm
            + weights["efficiency"] * eff_norm
            + weights["audience_relevance"] * c["audience_relevance"]
            + weights["trend_relevance"] * c["trend_relevance"]
            - risk_penalty
        )
        c["utility"] = round(float(max(utility, 0.05)), 4)

    # Solve constrained mathematical optimization
    opt_weights, solver_meta = _solve_slsqp_allocation(
        eligible=eligible,
        deployable_budget=deployable_budget,
        min_pct=min_allocation_pct,
        max_pct=max_allocation_pct,
    )

    allocations: list[dict[str, Any]] = []
    allocated_total = 0.0
    total_views = 0
    total_engagement = 0
    weighted_risk = 0.0
    weighted_roi = 0.0

    for c, w in zip(eligible, opt_weights):
        if w <= 1e-6:
            continue
        raw_amount = round(float(deployable_budget * w), 2)
        # Strict safeguard: never exceed deployable_budget
        if allocated_total + raw_amount > deployable_budget:
            raw_amount = round(max(0.0, deployable_budget - allocated_total), 2)
        allocated_total = round(allocated_total + raw_amount, 2)

        est_views = int(round(raw_amount * c["views_per_unit"]))
        est_eng = int(round(raw_amount * (c["estimated_engagement_base"] / max(c["cost"], 1.0))))
        cost_eff = round((est_views / max(raw_amount, 1.0)) * 1000.0, 1)
        cpm = round((raw_amount / max(est_views, 1)) * 1000.0, 2)
        pct_of_total = round((raw_amount / total_budget) * 100.0, 2)
        pct_of_deployable = round((raw_amount / max(deployable_budget, 1.0)) * 100.0, 2)

        total_views += est_views
        total_engagement += est_eng
        weighted_risk += c["risk_score"] * raw_amount
        weighted_roi += c["predicted_roi"] * raw_amount

        reason_bits = [
            f"Utility {c['utility']:.2f}",
            f"ML score {c['ml_score']:.1f}/100",
            f"trend {c['trend_signal'].lower()}",
            f"risk {c['risk_level']} ({c['risk_score']}/100)",
        ]
        if c["needs_manual_review"]:
            reason_bits.append("flagged for light review")
        if c["prediction_fallback"]:
            reason_bits.append("fallback estimate used")
        reason = (
            f"Allocated {pct_of_total:.1f}% of total budget based on {', '.join(reason_bits)} "
            f"(~{cost_eff:,.0f} views per 1,000 invested)."
        )

        allocations.append(
            {
                "influencer_id": c["id"],
                "name": c["name"],
                "handle": c["handle"],
                "platform": c["platform"],
                "category": c["category"],
                "estimated_cost": c["cost"],
                "recommended_investment": raw_amount,
                "pct_of_total_budget": pct_of_total,
                "pct_of_deployable_budget": pct_of_deployable,
                "predicted_views": est_views,
                "estimated_engagement": est_eng,
                "expected_cost_efficiency": cost_eff,
                "predicted_cpm": cpm,
                "risk_score": c["risk_score"],
                "risk_level": c["risk_level"],
                "audience_relevance": round(c["audience_relevance"] * 100.0, 1),
                "trend_relevance": round(c["trend_relevance"] * 100.0, 1),
                "utility_score": c["utility"],
                "needs_manual_review": c["needs_manual_review"],
                "imputed_fields": c["imputed_fields"],
                "prediction_fallback": c["prediction_fallback"],
                "reason": reason,
            }
        )

    allocations.sort(key=lambda x: x["recommended_investment"], reverse=True)

    unallocated_budget = round(max(0.0, total_budget - reserve_budget - allocated_total), 2)
    total_accounted_for = round(allocated_total + reserve_budget + unallocated_budget, 2)
    predicted_reach = int(round(total_views * 1.45))
    avg_cost_efficiency = round((total_views / max(allocated_total, 1.0)) * 1000.0, 1)
    portfolio_risk = round(weighted_risk / max(allocated_total, 1.0), 1)
    blended_roi = round(weighted_roi / max(allocated_total, 1.0), 2)

    if unallocated_budget > 1.0:
        warnings.append(
            f"Allocation caps held back an extra {unallocated_budget:,.0f} to satisfy max-allocation / package-size constraints."
        )
    if solver_meta["dropped_for_min_constraint"] > 0:
        warnings.append(
            f"{solver_meta['dropped_for_min_constraint']} lower-utility creator(s) received ₹0 because allocating everyone above {min_allocation_pct:.1f}% would exceed deployable budget."
        )
    if excluded:
        warnings.append(
            f"Excluded {len(excluded)} creator(s) exceeding max acceptable risk ({max_acceptable_risk:.0f}/100): {', '.join(e['name'] for e in excluded)}."
        )

    optimized_summary = {
        "allocated_total": allocated_total,
        "projected_views": total_views,
        "expected_reach": predicted_reach,
        "avg_cost_efficiency": avg_cost_efficiency,
        "portfolio_risk_score": portfolio_risk,
        "high_risk_exposure": 0.0,
    }
    views_diff = total_views - baseline["projected_views"]
    views_pct = (
        round((views_diff / baseline["projected_views"]) * 100.0, 1)
        if baseline["projected_views"] > 0
        else 0.0
    )

    lead = allocations[0]
    explanation = (
        f"Using constrained concave optimization ({solver_meta['solver']}) for '{effective_objective}', "
        f"the engine reserves {reserve_budget:,.0f} ({reserve_pct:.1f}%) and allocates {allocated_total:,.0f} "
        f"across {len(allocations)} vetted creator(s), never exceeding the {total_budget:,.0f} cap. "
        f"{lead['name']} receives the largest share ({lead['pct_of_total_budget']:.1f}%) due to strong combined utility "
        f"({lead['utility_score']:.2f}), cost efficiency, and acceptable risk ({lead['risk_level']}). "
        f"Compared with an equal-split baseline, this changes projected views by {views_diff:+,} ({views_pct:+.1f}%) "
        f"and shifts portfolio risk by {portfolio_risk - baseline['portfolio_risk_score']:+.1f} pts."
    )

    return {
        "status": "optimal",
        "solver": solver_meta["solver"],
        "campaign_id": campaign.id if campaign else None,
        "campaign_name": campaign.name if campaign else None,
        "objective": effective_objective,
        "target_audience": effective_audience,
        "total_budget": total_budget,
        "reserve_pct": reserve_pct,
        "reserve_budget": reserve_budget,
        "deployable_budget": deployable_budget,
        "allocated_total": allocated_total,
        "unallocated_budget": unallocated_budget,
        "total_accounted_for": total_accounted_for,
        "predicted_campaign_reach": predicted_reach,
        "predicted_total_views": total_views,
        "estimated_total_engagement": total_engagement,
        "expected_cost_efficiency": avg_cost_efficiency,
        "blended_roi": blended_roi,
        "portfolio_risk_score": portfolio_risk,
        "allocations": allocations,
        "excluded_creators": excluded,
        "comparison": {
            "initial": baseline,
            "optimized": optimized_summary,
            "delta": {
                "views_diff": views_diff,
                "views_pct": views_pct,
                "reach_diff": predicted_reach - baseline["expected_reach"],
                "efficiency_diff": round(avg_cost_efficiency - baseline["avg_cost_efficiency"], 1),
                "risk_diff": round(portfolio_risk - baseline["portfolio_risk_score"], 1),
                "high_risk_exposure_avoided": baseline["high_risk_exposure"],
            },
        },
        "weights_used": weights,
        "assumptions": assumptions,
        "solver_meta": solver_meta,
        "explanation": explanation,
        "warnings": warnings,
        "data_source": DATA_SOURCE,
        "is_synthetic": True,
        "pricing_disclaimer": PRICING_DISCLAIMER,
        "generated_at": generated_at,
    }
