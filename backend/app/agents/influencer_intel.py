"""Agent 2: Influencer Intel — scores & compares creators via the Phase 4 ML pipeline."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import numpy as np
from sqlalchemy.orm import Session

from app.ml.predictor import get_model_metrics, score_influencer_record
from app.models.domain import Campaign, Influencer

DATA_SOURCE = "synthetic_demo"
DATA_DISCLAIMER = (
    "Predicted views, engagement, and cost efficiency are powered by the Phase 4 "
    "scikit-learn regression pipeline trained on synthetic data (not verified real-world outcomes)."
)


def run_influencer_intel(db: Session, campaign_id: int | None = None) -> dict[str, Any]:
    """Evaluate all influencers using the Phase 4 ML pipeline and rank cost efficiency."""
    ran_at = datetime.now(timezone.utc).isoformat()
    influencers = db.query(Influencer).all()
    campaign = None
    if campaign_id is not None:
        campaign = db.query(Campaign).filter(Campaign.id == campaign_id).first()

    warnings: list[str] = [DATA_DISCLAIMER]

    if not influencers:
        return {
            "agent_name": "Influencer Intel",
            "status": "insufficient_data",
            "recommendation": "No influencer records found in SQLite to evaluate.",
            "confidence": 10,
            "evidence": ["0 rows found in influencers table."],
            "warnings": warnings,
            "data_source": DATA_SOURCE,
            "is_synthetic": True,
            "campaign_id": campaign.id if campaign else None,
            "campaign_name": campaign.name if campaign else None,
            "details": {},
            "ran_at": ran_at,
        }

    ml_metrics = get_model_metrics()
    views_r2 = ml_metrics["targets"]["expected_campaign_views"]["metrics"]["r2"]
    eng_r2 = ml_metrics["targets"]["estimated_engagement"]["metrics"]["r2"]

    scored: list[dict[str, Any]] = []
    for inf in influencers:
        # Boost or adjust relevance input transparently when matching a specific campaign
        relevance = float(inf.audience_fit_score)
        platform_match = True
        category_match = True
        budget_fit = True

        if campaign is not None:
            platform_match = (
                campaign.preferred_platform == "Multi-Platform"
                or inf.platform.lower() == (campaign.preferred_platform or "").lower()
            )
            category_match = inf.category.lower() == (campaign.category or "").lower()
            budget_fit = inf.estimated_cost <= campaign.budget
            if not category_match:
                relevance = max(40.0, relevance - 12.0)
            if not platform_match:
                relevance = max(40.0, relevance - 8.0)

        pred = score_influencer_record(inf, audience_relevance=relevance)
        exp_views = pred["expected_campaign_views"]
        est_eng = pred["estimated_engagement"]
        cost = max(float(inf.estimated_cost), 1.0)

        predicted_cpm = (cost / max(exp_views, 1)) * 1000.0
        cost_per_engagement = cost / max(est_eng, 1)
        views_per_cost = exp_views / cost

        scored.append(
            {
                "id": inf.id,
                "name": inf.name,
                "handle": inf.handle,
                "platform": inf.platform,
                "category": inf.category,
                "followers": inf.followers,
                "estimated_cost": inf.estimated_cost,
                "expected_campaign_views": exp_views,
                "expected_views_range": [
                    pred["expected_views_interval"]["low"],
                    pred["expected_views_interval"]["high"],
                ],
                "estimated_engagement": est_eng,
                "predicted_engagement_rate": pred["predicted_engagement_rate"],
                "ml_performance_score": pred["predicted_performance_score"],
                "predicted_cpm": round(predicted_cpm, 2),
                "cost_per_engagement": round(cost_per_engagement, 2),
                "views_per_cost_unit": round(views_per_cost, 2),
                "platform_match": platform_match,
                "category_match": category_match,
                "budget_fit": budget_fit,
                "analysed": bool(inf.analysed),
                "imputed_fields": pred["imputed_fields"],
                "models_used": pred["models_used"],
            }
        )

    # Normalize cost efficiency (inverse CPM) across roster to compute ranking score
    cpms = np.array([s["predicted_cpm"] for s in scored], dtype=float)
    min_cpm, max_cpm = float(cpms.min()), float(cpms.max())
    cpm_span = max(max_cpm - min_cpm, 0.01)

    for s in scored:
        efficiency_norm = 100.0 * (1.0 - (s["predicted_cpm"] - min_cpm) / cpm_span)
        fit_bonus = 0.0
        if campaign is not None:
            if s["category_match"]:
                fit_bonus += 8.0
            if s["platform_match"]:
                fit_bonus += 6.0
            if not s["budget_fit"]:
                fit_bonus -= 20.0
        s["cost_efficiency_score"] = round(float(efficiency_norm), 1)
        s["composite_rank_score"] = round(
            float(s["ml_performance_score"] * 0.60 + efficiency_norm * 0.40 + fit_bonus),
            1,
        )

    ranked = sorted(scored, key=lambda x: x["composite_rank_score"], reverse=True)
    top3 = ranked[:3]
    best = ranked[0]
    worst = ranked[-1]

    unanalysed_count = sum(1 for s in scored if not s["analysed"])
    imputed_count = sum(1 for s in scored if s["imputed_fields"])

    evidence = [
        f"Scored {len(ranked)} creators via Phase 4 ML ({best['models_used']['expected_campaign_views']}, views R²={views_r2:.3f}, eng R²={eng_r2:.3f} on synthetic test split).",
        f"Top pick: {best['name']} ({best['platform']}, {best['category']}) — {best['expected_campaign_views']:,} exp. views, {best['estimated_engagement']:,} est. engagements, CPM {best['predicted_cpm']:.2f}, score {best['ml_performance_score']}/100.",
        f"Cost efficiency spread: best CPM is {min_cpm:.2f} ({min(scored, key=lambda s: s['predicted_cpm'])['name']}) vs. highest CPM {max_cpm:.2f} ({max(scored, key=lambda s: s['predicted_cpm'])['name']}).",
        f"Bottom-ranked creator: {worst['name']} (score {worst['ml_performance_score']}/100, {worst['expected_campaign_views']:,} exp. views, CPM {worst['predicted_cpm']:.2f}).",
    ]

    if campaign is not None:
        matched_count = sum(1 for s in scored if s["category_match"] and s["platform_match"])
        within_budget = sum(1 for s in scored if s["budget_fit"])
        evidence.append(
            f"Campaign fit for '{campaign.name}': {matched_count} creator(s) match both category ({campaign.category}) and platform ({campaign.preferred_platform}); {within_budget}/{len(scored)} fit within budget."
        )
        if matched_count == 0:
            warnings.append(
                f"No creator matches both {campaign.category} and {campaign.preferred_platform} exactly; rankings use cross-platform/category alternatives."
            )
        if within_budget == 0:
            warnings.append("No creator's estimated cost fits inside the selected campaign budget.")

    if unanalysed_count > 0:
        warnings.append(f"{unanalysed_count} creator(s) are marked unanalysed in the database.")
    if imputed_count > 0:
        warnings.append(f"{imputed_count} creator(s) required median imputation for missing ML features.")

    top_names = ", ".join(f"{t['name']} ({t['platform']})" for t in top3)
    recommendation = (
        f"Shortlist {top_names} based on ML-predicted reach, engagement quality, and cost efficiency. "
        f"{best['name']} leads with {best['expected_campaign_views']:,} expected views "
        f"(90% range: {best['expected_views_range'][0]:,}–{best['expected_views_range'][1]:,}) "
        f"at CPM {best['predicted_cpm']:.2f}."
    )

    status = "ok"
    if campaign is not None and not best["budget_fit"]:
        status = "warning"

    # Calibrated confidence based on ML model quality (synthetic caveat caps below 85)
    confidence = int(round(min(84, max(45, 50 + (views_r2 * 22 + eng_r2 * 14) - unanalysed_count * 2))))

    return {
        "agent_name": "Influencer Intel",
        "status": status,
        "recommendation": recommendation,
        "confidence": confidence,
        "evidence": evidence,
        "warnings": warnings,
        "data_source": DATA_SOURCE,
        "is_synthetic": True,
        "campaign_id": campaign.id if campaign else None,
        "campaign_name": campaign.name if campaign else None,
        "details": {
            "total_evaluated": len(ranked),
            "models_used": best["models_used"],
            "ml_metrics_summary": {"views_r2": views_r2, "engagement_r2": eng_r2},
            "top_recommendations": top3,
            "ranked_creators": ranked,
        },
        "ran_at": ran_at,
    }
