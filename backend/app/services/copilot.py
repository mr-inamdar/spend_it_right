"""Interactive AI Campaign Co-Pilot backend service.

Combines intent detection, live SQLite campaign/creator context, Phase 4 ML predictions,
Phase 5 independent AI agents, Phase 6 SciPy budget optimization, optional backend LLM
narration (Gemini or OpenAI via env vars), and a deterministic anti-hallucination fallback.
"""

from __future__ import annotations

import json
import os
import re
from datetime import datetime, timezone
from typing import Any

import httpx
from sqlalchemy.orm import Session

from app.agents.campaign_auditor import run_campaign_auditor
from app.agents.influencer_intel import run_influencer_intel
from app.agents.trend_scout import run_trend_scout
from app.models.domain import Campaign, Influencer
from app.services.optimizer import run_budget_optimization

DATA_DISCLAIMER = (
    "All creator metrics, costs, trend signals, and ML forecasts come from your SQLite "
    "workspace (demo/synthetic data). No live social media APIs are connected."
)

SUGGESTED_QUESTIONS = [
    "Why did you select Devon Brooks instead of Sora Takahashi?",
    "Which creator has the best predicted cost efficiency?",
    "What are the biggest risks in this campaign?",
    "What happens if I reduce the budget to ₹6 lakh?",
    "Which trends are suitable for this campaign?",
    "Show me a lower-risk budget allocation.",
]


def get_llm_status() -> dict[str, Any]:
    """Report backend LLM configuration status without ever exposing secrets."""
    gemini_key = bool(os.getenv("GEMINI_API_KEY", "").strip())
    openai_key = bool(os.getenv("OPENAI_API_KEY", "").strip())
    if gemini_key:
        return {
            "llm_configured": True,
            "provider": "gemini",
            "model": os.getenv("GEMINI_MODEL", "gemini-2.0-flash"),
            "mode": "llm_gemini",
        }
    if openai_key:
        return {
            "llm_configured": True,
            "provider": "openai",
            "model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
            "mode": "llm_openai",
        }
    return {
        "llm_configured": False,
        "provider": None,
        "model": None,
        "mode": "deterministic_fallback",
    }


def _parse_budget_inr(text: str) -> float | None:
    """Parse INR budget phrases like '₹6 lakh', '6.5L', '1.5 crore', '50k', '₹1,50,000'."""
    lowered = text.lower()
    patterns = [
        (r"₹?\s*(\d+(?:\.\d+)?)\s*(?:crore|crores|cr)\b", 10_000_000.0),
        (r"₹?\s*(\d+(?:\.\d+)?)\s*(?:lakh|lakhs|lac|lacs|l)\b", 100_000.0),
        (r"₹?\s*(\d+(?:\.\d+)?)\s*(?:k|thousand)\b", 1_000.0),
        (r"₹\s*([\d,]+(?:\.\d+)?)", 1.0),
        (r"\b(\d{1,3}(?:,\d{2,3})+(?:\.\d+)?)\b", 1.0),
        (r"\b(\d{4,}(?:\.\d+)?)\b", 1.0),
    ]
    for pattern, mult in patterns:
        match = re.search(pattern, lowered)
        if match:
            raw = match.group(1).replace(",", "")
            try:
                value = float(raw) * mult
                if value >= 0:
                    return round(value, 2)
            except ValueError:
                continue
    return None


def _match_creators(text: str, influencers: list[Influencer]) -> list[Influencer]:
    """Find mentioned creators by full name, handle, or unique first/last token."""
    lowered = text.lower()
    matched: list[Influencer] = []
    seen_ids: set[int] = set()

    for inf in influencers:
        tokens = [
            inf.name.lower(),
            inf.handle.lower(),
            inf.handle.lower().lstrip("@"),
            inf.name.lower().split()[0],
            inf.name.lower().split()[-1],
        ]
        for tok in tokens:
            if len(tok) >= 3 and re.search(rf"\b{re.escape(tok)}\b", lowered):
                if inf.id not in seen_ids:
                    matched.append(inf)
                    seen_ids.add(inf.id)
                break

    # Preserve mention order in text
    def mention_pos(inf: Influencer) -> int:
        for tok in (inf.name.lower(), inf.name.lower().split()[0], inf.handle.lower().lstrip("@")):
            idx = lowered.find(tok)
            if idx >= 0:
                return idx
        return 9999

    matched.sort(key=mention_pos)
    return matched


