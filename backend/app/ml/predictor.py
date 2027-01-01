"""Prediction service loading trained scikit-learn artifacts for inference & explanations."""

from __future__ import annotations

import json
import logging
import threading
from typing import Any

import joblib
import numpy as np
import pandas as pd

from app.ml.dataset import (
    DATA_DISCLAIMER,
    DATA_SOURCE,
    FEATURE_COLUMNS,
    NUMERIC_FEATURES,
    TARGET_ENGAGEMENT,
    TARGET_VIEWS,
)
from app.ml.train import (
    METRICS_ARTIFACT_PATH,
    MODEL_ARTIFACT_PATH,
    Z_90,
    train_and_save,
)

logger = logging.getLogger(__name__)
_LOCK = threading.Lock()
_BUNDLE_CACHE: dict[str, Any] | None = None


def _load_bundle() -> dict[str, Any]:
    global _BUNDLE_CACHE
    with _LOCK:
        if _BUNDLE_CACHE is not None:
            return _BUNDLE_CACHE
        if not MODEL_ARTIFACT_PATH.exists() or not METRICS_ARTIFACT_PATH.exists():
            train_and_save(regenerate_data=False)
        try:
            _BUNDLE_CACHE = joblib.load(MODEL_ARTIFACT_PATH)
        except Exception as exc:
            logger.warning(
                "Failed to load saved ML artifact (%s); retraining for current runtime.",
                exc,
            )
            train_and_save(regenerate_data=False)
            _BUNDLE_CACHE = joblib.load(MODEL_ARTIFACT_PATH)
        return _BUNDLE_CACHE


def reset_model_cache() -> None:
    """Clear in-memory bundle cache (useful after retraining)."""
    global _BUNDLE_CACHE
    with _LOCK:
        _BUNDLE_CACHE = None


def get_model_metrics() -> dict[str, Any]:
    """Return measured held-out evaluation metrics and dataset provenance."""
    if not METRICS_ARTIFACT_PATH.exists():
        return train_and_save(regenerate_data=False)
    return json.loads(METRICS_ARTIFACT_PATH.read_text(encoding="utf-8"))


def _interval(pred: float, sigma_log: float) -> dict[str, Any]:
    log_pred = np.log1p(max(0.0, pred))
    low = float(np.expm1(max(0.0, log_pred - Z_90 * sigma_log)))
    high = float(np.expm1(log_pred + Z_90 * sigma_log))
    return {
        "low": int(round(low)),
        "high": int(round(high)),
        "confidence_level": 0.90,
        "sigma_log": round(float(sigma_log), 4),
    }


def _compute_performance_score(
    expected_views: float,
    estimated_engagement: float,
    followers: float,
    audience_relevance: float,
    reference_stats: dict[str, Any],
) -> tuple[float, dict[str, float]]:
    """Compute transparent 0-100 composite performance score from predicted outcomes."""
    p90_ratio = max(reference_stats.get("views_to_follower_p90", 0.35), 0.05)
    views_ratio = expected_views / max(followers, 1.0)
    reach_efficiency = min(1.0, views_ratio / p90_ratio)

    predicted_er = (estimated_engagement / max(expected_views, 1.0)) * 100.0
    engagement_component = min(1.0, predicted_er / 8.0)

    relevance_component = min(1.0, max(0.0, audience_relevance / 100.0))

    scale_p90 = max(reference_stats.get("expected_views_p90", 250_000.0), 10_000.0)
    scale_component = min(1.0, np.log1p(expected_views) / np.log1p(scale_p90))

    score = (
        reach_efficiency * 30.0
        + engagement_component * 30.0
        + relevance_component * 25.0
        + scale_component * 15.0
    )
    score = round(float(np.clip(score, 0.0, 100.0)), 1)
    breakdown = {
        "reach_efficiency_pts": round(reach_efficiency * 30.0, 1),
        "engagement_quality_pts": round(engagement_component * 30.0, 1),
        "audience_relevance_pts": round(relevance_component * 25.0, 1),
        "view_scale_pts": round(scale_component * 15.0, 1),
    }
    return score, breakdown


