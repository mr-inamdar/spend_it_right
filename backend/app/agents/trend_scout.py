"""Agent 1: Trend Scout — analyses historical trend data and category momentum."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import numpy as np
from sqlalchemy.orm import Session

from app.models.domain import Campaign, Influencer, PerformanceTrendPoint

DATA_SOURCE = "synthetic_demo"
DATA_DISCLAIMER = (
    "Trend analysis uses seeded SQLite historical trend records and workspace "
    "demo metrics. There is no live social media API connection."
)

OBJECTIVE_SIGNAL_MAP = {
    "Brand Awareness": "view velocity and forecast outperformance",
    "Engagement": "engagement rate momentum and interaction velocity",
    "Product Launch": "short-term reach acceleration and high-view platforms",
    "Website Traffic": "sustained view volume and platform watch-depth",
    "Conversions": "conversion efficiency per unit spend",
}


def run_trend_scout(db: Session, campaign_id: int | None = None) -> dict[str, Any]:
    """Run quantitative trend analysis against SQLite trends, campaigns, and creators."""
    ran_at = datetime.now(timezone.utc).isoformat()
    trends = (
        db.query(PerformanceTrendPoint)
        .order_by(PerformanceTrendPoint.sort_order.asc())
        .all()
    )
    campaigns = db.query(Campaign).all()
    influencers = db.query(Influencer).all()

    campaign = None
    if campaign_id is not None:
        campaign = db.query(Campaign).filter(Campaign.id == campaign_id).first()

    warnings: list[str] = [DATA_DISCLAIMER]

    if not trends:
        return {
            "agent_name": "Trend Scout",
            "status": "insufficient_data",
            "recommendation": "No historical trend records are available in SQLite to evaluate momentum.",
            "confidence": 15,
            "evidence": ["0 rows found in performance_trends table."],
            "warnings": warnings,
            "data_source": DATA_SOURCE,
            "is_synthetic": True,
            "campaign_id": campaign.id if campaign else None,
            "campaign_name": campaign.name if campaign else None,
            "details": {},
            "ran_at": ran_at,
        }

    first = trends[0]
    latest = trends[-1]
    n_periods = len(trends)

    actual_views = np.array([t.actual_views for t in trends], dtype=float)
    predicted_views = np.array([t.predicted_views for t in trends], dtype=float)
    spends = np.array([t.spend for t in trends], dtype=float)
    conversions = np.array([t.conversions for t in trends], dtype=float)
    eng_rates = np.array([t.engagement_rate for t in trends], dtype=float)

    view_growth_pct = ((latest.actual_views - first.actual_views) / max(first.actual_views, 1.0)) * 100.0
    if n_periods > 1 and first.actual_views > 0:
        cmgr_pct = (((latest.actual_views / first.actual_views) ** (1.0 / (n_periods - 1))) - 1.0) * 100.0
    else:
        cmgr_pct = 0.0

    # Linear regression slope on views & engagement rate
    x = np.arange(n_periods, dtype=float)
    view_slope = float(np.polyfit(x, actual_views, 1)[0]) if n_periods > 1 else 0.0
    eng_delta = float(latest.engagement_rate - first.engagement_rate)

    # Acceleration: compare second-half avg MoM % growth vs first-half
    mom_growth = []
    for idx in range(1, n_periods):
        prev = actual_views[idx - 1]
        if prev > 0:
            mom_growth.append(((actual_views[idx] - prev) / prev) * 100.0)
    early_mom = float(np.mean(mom_growth[: max(1, len(mom_growth) // 2)])) if mom_growth else 0.0
    recent_mom = float(np.mean(mom_growth[len(mom_growth) // 2 :])) if mom_growth else 0.0
    momentum_label = (
        "Accelerating"
        if recent_mom > early_mom + 1.5
        else "Cooling"
        if recent_mom < early_mom - 1.5
        else "Steady Growth"
        if cmgr_pct > 2.0
        else "Flat / Declining"
    )

    # Conversion efficiency (conversions per 1,000 spend)
    conv_per_1k = (conversions / np.maximum(spends, 1.0)) * 1000.0
    conv_eff_change_pct = (
        ((conv_per_1k[-1] - conv_per_1k[0]) / max(conv_per_1k[0], 0.001)) * 100.0
    )

    # Forecast accuracy ratio on latest period
    latest_forecast_ratio = (latest.actual_views / max(latest.predicted_views, 1.0)) * 100.0

    # Category performance from live campaigns + influencers
    cat_stats: dict[str, dict[str, Any]] = {}
    for c in campaigns:
        entry = cat_stats.setdefault(
            c.category,
            {"category": c.category, "campaigns": 0, "actual_views": 0, "predicted_views": 0, "rois": [], "ers": []},
        )
        entry["campaigns"] += 1
        entry["actual_views"] += c.actual_views
        entry["predicted_views"] += c.predicted_views
        entry["rois"].append(c.roi_estimate)

    for inf in influencers:
        entry = cat_stats.setdefault(
            inf.category,
            {"category": inf.category, "campaigns": 0, "actual_views": 0, "predicted_views": 0, "rois": [], "ers": []},
        )
        entry["ers"].append(inf.engagement_rate)

    roster_median_er = float(np.median([i.engagement_rate for i in influencers])) if influencers else 5.0
    growing_categories: list[dict[str, Any]] = []
    declining_categories: list[dict[str, Any]] = []
    category_summary: list[dict[str, Any]] = []

    for cat, st in cat_stats.items():
        avg_er = round(float(np.mean(st["ers"])), 2) if st["ers"] else None
        avg_roi = round(float(np.mean(st["rois"])), 2) if st["rois"] else None
        if st["actual_views"] > 0 and st["predicted_views"] > 0:
            beat_pct = round(((st["actual_views"] - st["predicted_views"]) / st["predicted_views"]) * 100.0, 1)
        else:
            beat_pct = None

        is_growing = (
            (beat_pct is not None and beat_pct >= 0)
            or (beat_pct is None and avg_er is not None and avg_er >= roster_median_er)
        )
        is_declining = (
            (beat_pct is not None and beat_pct < -2.0)
            or (avg_er is not None and avg_er < roster_median_er * 0.78)
        )
        record = {
            "category": cat,
            "avg_engagement_rate": avg_er,
            "avg_roi_estimate": avg_roi,
            "forecast_vs_actual_pct": beat_pct,
            "signal": "Declining / Lagging" if is_declining else "Growing" if is_growing else "Neutral",
        }
        category_summary.append(record)
        if is_declining:
            declining_categories.append(record)
        elif is_growing:
            growing_categories.append(record)

    growing_categories.sort(
        key=lambda r: (r["forecast_vs_actual_pct"] if r["forecast_vs_actual_pct"] is not None else -99, r["avg_engagement_rate"] or 0),
        reverse=True,
    )

    # Platform engagement momentum from roster
    plat_groups: dict[str, list[float]] = {}
    for inf in influencers:
        plat_groups.setdefault(inf.platform, []).append(inf.engagement_rate)
    platform_summary = sorted(
        [
            {"platform": p, "avg_engagement_rate": round(float(np.mean(vals)), 2), "creator_count": len(vals)}
            for p, vals in plat_groups.items()
        ],
        key=lambda x: x["avg_engagement_rate"],
        reverse=True,
    )
    top_platform = platform_summary[0] if platform_summary else None

    evidence = [
        f"Views grew {view_growth_pct:+.1f}% from {first.period} ({first.actual_views:,}) to {latest.period} ({latest.actual_views:,}); CMGR is {cmgr_pct:.1f}%/month (slope {view_slope:+,.0f} views/month).",
        f"Engagement rate moved from {first.engagement_rate:.1f}% to {latest.engagement_rate:.1f}% ({eng_delta:+.1f} pts), with momentum classified as {momentum_label}.",
        f"Conversion efficiency shifted from {conv_per_1k[0]:.1f} to {conv_per_1k[-1]:.1f} conversions per 1,000 spend ({conv_eff_change_pct:+.1f}%).",
        f"Latest period ({latest.period}) delivered {latest_forecast_ratio:.1f}% of predicted views.",
    ]

    if growing_categories:
        top_cat = growing_categories[0]
        detail_bits = []
        if top_cat["forecast_vs_actual_pct"] is not None:
            detail_bits.append(f"{top_cat['forecast_vs_actual_pct']:+.1f}% vs. forecast")
        if top_cat["avg_engagement_rate"] is not None:
            detail_bits.append(f"{top_cat['avg_engagement_rate']}% avg ER")
        evidence.append(f"Top growing category: {top_cat['category']} ({', '.join(detail_bits)}).")

    if top_platform:
        evidence.append(
            f"Highest average engagement platform in roster: {top_platform['platform']} ({top_platform['avg_engagement_rate']}% across {top_platform['creator_count']} creators)."
        )

    if declining_categories:
        for dc in declining_categories:
            parts = []
            if dc["forecast_vs_actual_pct"] is not None:
                parts.append(f"{dc['forecast_vs_actual_pct']:+.1f}% vs. forecast")
            if dc["avg_engagement_rate"] is not None:
                parts.append(f"{dc['avg_engagement_rate']}% avg ER vs. median {roster_median_er:.1f}%")
            warnings.append(f"Lagging / declining signal in {dc['category']} ({', '.join(parts)}).")

    # Objective relevance if campaign selected
    status = "ok"
    objective_note = ""
    if campaign is not None:
        focus = OBJECTIVE_SIGNAL_MAP.get(campaign.objective, "overall view and engagement momentum")
        cat_match = next((c for c in category_summary if c["category"] == campaign.category), None)
        objective_note = (
            f" For '{campaign.name}' ({campaign.objective}), prioritize {focus}."
        )
        if cat_match and cat_match["signal"] == "Declining / Lagging":
            status = "warning"
            warnings.append(
                f"Campaign category '{campaign.category}' currently shows lagging trend signals relative to workspace peers."
            )
            objective_note += f" Note that {campaign.category} is currently lagging; consider testing adjacent high-momentum angles."
        if top_platform and campaign.preferred_platform and campaign.preferred_platform != top_platform["platform"]:
            warnings.append(
                f"Campaign targets {campaign.preferred_platform}, while {top_platform['platform']} leads roster engagement ({top_platform['avg_engagement_rate']}%)."
            )

    if cmgr_pct < 0 or (declining_categories and not growing_categories):
        status = "warning"

    top_cat_name = growing_categories[0]["category"] if growing_categories else "leading workspace categories"
    top_plat_name = top_platform["platform"] if top_platform else "short-form video"

    recommendation = (
        f"Trend momentum is {momentum_label.lower()} ({cmgr_pct:+.1f}% CMGR in views, {eng_delta:+.1f} pts ER). "
        f"Lean into {top_cat_name} on {top_plat_name} while monitoring underperforming categories."
        f"{objective_note}"
    )

    # Honest calibrated confidence: bounded below 82 because trend table is synthetic/6 periods
    base_conf = 52 + min(18, n_periods * 2.5) + min(10, len(campaigns))
    if declining_categories and not growing_categories:
        base_conf -= 8
    confidence = int(round(min(80, max(35, base_conf))))

    return {
        "agent_name": "Trend Scout",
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
            "periods_analysed": n_periods,
            "period_range": f"{first.period}–{latest.period}",
            "view_growth_pct": round(view_growth_pct, 1),
            "cmgr_pct": round(cmgr_pct, 2),
            "momentum_label": momentum_label,
            "engagement_delta_pts": round(eng_delta, 2),
            "conversion_efficiency_change_pct": round(conv_eff_change_pct, 1),
            "latest_forecast_attainment_pct": round(latest_forecast_ratio, 1),
            "top_category": growing_categories[0]["category"] if growing_categories else None,
            "top_platform": top_platform["platform"] if top_platform else None,
            "growing_categories": growing_categories,
            "declining_categories": declining_categories,
            "category_summary": category_summary,
            "platform_summary": platform_summary,
        },
        "ran_at": ran_at,
    }