def _detect_intent(text: str, mentioned: list[Influencer], parsed_budget: float | None) -> str:
    q = text.lower()

    if any(p in q for p in ("exclude ", "remove ", "drop ", "cut out ", "don't use ", "do not use ")) and mentioned:
        return "exclude_creator"
    if any(p in q for p in ("increase allocation", "more budget to", "allocate more", "boost ", "give more to", "shift more to")) and mentioned:
        return "increase_creator"
    if any(p in q for p in ("lower-risk", "lower risk", "low-risk", "low risk", "safer allocation", "prioritize low", "conservative", "minimize risk")):
        return "prioritize_low_risk"
    if any(p in q for p in ("prioritize reach", "prioritize campaign reach", "maximize reach", "maximize campaign reach", "more reach", "highest reach", "focus on reach", "focus on campaign reach")) or ("prioritize" in q and "reach" in q):
        return "prioritize_reach"
    if any(p in q for p in ("reduce", "lower", "cut", "increase", "change", "set", "what happens if")) and "budget" in q and parsed_budget is not None:
        return "budget_scenario"
    if any(p in q for p in ("why did you select", "instead of", "compare ", " vs ", "versus")) and len(mentioned) >= 1:
        return "compare_creators"
    if any(p in q for p in ("cost efficiency", "cheapest", "lowest cpm", "best cpm", "best efficiency", "most efficient")):
        return "best_efficiency"
    if any(p in q for p in ("risk", "audit", "flag", "suspicious", "warning", "problem", "manual review")):
        return "campaign_risks"
    if any(p in q for p in ("trend", "momentum", "growing", "declining", "category", "platform")):
        return "trends_for_campaign"
    if any(p in q for p in ("budget", "allocat", "split", "spend", "optimiz")):
        return "general_allocation"
    return "general_summary"


def _fmt_inr(val: float) -> str:
    return f"₹{val:,.0f}"


def _build_default_state(campaign: Campaign | None, influencers: list[Influencer], incoming: dict[str, Any] | None) -> dict[str, Any]:
    base = incoming or {}
    return {
        "total_budget": float(
            base.get("total_budget")
            if base.get("total_budget") is not None
            else (campaign.budget if campaign else 100000.0)
        ),
        "excluded_creator_ids": list(base.get("excluded_creator_ids") or []),
        "objective": base.get("objective") or (campaign.objective if campaign else "Brand Awareness"),
        "risk_tolerance": base.get("risk_tolerance") or "balanced",
        "reserve_pct": float(base.get("reserve_pct") if base.get("reserve_pct") is not None else 10.0),
        "min_allocation_pct": float(
            base.get("min_allocation_pct") if base.get("min_allocation_pct") is not None else 5.0
        ),
        "max_allocation_pct": float(
            base.get("max_allocation_pct") if base.get("max_allocation_pct") is not None else 40.0
        ),
        "max_acceptable_risk": float(
            base.get("max_acceptable_risk") if base.get("max_acceptable_risk") is not None else 38.0
        ),
        "boosted_creator_id": base.get("boosted_creator_id"),
        "all_creator_ids": [i.id for i in influencers],
    }


def _active_creator_ids(state: dict[str, Any]) -> list[int]:
    excluded = set(state.get("excluded_creator_ids") or [])
    return [cid for cid in state["all_creator_ids"] if cid not in excluded]


