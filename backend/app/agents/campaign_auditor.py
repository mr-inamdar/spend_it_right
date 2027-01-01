"""Agent 3: Campaign Auditor — flags engagement anomalies, data gaps, and risk scores."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import numpy as np
from sqlalchemy.orm import Session

from app.models.domain import Campaign, Influencer

DATA_SOURCE = "synthetic_demo"
DATA_DISCLAIMER = (
    "Risk audits are computed from SQLite creator/campaign records and statistical "
    "heuristics only — no live bot detection or social platform API checks are performed."
)


def _expected_er_for_followers(followers: int) -> float:
    """Rough inverse-log expected engagement benchmark across creator tiers."""
    return float(np.clip(8.5 - 1.55 * np.log10(max(followers, 1_000) / 10_000), 2.5, 9.0))


def run_campaign_auditor(db: Session, campaign_id: int | None = None) -> dict[str, Any]:
    """Audit creators for suspicious patterns, data completeness, compatibility, and risk."""
    ran_at = datetime.now(timezone.utc).isoformat()
    influencers = db.query(Influencer).all()
    campaign = None
    if campaign_id is not None:
        campaign = db.query(Campaign).filter(Campaign.id == campaign_id).first()

    warnings: list[str] = [DATA_DISCLAIMER]

    if not influencers:
        return {
            "agent_name": "Campaign Auditor",
            "status": "insufficient_data",
            "recommendation": "No creators exist in SQLite to audit.",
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

    # Compute roster-level follower-to-engagement correlation
    followers_arr = np.array([float(i.followers) for i in influencers], dtype=float)
    er_arr = np.array([float(i.engagement_rate) for i in influencers], dtype=float)
    if len(influencers) >= 3 and np.std(followers_arr) > 0 and np.std(er_arr) > 0:
        follower_er_corr = float(np.corrcoef(followers_arr, er_arr)[0, 1])
    else:
        follower_er_corr = 0.0

    audits: list[dict[str, Any]] = []
    flagged: list[dict[str, Any]] = []

    for inf in influencers:
        flags: list[str] = []
        breakdown: dict[str, float] = {
            "engagement_anomaly_pts": 0.0,
            "follower_er_mismatch_pts": 0.0,
            "data_reliability_pts": 0.0,
            "brand_compatibility_pts": 0.0,
            "baseline_risk_pts": round(float(inf.risk_score) * 0.35, 1),
        }

        views_to_followers = inf.avg_views / max(inf.followers, 1)
        likes = inf.avg_likes
        comments = inf.avg_comments

        # 1. Suspicious engagement pattern checks
        if views_to_followers < 0.12:
            breakdown["engagement_anomaly_pts"] += 16.0
            flags.append(f"Low views-to-followers ratio ({views_to_followers:.2f}x < 0.12x benchmark).")
        elif views_to_followers > 0.90:
            breakdown["engagement_anomaly_pts"] += 12.0
            flags.append(f"Unusually high views-to-followers ratio ({views_to_followers:.2f}x) — verify paid boost.")

        if likes is not None and comments is not None and likes > 0:
            c_to_l = comments / likes
            if c_to_l < 0.02:
                breakdown["engagement_anomaly_pts"] += 18.0
                flags.append(f"Very low comment-to-like ratio ({c_to_l:.3f}) — potential passive/inauthentic likes.")
            elif c_to_l > 0.18:
                breakdown["engagement_anomaly_pts"] += 14.0
                flags.append(f"Elevated comment-to-like ratio ({c_to_l:.3f}) — verify comment authenticity.")

        # 2. Follower-to-engagement relationship check
        expected_er = _expected_er_for_followers(inf.followers)
        er_gap = inf.engagement_rate - expected_er
        if inf.followers >= 500_000 and inf.engagement_rate >= 7.5:
            breakdown["follower_er_mismatch_pts"] += 15.0
            flags.append(
                f"Macro creator ({inf.followers:,} followers) shows unusually high engagement ({inf.engagement_rate:.1f}% vs. ~{expected_er:.1f}% tier benchmark) — audit audience quality."
            )
        elif er_gap <= -1.8:
            breakdown["follower_er_mismatch_pts"] += 18.0
            flags.append(
                f"Engagement rate ({inf.engagement_rate:.1f}%) sits {abs(er_gap):.1f} pts below follower-tier benchmark ({expected_er:.1f}%)."
            )

        # 3. Missing or unreliable data checks
        if not inf.analysed:
            breakdown["data_reliability_pts"] += 16.0
            flags.append("Creator has not completed analysis (analysed=False).")
        if inf.last_analysed_at is None:
            breakdown["data_reliability_pts"] += 8.0
            flags.append("Missing last_analysed_at timestamp.")
        if likes is None or comments is None:
            breakdown["data_reliability_pts"] += 14.0
            flags.append("Missing avg_likes or avg_comments history.")

        # 4. Brand/campaign compatibility check
        compatibility = "N/A (workspace-wide)"
        if campaign is not None:
            mismatches = []
            if inf.category.lower() != (campaign.category or "").lower():
                breakdown["brand_compatibility_pts"] += 10.0
                mismatches.append(f"category '{inf.category}' ≠ '{campaign.category}'")
            if (
                campaign.preferred_platform != "Multi-Platform"
                and inf.platform.lower() != (campaign.preferred_platform or "").lower()
            ):
                breakdown["brand_compatibility_pts"] += 8.0
                mismatches.append(f"platform '{inf.platform}' ≠ '{campaign.preferred_platform}'")
            if inf.estimated_cost > campaign.budget:
                breakdown["brand_compatibility_pts"] += 14.0
                mismatches.append(f"cost {inf.estimated_cost:,.0f} exceeds campaign budget {campaign.budget:,.0f}")
            compatibility = "Aligned" if not mismatches else "Partial mismatch: " + "; ".join(mismatches)
            if mismatches:
                flags.append(f"Compatibility gap with '{campaign.name}': {', '.join(mismatches)}.")

        total_risk = round(float(np.clip(sum(breakdown.values()), 0.0, 100.0)), 1)
        needs_review = (
            total_risk >= 30.0
            or (not inf.analysed)
            or breakdown["engagement_anomaly_pts"] >= 12.0
            or breakdown["follower_er_mismatch_pts"] >= 15.0
        )
        risk_tier = "High" if total_risk >= 40 else "Medium" if total_risk >= 24 else "Low"

        record = {
            "id": inf.id,
            "name": inf.name,
            "handle": inf.handle,
            "platform": inf.platform,
            "category": inf.category,
            "followers": inf.followers,
            "engagement_rate": inf.engagement_rate,
            "expected_tier_er": round(expected_er, 2),
            "views_to_followers": round(views_to_followers, 3),
            "audit_risk_score": total_risk,
            "risk_tier": risk_tier,
            "needs_manual_review": needs_review,
            "compatibility": compatibility,
            "risk_breakdown": breakdown,
            "flags": flags,
        }
        audits.append(record)
        if needs_review:
            flagged.append(record)

    audits.sort(key=lambda r: r["audit_risk_score"], reverse=True)
    flagged.sort(key=lambda r: r["audit_risk_score"], reverse=True)

    # Campaign brief data completeness audit
    campaign_audit = None
    if campaign is not None:
        missing_brief_fields = []
        for field in ("brand_name", "product_service", "description", "target_location", "start_date", "end_date"):
            val = getattr(campaign, field, None)
            if val is None or (isinstance(val, str) and not val.strip()):
                missing_brief_fields.append(field)
        campaign_audit = {
            "campaign_id": campaign.id,
            "name": campaign.name,
            "missing_brief_fields": missing_brief_fields,
            "is_brief_complete": len(missing_brief_fields) == 0,
        }
        if missing_brief_fields:
            warnings.append(
                f"Campaign '{campaign.name}' is missing brief fields: {', '.join(missing_brief_fields)}."
            )

    portfolio_risk = round(float(np.mean([a["audit_risk_score"] for a in audits])), 1)
    high_risk_count = sum(1 for a in audits if a["risk_tier"] == "High")

    evidence = [
        f"Audited {len(audits)} creators; average audit risk score is {portfolio_risk}/100 ({high_risk_count} High risk, {len(flagged)} flagged for manual review).",
        f"Roster follower-to-engagement Pearson correlation is r = {follower_er_corr:+.2f} (negative correlation is typical due to audience dilution).",
    ]
    if follower_er_corr > 0.25:
        warnings.append(
            f"Positive follower-to-engagement correlation (r = {follower_er_corr:+.2f}) detected across roster — inspect macro creators for abnormal ER spikes."
        )
    if flagged:
        summary = ", ".join(f"{f['name']} (risk {f['audit_risk_score']})" for f in flagged[:3])
        evidence.append(f"Flagged for manual review: {summary}.")
    else:
        evidence.append("No creators exceeded anomaly or manual-review risk thresholds.")

    low_risk_creators = [a["name"] for a in sorted(audits, key=lambda x: x["audit_risk_score"]) if not a["needs_manual_review"]][:3]
    if low_risk_creators:
        evidence.append(f"Lowest-risk vetted creators: {', '.join(low_risk_creators)}.")

    if flagged:
        for f in flagged[:3]:
            warnings.append(f"{f['name']} ({f['risk_tier']} risk, {f['audit_risk_score']}/100): {f['flags'][0] if f['flags'] else 'Requires review.'}")

    status = "warning" if (high_risk_count > 0 or len(flagged) >= max(2, len(audits) // 2)) else "ok"

    if flagged:
        recommendation = (
            f"Require manual review for {len(flagged)} creator(s) ({', '.join(f['name'] for f in flagged[:3])}) "
            f"before committing budget. Prefer lower-risk options ({', '.join(low_risk_creators) or 'none cleared'})."
        )
    else:
        recommendation = "All creators passed automated audit checks with acceptable risk profiles."

    confidence = int(round(min(86, max(50, 74 - (10 if any(not i.analysed for i in influencers) else 0) + (6 if campaign else 0)))))

    return {
        "agent_name": "Campaign Auditor",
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
            "portfolio_risk_score": portfolio_risk,
            "follower_engagement_correlation": round(follower_er_corr, 3),
            "flagged_count": len(flagged),
            "flagged_creators": flagged,
            "creator_audits": audits,
            "campaign_audit": campaign_audit,
        },
        "ran_at": ran_at,
    }
