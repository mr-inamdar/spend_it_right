"""Decision Engine — combines outputs of all three independent AI agents."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy.orm import Session

from app.agents.campaign_auditor import run_campaign_auditor
from app.agents.influencer_intel import run_influencer_intel
from app.agents.trend_scout import run_trend_scout
from app.models.domain import Campaign

DATA_SOURCE = "synthetic_demo"
DATA_DISCLAIMER = (
    "Unified decision synthesizes three independent agents operating on SQLite demo/workspace "
    "records and synthetic Phase 4 ML predictions. It does not reflect live social media APIs."
)


def combine_agent_results(
    trend_result: dict[str, Any],
    intel_result: dict[str, Any],
    auditor_result: dict[str, Any],
    campaign: Campaign | None = None,
) -> dict[str, Any]:
    """Synthesize agent recommendations, surface disagreements, and produce unified advice."""
    decided_at = datetime.now(timezone.utc).isoformat()
    agents = [trend_result, intel_result, auditor_result]

    # Weighted confidence average (Intel & Auditor slightly higher when picking creators)
    weights = {
        "Trend Scout": 0.28,
        "Influencer Intel": 0.38,
        "Campaign Auditor": 0.34,
    }
    weighted_conf = sum(
        float(a.get("confidence", 50)) * weights.get(a.get("agent_name", ""), 0.33)
        for a in agents
    )

    disagreements: list[dict[str, str]] = []
    decision_reasons: list[str] = []

    top_intel = (intel_result.get("details", {}).get("top_recommendations") or [])
    flagged_audits = (auditor_result.get("details", {}).get("flagged_creators") or [])
    flagged_names = {f["name"]: f for f in flagged_audits}

    # Disagreement 1: Influencer Intel top pick(s) flagged by Campaign Auditor
    conflicting_picks = [c for c in top_intel if c["name"] in flagged_names]
    if conflicting_picks:
        names = ", ".join(c["name"] for c in conflicting_picks)
        reasons = "; ".join(
            f"{c['name']} (risk {flagged_names[c['name']]['audit_risk_score']}/100)"
            for c in conflicting_picks
        )
        disagreements.append(
            {
                "agents": "Influencer Intel vs. Campaign Auditor",
                "severity": "high",
                "issue": f"Top ML-ranked creator(s) flagged for manual review: {reasons}.",
                "resolution": f"Keep {names} conditional on manual audience verification before locking spend.",
            }
        )

    # Disagreement 2: Trend Scout top category/platform vs Intel #1 creator
    trend_top_cat = trend_result.get("details", {}).get("top_category")
    trend_top_plat = trend_result.get("details", {}).get("top_platform")
    if top_intel:
        lead = top_intel[0]
        if trend_top_cat and lead.get("category") != trend_top_cat:
            disagreements.append(
                {
                    "agents": "Trend Scout vs. Influencer Intel",
                    "severity": "medium",
                    "issue": f"Trend Scout favours '{trend_top_cat}', while Influencer Intel's #1 ranked creator ({lead['name']}) is in '{lead.get('category')}'.",
                    "resolution": "Split allocation or prioritize category-matched secondary creators if trend alignment is critical.",
                }
            )
        if trend_top_plat and lead.get("platform") != trend_top_plat:
            disagreements.append(
                {
                    "agents": "Trend Scout vs. Influencer Intel",
                    "severity": "low",
                    "issue": f"Trend Scout highlights {trend_top_plat} for highest engagement, while #1 creator ({lead['name']}) is on {lead.get('platform')}.",
                    "resolution": "Consider pairing the top pick with a high-engagement creator on the leading platform.",
                }
            )

    # Disagreement 3: Overall status tension (growth vs warning)
    if trend_result.get("status") == "ok" and auditor_result.get("status") == "warning":
        disagreements.append(
            {
                "agents": "Trend Scout vs. Campaign Auditor",
                "severity": "medium",
                "issue": "Trend Scout reports positive market momentum while Campaign Auditor raises elevated risk warnings.",
                "resolution": "Proceed selectively with low-risk vetted creators and complete manual checks on flagged profiles.",
            }
        )

    # Reconcile shortlisted creators: separate cleared vs conditional
    cleared_creators = [c for c in top_intel if c["name"] not in flagged_names]
    all_ranked = intel_result.get("details", {}).get("ranked_creators") or []
    if len(cleared_creators) < 2:
        for cand in all_ranked:
            if cand["name"] not in flagged_names and cand not in cleared_creators:
                cleared_creators.append(cand)
            if len(cleared_creators) >= 3:
                break

    # Determine unified action
    high_conflicts = sum(1 for d in disagreements if d["severity"] == "high")
    if any(a.get("status") == "insufficient_data" for a in agents):
        recommended_action = "insufficient_data"
        action_label = "Insufficient Data"
    elif auditor_result.get("status") == "warning" and not cleared_creators:
        recommended_action = "hold_for_audit"
        action_label = "Hold for Manual Audit"
    elif high_conflicts > 0 or auditor_result.get("status") == "warning" or trend_result.get("status") == "warning":
        recommended_action = "proceed_with_review"
        action_label = "Proceed with Manual Review"
    else:
        recommended_action = "proceed"
        action_label = "Proceed with Shortlist"

    # Disagreement penalty for honest confidence calibration
    penalty = sum(
        6 if d["severity"] == "high" else 3 if d["severity"] == "medium" else 1
        for d in disagreements
    )
    overall_confidence = int(round(min(84, max(25, weighted_conf - penalty))))

    # Decision reasons citing concrete evidence
    decision_reasons.append(
        f"Trend Scout ({trend_result.get('confidence')}% conf., status '{trend_result.get('status')}'): {trend_result.get('details', {}).get('momentum_label', 'N/A')} momentum ({trend_result.get('details', {}).get('cmgr_pct', 0):+.1f}% CMGR views)."
    )
    if top_intel:
        decision_reasons.append(
            f"Influencer Intel ({intel_result.get('confidence')}% conf.): ranks {top_intel[0]['name']} #1 ({top_intel[0]['expected_campaign_views']:,} ML-predicted views, CPM {top_intel[0]['predicted_cpm']:.2f})."
        )
    decision_reasons.append(
        f"Campaign Auditor ({auditor_result.get('confidence')}% conf., status '{auditor_result.get('status')}'): average risk {auditor_result.get('details', {}).get('portfolio_risk_score', 'N/A')}/100 with {len(flagged_audits)} creator(s) flagged for review."
    )
    if disagreements:
        decision_reasons.append(
            f"Detected {len(disagreements)} cross-agent disagreement(s), reducing unified confidence by {penalty} pts."
        )
    else:
        decision_reasons.append("All three agents are aligned with no major conflicts detected.")

    campaign_label = f" for '{campaign.name}'" if campaign else " across your workspace"
    cleared_names = ", ".join(c["name"] for c in cleared_creators[:3]) or "none cleared yet"
    conditional_names = ", ".join(c["name"] for c in conflicting_picks)

    if recommended_action == "proceed":
        unified_recommendation = (
            f"Proceed with shortlisted creators{campaign_label}: {cleared_names}. "
            f"Trend momentum supports investment and no high-risk conflicts were flagged."
        )
    elif recommended_action == "proceed_with_review":
        cond_text = (
            f" Hold {conditional_names} for manual audience verification before finalizing contracts."
            if conditional_names
            else " Review flagged warnings before locking budget."
        )
        unified_recommendation = (
            f"Proceed selectively{campaign_label} starting with lower-risk creators ({cleared_names})."
            f"{cond_text}"
        )
    elif recommended_action == "hold_for_audit":
        unified_recommendation = (
            f"Hold campaign commitments{campaign_label} until flagged data gaps and risk warnings are audited manually."
        )
    else:
        unified_recommendation = "Add sufficient campaign, trend, and influencer data before generating a unified decision."

    return {
        "decision_engine": "Unified Campaign Decision Engine",
        "recommended_action": recommended_action,
        "action_label": action_label,
        "unified_recommendation": unified_recommendation,
        "overall_confidence": overall_confidence,
        "decision_reasons": decision_reasons,
        "disagreements": disagreements,
        "recommended_creators": cleared_creators[:3],
        "conditional_creators": conflicting_picks,
        "agent_results": {
            "trend_scout": trend_result,
            "influencer_intel": intel_result,
            "campaign_auditor": auditor_result,
        },
        "campaign_id": campaign.id if campaign else None,
        "campaign_name": campaign.name if campaign else None,
        "data_source": DATA_SOURCE,
        "is_synthetic": True,
        "disclaimer": DATA_DISCLAIMER,
        "decided_at": decided_at,
    }


def run_all_agents(db: Session, campaign_id: int | None = None) -> dict[str, Any]:
    """Execute all three independent agents and synthesize their results."""
    campaign = None
    if campaign_id is not None:
        campaign = db.query(Campaign).filter(Campaign.id == campaign_id).first()

    trend_result = run_trend_scout(db, campaign_id=campaign_id)
    intel_result = run_influencer_intel(db, campaign_id=campaign_id)
    auditor_result = run_campaign_auditor(db, campaign_id=campaign_id)
    return combine_agent_results(trend_result, intel_result, auditor_result, campaign=campaign)