def _run_opt_from_state(db: Session, campaign_id: int | None, state: dict[str, Any]) -> dict[str, Any]:
    result = run_budget_optimization(
        db=db,
        total_budget=state["total_budget"],
        campaign_id=campaign_id,
        creator_ids=_active_creator_ids(state),
        objective=state["objective"],
        reserve_pct=state["reserve_pct"],
        min_allocation_pct=state["min_allocation_pct"],
        max_allocation_pct=state["max_allocation_pct"],
        max_acceptable_risk=state["max_acceptable_risk"],
        risk_tolerance=state["risk_tolerance"],
    )

    # Apply explicit manager boost if requested (preserving total_budget cap strictly)
    boost_id = state.get("boosted_creator_id")
    if boost_id is not None and result.get("status") == "optimal":
        allocs = result.get("allocations") or []
        target = next((a for a in allocs if a["influencer_id"] == boost_id), None)
        if target is not None and len(allocs) > 1:
            deployable = float(result["deployable_budget"])
            max_cap = deployable * min(0.55, max(state["max_allocation_pct"] / 100.0 + 0.15, 0.35))
            old_amt = float(target["recommended_investment"])
            desired = min(max_cap, round(old_amt * 1.35, 2))
            extra = round(max(0.0, desired - old_amt), 2)
            others = [a for a in allocs if a["influencer_id"] != boost_id]
            others_total = sum(a["recommended_investment"] for a in others)

            if extra > 0 and others_total > extra:
                target["recommended_investment"] = round(old_amt + extra, 2)
                for o in others:
                    ratio = o["recommended_investment"] / others_total
                    o["recommended_investment"] = round(max(0.0, o["recommended_investment"] - extra * ratio), 2)

                # Reconcile exact rounding so sum never exceeds deployable_budget
                alloc_sum = round(sum(a["recommended_investment"] for a in allocs), 2)
                if alloc_sum > deployable:
                    diff = round(alloc_sum - deployable, 2)
                    others[-1]["recommended_investment"] = round(
                        max(0.0, others[-1]["recommended_investment"] - diff), 2
                    )

                total_views = 0
                total_risk_w = 0.0
                alloc_total = 0.0
                for a in allocs:
                    amt = a["recommended_investment"]
                    alloc_total = round(alloc_total + amt, 2)
                    v = int(round(amt * (a["expected_cost_efficiency"] / 1000.0)))
                    a["predicted_views"] = v
                    a["pct_of_total_budget"] = round((amt / max(result["total_budget"], 1.0)) * 100.0, 2)
                    a["pct_of_deployable_budget"] = round((amt / max(deployable, 1.0)) * 100.0, 2)
                    total_views += v
                    total_risk_w += a["risk_score"] * amt
                target["reason"] += f" Boosted by manager feedback (+{_fmt_inr(extra)})."

                result["allocated_total"] = alloc_total
                result["unallocated_budget"] = round(
                    max(0.0, result["total_budget"] - result["reserve_budget"] - alloc_total), 2
                )
                result["total_accounted_for"] = round(
                    alloc_total + result["reserve_budget"] + result["unallocated_budget"], 2
                )
                result["predicted_total_views"] = total_views
                result["predicted_campaign_reach"] = int(round(total_views * 1.45))
                result["portfolio_risk_score"] = round(total_risk_w / max(alloc_total, 1.0), 1)
                result["expected_cost_efficiency"] = round((total_views / max(alloc_total, 1.0)) * 1000.0, 1)
                allocs.sort(key=lambda x: x["recommended_investment"], reverse=True)

    return result


def _compact_allocation(opt: dict[str, Any]) -> dict[str, Any]:
    return {
        "status": opt.get("status"),
        "total_budget": opt.get("total_budget", 0.0),
        "allocated_total": opt.get("allocated_total", 0.0),
        "reserve_budget": opt.get("reserve_budget", 0.0),
        "unallocated_budget": opt.get("unallocated_budget", 0.0),
        "predicted_total_views": opt.get("predicted_total_views", 0),
        "predicted_campaign_reach": opt.get("predicted_campaign_reach", 0),
        "expected_cost_efficiency": opt.get("expected_cost_efficiency", 0.0),
        "portfolio_risk_score": opt.get("portfolio_risk_score", 0.0),
        "excluded_creators": opt.get("excluded_creators", []),
        "allocations": [
            {
                "influencer_id": a["influencer_id"],
                "name": a["name"],
                "platform": a["platform"],
                "recommended_investment": a["recommended_investment"],
                "pct_of_total_budget": a["pct_of_total_budget"],
                "predicted_views": a["predicted_views"],
                "risk_level": a["risk_level"],
                "risk_score": a["risk_score"],
            }
            for a in (opt.get("allocations") or [])
        ],
    }