def _build_explanations(
    raw_input: dict[str, Any],
    imputed_fields: list[str],
    expected_views: float,
    estimated_engagement: float,
    reference_stats: dict[str, Any],
    views_model_name: str,
) -> list[str]:
    medians = reference_stats.get("feature_medians", {})
    platform_mults = reference_stats.get("platform_avg_views_mult", {})
    explanations: list[str] = []

    avg_views = raw_input.get("avg_views")
    if avg_views and avg_views > 0:
        lift_pct = ((expected_views - avg_views) / avg_views) * 100.0
        direction = "above" if lift_pct >= 0 else "below"
        explanations.append(
            f"Expected campaign views ({int(round(expected_views)):,}) are "
            f"{abs(lift_pct):.1f}% {direction} historical avg views ({int(round(avg_views)):,})."
        )

    relevance = raw_input.get("audience_relevance")
    rel_median = medians.get("audience_relevance", 76.0)
    if relevance is not None:
        if relevance >= rel_median + 8:
            explanations.append(
                f"High audience relevance ({relevance:.0f}/100 vs. dataset median {rel_median:.0f}) "
                "lifts expected sponsored performance."
            )
        elif relevance <= rel_median - 10:
            explanations.append(
                f"Lower audience relevance ({relevance:.0f}/100 vs. dataset median {rel_median:.0f}) "
                "reduces expected campaign views and engagement."
            )
        else:
            explanations.append(
                f"Audience relevance ({relevance:.0f}/100) is close to the training median ({rel_median:.0f})."
            )

    er = raw_input.get("engagement_rate")
    er_median = medians.get("engagement_rate", 5.0)
    if er is not None:
        if er >= er_median * 1.15:
            explanations.append(
                f"Strong engagement rate ({er:.1f}% vs. median {er_median:.1f}%) drives higher predicted interactions."
            )
        elif er <= er_median * 0.8:
            explanations.append(
                f"Engagement rate ({er:.1f}%) trails the dataset median ({er_median:.1f}%), dampening interaction forecast."
            )

    platform = raw_input.get("platform")
    if platform in platform_mults:
        pm = platform_mults[platform]
        explanations.append(
            f"{platform} averaged {pm:.2f}x organic views across the synthetic training split."
        )

    predicted_er = (estimated_engagement / max(expected_views, 1.0)) * 100.0
    explanations.append(
        f"Predicted sponsored interaction rate is {predicted_er:.2f}% using {views_model_name} (log-target regression)."
    )

    if imputed_fields:
        explanations.append(
            f"Missing input(s) imputed with training medians: {', '.join(imputed_fields)}."
        )

    return explanations


def predict_campaign_performance(features: dict[str, Any]) -> dict[str, Any]:
    """Run full preprocessing + regression inference + uncertainty + explanations."""
    bundle = _load_bundle()
    models = bundle["models"]
    sigma_logs = bundle["sigma_log"]
    ref_stats = bundle["reference_stats"]
    metrics = bundle["metrics"]

    row: dict[str, Any] = {}
    imputed_fields: list[str] = []
    for col in FEATURE_COLUMNS:
        val = features.get(col)
        if val is None or (isinstance(val, str) and not val.strip()):
            row[col] = np.nan if col in NUMERIC_FEATURES else None
            imputed_fields.append(col)
        else:
            row[col] = float(val) if col in NUMERIC_FEATURES else str(val).strip()

    X_df = pd.DataFrame([row], columns=FEATURE_COLUMNS)

    views_pred = float(np.maximum(0.0, models[TARGET_VIEWS].predict(X_df)[0]))
    eng_pred = float(np.maximum(0.0, models[TARGET_ENGAGEMENT].predict(X_df)[0]))

    views_interval = _interval(views_pred, sigma_logs[TARGET_VIEWS])
    eng_interval = _interval(eng_pred, sigma_logs[TARGET_ENGAGEMENT])

    followers_eff = (
        row["followers"]
        if not pd.isna(row["followers"])
        else ref_stats["feature_medians"]["followers"]
    )
    relevance_eff = (
        row["audience_relevance"]
        if not pd.isna(row["audience_relevance"])
        else ref_stats["feature_medians"]["audience_relevance"]
    )

    perf_score, score_breakdown = _compute_performance_score(
        expected_views=views_pred,
        estimated_engagement=eng_pred,
        followers=followers_eff,
        audience_relevance=relevance_eff,
        reference_stats=ref_stats,
    )

    views_model_name = metrics["targets"][TARGET_VIEWS]["selected_model"]
    eng_model_name = metrics["targets"][TARGET_ENGAGEMENT]["selected_model"]

    effective_for_explain = {
        k: (None if (isinstance(v, float) and np.isnan(v)) else v)
        for k, v in row.items()
    }
    explanations = _build_explanations(
        raw_input=effective_for_explain,
        imputed_fields=imputed_fields,
        expected_views=views_pred,
        estimated_engagement=eng_pred,
        reference_stats=ref_stats,
        views_model_name=views_model_name,
    )

    return {
        "expected_campaign_views": int(round(views_pred)),
        "expected_views_interval": views_interval,
        "estimated_engagement": int(round(eng_pred)),
        "estimated_engagement_interval": eng_interval,
        "predicted_engagement_rate": round((eng_pred / max(views_pred, 1.0)) * 100.0, 2),
        "predicted_performance_score": perf_score,
        "score_breakdown": score_breakdown,
        "explanations": explanations,
        "imputed_fields": imputed_fields,
        "models_used": {
            "expected_campaign_views": views_model_name,
            "estimated_engagement": eng_model_name,
        },
        "data_source": DATA_SOURCE,
        "is_synthetic": True,
        "disclaimer": DATA_DISCLAIMER,
    }


def score_influencer_record(influencer: Any, audience_relevance: float | None = None) -> dict[str, Any]:
    """Generate ML prediction for an existing SQLAlchemy Influencer row."""
    avg_likes = getattr(influencer, "avg_likes", None)
    avg_comments = getattr(influencer, "avg_comments", None)
    relevance = (
        audience_relevance
        if audience_relevance is not None
        else getattr(influencer, "audience_fit_score", None)
    )
    payload = {
        "followers": influencer.followers,
        "avg_views": influencer.avg_views,
        "avg_likes": avg_likes,
        "avg_comments": avg_comments,
        "engagement_rate": influencer.engagement_rate,
        "platform": influencer.platform,
        "category": influencer.category,
        "audience_relevance": relevance,
    }
    return predict_campaign_performance(payload)