def _call_optional_llm(
    user_message: str,
    intent: str,
    grounded_facts: dict[str, Any],
    fallback_answer: str,
    history: list[dict[str, str]] | None = None,
) -> tuple[str, str, str | None]:
    """Optionally polish/generate answer via Gemini or OpenAI using strictly grounded JSON."""
    status = get_llm_status()
    if not status["llm_configured"]:
        return fallback_answer, "deterministic_fallback", None

    system_prompt = (
        "You are the Spend It Right AI Campaign Co-Pilot. Answer the marketing manager concisely "
        "using ONLY the verified JSON facts supplied below. NEVER invent or alter numbers, views, "
        "prices, creator metrics, risk scores, or agent results. If a detail is missing from the JSON, "
        "explicitly say it is unavailable. Note briefly when data is synthetic/demo."
    )
    user_prompt = (
        f"Detected intent: {intent}\n"
        f"Manager message: {user_message}\n"
        f"Verified backend data (JSON):\n{json.dumps(grounded_facts, default=str)[:9000]}\n\n"
        f"Draft grounded summary:\n{fallback_answer}\n\n"
        "Respond clearly in 2-5 sentences (or crisp bullets) keeping every number exact."
    )

    try:
        if status["provider"] == "gemini":
            api_key = os.getenv("GEMINI_API_KEY", "").strip()
            model = status["model"]
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
            body = {
                "system_instruction": {"parts": [{"text": system_prompt}]},
                "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
                "generationConfig": {"temperature": 0.2, "maxOutputTokens": 450},
            }
            resp = httpx.post(url, json=body, timeout=15.0)
            resp.raise_for_status()
            data = resp.json()
            text = data["candidates"][0]["content"]["parts"][0]["text"].strip()
            if text:
                return text, "llm_gemini", None

        if status["provider"] == "openai":
            api_key = os.getenv("OPENAI_API_KEY", "").strip()
            model = status["model"]
            messages = [{"role": "system", "content": system_prompt}]
            if history:
                for h in history[-4:]:
                    if h.get("role") in ("user", "assistant") and h.get("content"):
                        messages.append({"role": h["role"], "content": str(h["content"])[:500]})
            messages.append({"role": "user", "content": user_prompt})
            resp = httpx.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {api_key}"},
                json={"model": model, "messages": messages, "temperature": 0.2, "max_tokens": 450},
                timeout=15.0,
            )
            resp.raise_for_status()
            text = resp.json()["choices"][0]["message"]["content"].strip()
            if text:
                return text, "llm_openai", None
    except Exception as exc:
        return fallback_answer, "deterministic_fallback", f"LLM unavailable ({type(exc).__name__}); used grounded fallback."

    return fallback_answer, "deterministic_fallback", None


def chat_with_copilot(
    db: Session,
    *,
    message: str,
    campaign_id: int | None = None,
    session_state: dict[str, Any] | None = None,
    conversation_history: list[dict[str, str]] | None = None,
) -> dict[str, Any]:
    """Process a natural-language question or manager feedback command."""
    now = datetime.now(timezone.utc).isoformat()
    cleaned = message.strip()

    campaign = None
    if campaign_id is not None:
        campaign = db.query(Campaign).filter(Campaign.id == campaign_id).first()

    influencers = db.query(Influencer).order_by(Influencer.id.asc()).all()
    if not influencers:
        return {
            "answer": "No creator data is currently available in the database, so I cannot generate recommendations or allocations yet.",
            "intent": "unavailable_data",
            "engine": "deterministic_fallback",
            "evidence": [],
            "warnings": ["No influencer records found in SQLite."],
            "metrics": [],
            "requires_approval": False,
            "previous_allocation": None,
            "revised_allocation": None,
            "proposed_state": None,
            "session_state": session_state or {},
            "campaign_id": campaign.id if campaign else None,
            "campaign_name": campaign.name if campaign else None,
            "suggested_questions": SUGGESTED_QUESTIONS,
            "data_source": "synthetic_demo",
            "disclaimer": DATA_DISCLAIMER,
            "timestamp": now,
        }

    state = _build_default_state(campaign, influencers, session_state)
    mentioned = _match_creators(cleaned, influencers)
    parsed_budget = _parse_budget_inr(cleaned)
    intent = _detect_intent(cleaned, mentioned, parsed_budget)

    # Pull live backend intelligence
    trend_res = run_trend_scout(db, campaign_id=campaign_id)
    intel_res = run_influencer_intel(db, campaign_id=campaign_id)
    auditor_res = run_campaign_auditor(db, campaign_id=campaign_id)
    current_opt = _run_opt_from_state(db, campaign_id, state)

    ranked_map = {
        r["id"]: r for r in (intel_res.get("details", {}).get("ranked_creators") or [])
    }
    audit_map = {
        a["id"]: a for a in (auditor_res.get("details", {}).get("creator_audits") or [])
    }

    evidence: list[str] = []
    warnings: list[str] = [DATA_DISCLAIMER]
    metrics: list[dict[str, str]] = []
    requires_approval = False
    previous_alloc: dict[str, Any] | None = None
    revised_alloc: dict[str, Any] | None = None
    proposed_state: dict[str, Any] | None = None

    # ── Intents ─────────────────────────────────────────────────────────────
    if intent == "compare_creators":
        if len(mentioned) >= 2:
            a, b = mentioned[0], mentioned[1]
            ra, rb = ranked_map.get(a.id, {}), ranked_map.get(b.id, {})
            aa, ab = audit_map.get(a.id, {}), audit_map.get(b.id, {})
            winner = a if ra.get("composite_rank_score", 0) >= rb.get("composite_rank_score", 0) else b
            fallback = (
                f"{winner.name} ranks higher based on combined ML performance and risk-adjusted efficiency. "
                f"{a.name} ({a.platform}): {ra.get('expected_campaign_views', 0):,} ML-predicted views, "
                f"CPM {ra.get('predicted_cpm', 0):.2f}, ML score {ra.get('ml_performance_score', 0)}/100, "
                f"audit risk {aa.get('audit_risk_score', 0)}/100 ({aa.get('risk_tier', 'N/A')}). "
                f"{b.name} ({b.platform}): {rb.get('expected_campaign_views', 0):,} views, "
                f"CPM {rb.get('predicted_cpm', 0):.2f}, ML score {rb.get('ml_performance_score', 0)}/100, "
                f"audit risk {ab.get('audit_risk_score', 0)}/100 ({ab.get('risk_tier', 'N/A')})."
            )
            evidence = [
                f"{a.name}: composite rank {ra.get('composite_rank_score', 0)}, cost {a.estimated_cost:,.0f}, fit {a.audience_fit_score}/100.",
                f"{b.name}: composite rank {rb.get('composite_rank_score', 0)}, cost {b.estimated_cost:,.0f}, fit {b.audience_fit_score}/100.",
            ]
            metrics = [
                {"label": f"{a.name} Views", "value": f"{ra.get('expected_campaign_views', 0):,}"},
                {"label": f"{b.name} Views", "value": f"{rb.get('expected_campaign_views', 0):,}"},
                {"label": f"{a.name} Risk", "value": f"{aa.get('audit_risk_score', 0)}/100"},
                {"label": f"{b.name} Risk", "value": f"{ab.get('audit_risk_score', 0)}/100"},
            ]
        elif len(mentioned) == 1:
            a = mentioned[0]
            ra = ranked_map.get(a.id, {})
            aa = audit_map.get(a.id, {})
            fallback = (
                f"I found {a.name} ({a.platform}, {a.category}): {ra.get('expected_campaign_views', 0):,} ML-predicted views, "
                f"CPM {ra.get('predicted_cpm', 0):.2f}, ML score {ra.get('ml_performance_score', 0)}/100, "
                f"and audit risk {aa.get('audit_risk_score', 0)}/100. Mention a second creator from your roster for a side-by-side comparison."
            )
            evidence = [f"{a.name} handle {a.handle}, cost {a.estimated_cost:,.0f}."]
        else:
            fallback = "I could not find the requested creator name(s) in your database. Available creators include: " + ", ".join(i.name for i in influencers[:5]) + "."

    elif intent == "best_efficiency":
        ranked = intel_res.get("details", {}).get("ranked_creators") or []
        best_eff = min(ranked, key=lambda r: r.get("predicted_cpm", 9e9))
        runner_up = sorted(ranked, key=lambda r: r.get("predicted_cpm", 9e9))[1] if len(ranked) > 1 else None
        fallback = (
            f"{best_eff['name']} ({best_eff['platform']}, {best_eff['category']}) delivers the best predicted cost efficiency "
            f"with a CPM of {best_eff['predicted_cpm']:.2f} ({best_eff['expected_campaign_views']:,} expected views for "
            f"{_fmt_inr(best_eff['estimated_cost'])} illustrative fee, {best_eff['views_per_cost_unit']:.1f} views per ₹1)."
            + (
                f" Next best is {runner_up['name']} at CPM {runner_up['predicted_cpm']:.2f}."
                if runner_up
                else ""
            )
        )
        evidence = intel_res["evidence"][:3]
        metrics = [
            {"label": "Best CPM Creator", "value": best_eff["name"]},
            {"label": "Predicted CPM", "value": f"{best_eff['predicted_cpm']:.2f}"},
            {"label": "Expected Views", "value": f"{best_eff['expected_campaign_views']:,}"},
            {"label": "Sample Cost", "value": _fmt_inr(best_eff["estimated_cost"])},
        ]

    elif intent == "campaign_risks":
        flagged = auditor_res.get("details", {}).get("flagged_creators") or []
        camp_audit = auditor_res.get("details", {}).get("campaign_audit")
        fallback = auditor_res["recommendation"]
        if camp_audit and not camp_audit.get("is_brief_complete"):
            fallback += f" Campaign brief is also missing: {', '.join(camp_audit['missing_brief_fields'])}."
        evidence = auditor_res["evidence"][:4]
        warnings = auditor_res["warnings"][:4]
        metrics = [
            {"label": "Avg Audit Risk", "value": f"{auditor_res['details']['portfolio_risk_score']}/100"},
            {"label": "Flagged Creators", "value": str(len(flagged))},
            {"label": "Highest Risk", "value": flagged[0]["name"] if flagged else "None"},
            {"label": "Follower-ER Corr", "value": f"{auditor_res['details']['follower_engagement_correlation']:+.2f}"},
        ]

    elif intent == "trends_for_campaign":
        fallback = trend_res["recommendation"]
        evidence = trend_res["evidence"][:4]
        warnings = trend_res["warnings"][:3]
        det = trend_res["details"]
        metrics = [
            {"label": "Momentum", "value": str(det.get("momentum_label", "N/A"))},
            {"label": "View CMGR", "value": f"{det.get('cmgr_pct', 0):+.1f}%/mo"},
            {"label": "Top Category", "value": str(det.get("top_category") or "N/A")},
            {"label": "Top Platform", "value": str(det.get("top_platform") or "N/A")},
        ]

    elif intent in (
        "budget_scenario",
        "exclude_creator",
        "increase_creator",
        "prioritize_low_risk",
        "prioritize_reach",
    ):
        proposed_state = dict(state)
        change_summary = ""

        if intent == "budget_scenario" and parsed_budget is not None:
            old_b = state["total_budget"]
            proposed_state["total_budget"] = parsed_budget
            direction = "reducing" if parsed_budget < old_b else "updating"
            change_summary = f"{direction} total budget from {_fmt_inr(old_b)} to {_fmt_inr(parsed_budget)}"

        elif intent == "exclude_creator":
            target = mentioned[0]
            if target.id in proposed_state["excluded_creator_ids"]:
                fallback = f"{target.name} is already excluded from the current allocation."
                proposed_state = None
            else:
                proposed_state["excluded_creator_ids"] = list(
                    set(proposed_state["excluded_creator_ids"] + [target.id])
                )
                change_summary = f"excluding {target.name} from the creator pool"

        elif intent == "increase_creator":
            target = mentioned[0]
            t_audit = audit_map.get(target.id, {})
            t_risk = float(t_audit.get("audit_risk_score", 0))
            if t_risk > state["max_acceptable_risk"]:
                fallback = (
                    f"{target.name} is currently excluded because their audit risk score ({t_risk:.1f}/100) "
                    f"exceeds the maximum acceptable risk threshold ({state['max_acceptable_risk']:.0f}/100). "
                    "I kept the allocation unchanged for safety. Ask to raise the risk threshold if you explicitly want to include them."
                )
                warnings.append(f"Blocked automatic boost for high-risk creator {target.name}.")
                proposed_state = None
            else:
                proposed_state["boosted_creator_id"] = target.id
                proposed_state["excluded_creator_ids"] = [
                    cid for cid in proposed_state["excluded_creator_ids"] if cid != target.id
                ]
                change_summary = f"increasing allocation share for {target.name}"

        elif intent == "prioritize_low_risk":
            proposed_state["risk_tolerance"] = "conservative"
            proposed_state["max_acceptable_risk"] = 28.0
            proposed_state["reserve_pct"] = max(state["reserve_pct"], 15.0)
            change_summary = "prioritizing low-risk creators (conservative profile, max risk 28/100, reserve 15%)"

        elif intent == "prioritize_reach":
            proposed_state["objective"] = "Brand Awareness"
            proposed_state["risk_tolerance"] = "aggressive"
            change_summary = "prioritizing maximum campaign reach (Brand Awareness weights, aggressive profile)"

        if proposed_state is not None:
            new_opt = _run_opt_from_state(db, campaign_id, proposed_state)
            previous_alloc = _compact_allocation(current_opt)
            revised_alloc = _compact_allocation(new_opt)
            requires_approval = True

            views_diff = revised_alloc["predicted_total_views"] - previous_alloc["predicted_total_views"]
            risk_diff = round(
                revised_alloc["portfolio_risk_score"] - previous_alloc["portfolio_risk_score"], 1
            )
            fallback = (
                f"I simulated {change_summary}. "
                f"Allocated budget shifts from {_fmt_inr(previous_alloc['allocated_total'])} to {_fmt_inr(revised_alloc['allocated_total'])} "
                f"(reserve {_fmt_inr(revised_alloc['reserve_budget'])}). "
                f"Predicted views change from {previous_alloc['predicted_total_views']:,} to {revised_alloc['predicted_total_views']:,} "
                f"({views_diff:+,}), and portfolio risk moves from {previous_alloc['portfolio_risk_score']} to "
                f"{revised_alloc['portfolio_risk_score']} ({risk_diff:+.1f} pts). "
                "Please review the comparison chart below and approve before I finalize this change."
            )
            evidence = [
                f"Solver status: {new_opt['status']} ({new_opt['solver']}).",
                f"Budget accounted: {_fmt_inr(new_opt['total_accounted_for'])} / {_fmt_inr(new_opt['total_budget'])}.",
                f"Excluded creators in revised plan: {len(new_opt.get('excluded_creators') or [])}.",
            ]
            metrics = [
                {"label": "Revised Budget", "value": _fmt_inr(revised_alloc["total_budget"])},
                {"label": "Allocated", "value": _fmt_inr(revised_alloc["allocated_total"])},
                {"label": "Predicted Views", "value": f"{revised_alloc['predicted_total_views']:,}"},
                {"label": "Risk Score", "value": f"{revised_alloc['portfolio_risk_score']}/100"},
            ]

    else:
        # general_allocation or general_summary
        allocs = current_opt.get("allocations") or []
        top_names = ", ".join(
            f"{a['name']} ({a['pct_of_total_budget']:.1f}%)" for a in allocs[:3]
        )
        scope = f"'{campaign.name}' ({campaign.objective})" if campaign else "your workspace"
        fallback = (
            f"For {scope} with a {_fmt_inr(current_opt['total_budget'])} budget, the optimizer allocates "
            f"{_fmt_inr(current_opt['allocated_total'])} (holding {_fmt_inr(current_opt['reserve_budget'])} reserve) "
            f"targeting {current_opt['predicted_total_views']:,} predicted views at risk {current_opt['portfolio_risk_score']}/100. "
            f"Top allocations: {top_names or 'none'}. "
            "You can ask to compare creators, inspect risks, check trends, reduce budget (e.g., ₹6 lakh), or exclude a creator."
        )
        evidence = [
            f"Trend Scout: {trend_res['details'].get('momentum_label', 'N/A')} ({trend_res['details'].get('cmgr_pct', 0):+.1f}% CMGR).",
            f"Influencer Intel #1: {intel_res['details']['top_recommendations'][0]['name']}." if intel_res.get("details", {}).get("top_recommendations") else "No top creator available.",
            f"Campaign Auditor: {auditor_res['details']['flagged_count']} creator(s) flagged for review.",
        ]
        metrics = [
            {"label": "Current Budget", "value": _fmt_inr(current_opt["total_budget"])},
            {"label": "Predicted Views", "value": f"{current_opt['predicted_total_views']:,}"},
            {"label": "Portfolio Risk", "value": f"{current_opt['portfolio_risk_score']}/100"},
            {"label": "Excluded", "value": str(len(current_opt.get("excluded_creators") or []))},
        ]

    # Optional LLM narration (strictly grounded, falls back cleanly)
    grounded_facts = {
        "campaign": (
            {"id": campaign.id, "name": campaign.name, "objective": campaign.objective, "budget": campaign.budget}
            if campaign
            else None
        ),
        "metrics": metrics,
        "evidence": evidence,
        "requires_approval": requires_approval,
        "previous_allocation": previous_alloc,
        "revised_allocation": revised_alloc,
    }
    answer, engine, llm_note = _call_optional_llm(
        user_message=cleaned,
        intent=intent,
        grounded_facts=grounded_facts,
        fallback_answer=fallback,
        history=conversation_history,
    )
    if llm_note:
        warnings.append(llm_note)

    # Return unchanged session_state until manager approves proposed_state
    return {
        "answer": answer,
        "intent": intent,
        "engine": engine,
        "evidence": evidence,
        "warnings": warnings,
        "metrics": metrics,
        "requires_approval": requires_approval,
        "previous_allocation": previous_alloc,
        "revised_allocation": revised_alloc,
        "proposed_state": proposed_state if requires_approval else None,
        "session_state": state,
        "campaign_id": campaign.id if campaign else None,
        "campaign_name": campaign.name if campaign else None,
        "suggested_questions": SUGGESTED_QUESTIONS,
        "data_source": "synthetic_demo",
        "disclaimer": DATA_DISCLAIMER,
        "timestamp": now,
    }


def approve_copilot_strategy(
    db: Session,
    *,
    proposed_state: dict[str, Any],
    campaign_id: int | None = None,
    persist_budget_to_campaign: bool = False,
) -> dict[str, Any]:
    """Finalize manager-approved strategy and optionally update campaign budget in SQLite."""
    updated_campaign = None
    if persist_budget_to_campaign and campaign_id is not None:
        campaign = db.query(Campaign).filter(Campaign.id == campaign_id).first()
        if campaign is not None and proposed_state.get("total_budget") is not None:
            new_budget = float(proposed_state["total_budget"])
            if new_budget > 0:
                campaign.budget = new_budget
                campaign.updated_at = datetime.now(timezone.utc)
                db.commit()
                db.refresh(campaign)
                updated_campaign = {"id": campaign.id, "name": campaign.name, "budget": campaign.budget}

    influencers = db.query(Influencer).order_by(Influencer.id.asc()).all()
    campaign_obj = db.query(Campaign).filter(Campaign.id == campaign_id).first() if campaign_id else None
    final_state = _build_default_state(campaign_obj, influencers, proposed_state)
    final_opt = _run_opt_from_state(db, campaign_id, final_state)

    return {
        "approved": True,
        "message": (
            f"Strategy approved and campaign budget updated to {_fmt_inr(updated_campaign['budget'])} in SQLite."
            if updated_campaign
            else "Strategy approved for your current Co-Pilot session."
        ),
        "updated_campaign": updated_campaign,
        "session_state": final_state,
        "allocation": _compact_allocation(final_opt),
    }
