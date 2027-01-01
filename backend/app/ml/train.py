"""Training, baseline comparison, evaluation, and artifact persistence for influencer ML."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import TransformedTargetRegressor
from sklearn.dummy import DummyRegressor
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline

from app.ml.dataset import (
    DATA_DISCLAIMER,
    DATA_SOURCE,
    FEATURE_COLUMNS,
    NUMERIC_FEATURES,
    TARGET_ENGAGEMENT,
    TARGET_VIEWS,
    get_dataset_summary,
    load_dataset,
)
from app.ml.features import build_preprocessor

ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"
MODEL_ARTIFACT_PATH = ARTIFACTS_DIR / "influencer_models.joblib"
METRICS_ARTIFACT_PATH = ARTIFACTS_DIR / "metrics.json"

Z_90 = 1.6448536269514722  # 90% central interval under normal log-residuals


def _evaluate_predictions(y_true: np.ndarray, y_pred: np.ndarray) -> dict:
    y_true_arr = np.asarray(y_true, dtype=float)
    y_pred_arr = np.asarray(y_pred, dtype=float)
    return {
        "mae": round(float(mean_absolute_error(y_true_arr, y_pred_arr)), 2),
        "rmse": round(float(root_mean_squared_error(y_true_arr, y_pred_arr)), 2),
        "r2": round(float(r2_score(y_true_arr, y_pred_arr)), 4),
    }


def _extract_feature_importances(fitted_ttr: TransformedTargetRegressor, top_n: int = 8) -> list[dict]:
    pipe = fitted_ttr.regressor_
    preprocessor = pipe.named_steps["preprocessor"]
    model = pipe.named_steps["model"]
    try:
        names = list(preprocessor.get_feature_names_out())
    except Exception:
        return []

    clean_names = [n.replace("num__", "").replace("cat__", "") for n in names]
    if hasattr(model, "feature_importances_"):
        weights = np.asarray(model.feature_importances_, dtype=float)
    elif hasattr(model, "coef_"):
        weights = np.abs(np.asarray(model.coef_, dtype=float))
    else:
        return []

    total = float(np.sum(weights)) or 1.0
    pairs = sorted(
        zip(clean_names, weights / total),
        key=lambda x: x[1],
        reverse=True,
    )[:top_n]
    return [
        {"feature": name, "importance": round(float(weight), 4)}
        for name, weight in pairs
    ]


def _make_candidates(random_state: int) -> dict[str, TransformedTargetRegressor]:
    return {
        "Ridge": TransformedTargetRegressor(
            regressor=Pipeline(
                steps=[
                    ("preprocessor", build_preprocessor()),
                    ("model", Ridge(alpha=1.0)),
                ]
            ),
            func=np.log1p,
            inverse_func=np.expm1,
        ),
        "RandomForestRegressor": TransformedTargetRegressor(
            regressor=Pipeline(
                steps=[
                    ("preprocessor", build_preprocessor()),
                    (
                        "model",
                        RandomForestRegressor(
                            n_estimators=220,
                            max_depth=14,
                            min_samples_leaf=3,
                            random_state=random_state,
                            n_jobs=-1,
                        ),
                    ),
                ]
            ),
            func=np.log1p,
            inverse_func=np.expm1,
        ),
        "GradientBoostingRegressor": TransformedTargetRegressor(
            regressor=Pipeline(
                steps=[
                    ("preprocessor", build_preprocessor()),
                    (
                        "model",
                        GradientBoostingRegressor(
                            n_estimators=180,
                            learning_rate=0.05,
                            max_depth=3,
                            subsample=0.85,
                            random_state=random_state,
                        ),
                    ),
                ]
            ),
            func=np.log1p,
            inverse_func=np.expm1,
        ),
    }


def _train_target(
    X_train: pd.DataFrame,
    X_test: pd.DataFrame,
    y_train: pd.Series,
    y_test: pd.Series,
    target_name: str,
    random_state: int,
    heuristic_test_pred: np.ndarray | None = None,
    heuristic_label: str | None = None,
) -> tuple[TransformedTargetRegressor, dict]:
    y_train_arr = y_train.to_numpy(dtype=float)
    y_test_arr = y_test.to_numpy(dtype=float)

    # Simple baseline: DummyRegressor(strategy="median")
    dummy = DummyRegressor(strategy="median")
    dummy.fit(X_train[NUMERIC_FEATURES], y_train_arr)
    dummy_pred = dummy.predict(X_test[NUMERIC_FEATURES])
    baselines = {
        "median_dummy": _evaluate_predictions(y_test_arr, dummy_pred),
    }
    if heuristic_test_pred is not None and heuristic_label:
        baselines[heuristic_label] = _evaluate_predictions(y_test_arr, heuristic_test_pred)

    candidate_results: dict[str, dict] = {}
    fitted_candidates: dict[str, TransformedTargetRegressor] = {}

    for name, estimator in _make_candidates(random_state).items():
        estimator.fit(X_train, y_train_arr)
        preds = np.maximum(0.0, estimator.predict(X_test))
        candidate_results[name] = _evaluate_predictions(y_test_arr, preds)
        fitted_candidates[name] = estimator

    # Select best model by lowest held-out RMSE
    best_name = min(candidate_results, key=lambda n: candidate_results[n]["rmse"])
    best_model = fitted_candidates[best_name]
    best_preds = np.maximum(0.0, best_model.predict(X_test))
    best_metrics = candidate_results[best_name]

    # Statistically grounded uncertainty interval from held-out log-space residuals
    log_residuals = np.log1p(y_test_arr) - np.log1p(best_preds)
    sigma_log = float(np.std(log_residuals, ddof=1))
    interval_low = np.expm1(np.maximum(0.0, np.log1p(best_preds) - Z_90 * sigma_log))
    interval_high = np.expm1(np.log1p(best_preds) + Z_90 * sigma_log)
    empirical_coverage_90 = float(
        np.mean((y_test_arr >= interval_low) & (y_test_arr <= interval_high))
    )

    dummy_rmse = baselines["median_dummy"]["rmse"]
    rmse_reduction_pct = (
        round(((dummy_rmse - best_metrics["rmse"]) / dummy_rmse) * 100.0, 2)
        if dummy_rmse > 0
        else 0.0
    )

    report = {
        "target": target_name,
        "selected_model": best_name,
        "metrics": best_metrics,
        "baselines": baselines,
        "candidates": candidate_results,
        "rmse_improvement_vs_median_baseline_pct": rmse_reduction_pct,
        "uncertainty": {
            "method": "log_space_residual_std",
            "confidence_level": 0.90,
            "sigma_log": round(sigma_log, 4),
            "empirical_test_coverage": round(empirical_coverage_90, 4),
        },
        "top_features": _extract_feature_importances(best_model, top_n=8),
    }

    if heuristic_test_pred is not None and heuristic_label:
        h_rmse = baselines[heuristic_label]["rmse"]
        report[f"rmse_improvement_vs_{heuristic_label}_pct"] = (
            round(((h_rmse - best_metrics["rmse"]) / h_rmse) * 100.0, 2)
            if h_rmse > 0
            else 0.0
        )

    return best_model, report


def train_and_save(regenerate_data: bool = False, random_state: int = 42) -> dict:
    """Train both target regressors, evaluate on a held-out split, and persist artifacts."""
    df = load_dataset(regenerate=regenerate_data)
    dataset_summary = get_dataset_summary(df)

    X = df[FEATURE_COLUMNS].copy()
    y_views = df[TARGET_VIEWS].copy()
    y_eng = df[TARGET_ENGAGEMENT].copy()

    X_train, X_test, yv_train, yv_test, ye_train, ye_test = train_test_split(
        X, y_views, y_eng, test_size=0.20, random_state=random_state
    )

    # Intuitive heuristic baseline for views: predict avg_views directly
    views_heuristic = X_test["avg_views"].to_numpy(dtype=float)

    # Intuitive heuristic baseline for engagement: avg_likes + avg_comments (median-imputed)
    likes_filled = X_test["avg_likes"].fillna(X_train["avg_likes"].median()).to_numpy(dtype=float)
    comments_filled = (
        X_test["avg_comments"].fillna(X_train["avg_comments"].median()).to_numpy(dtype=float)
    )
    eng_heuristic = likes_filled + comments_filled

    views_model, views_report = _train_target(
        X_train,
        X_test,
        yv_train,
        yv_test,
        target_name=TARGET_VIEWS,
        random_state=random_state,
        heuristic_test_pred=views_heuristic,
        heuristic_label="avg_views_heuristic",
    )
    eng_model, eng_report = _train_target(
        X_train,
        X_test,
        ye_train,
        ye_test,
        target_name=TARGET_ENGAGEMENT,
        random_state=random_state,
        heuristic_test_pred=eng_heuristic,
        heuristic_label="organic_interaction_heuristic",
    )

    # Reference distributions from training split for score calibration and explanations
    train_views_ratio = np.asarray(yv_train, dtype=float) / np.maximum(
        X_train["followers"].to_numpy(dtype=float), 1.0
    )
    reference_stats = {
        "feature_medians": {
            col: float(X_train[col].median()) for col in NUMERIC_FEATURES
        },
        "feature_q75": {
            col: float(X_train[col].quantile(0.75)) for col in NUMERIC_FEATURES
        },
        "views_to_follower_p90": float(np.quantile(train_views_ratio, 0.90)),
        "expected_views_p90": float(np.quantile(yv_train, 0.90)),
        "engagement_p90": float(np.quantile(ye_train, 0.90)),
        "platform_avg_views_mult": {
            p: float(
                np.mean(
                    yv_train[X_train["platform"] == p]
                    / np.maximum(X_train.loc[X_train["platform"] == p, "avg_views"], 1.0)
                )
            )
            for p in sorted(X_train["platform"].dropna().unique())
        },
    }

    trained_at = datetime.now(timezone.utc).isoformat()
    metrics_payload = {
        "model_version": "1.0.0",
        "trained_at": trained_at,
        "data_source": DATA_SOURCE,
        "is_synthetic": True,
        "disclaimer": DATA_DISCLAIMER,
        "split": {
            "train_rows": int(len(X_train)),
            "test_rows": int(len(X_test)),
            "test_size": 0.20,
            "random_state": random_state,
        },
        "dataset": dataset_summary,
        "targets": {
            TARGET_VIEWS: views_report,
            TARGET_ENGAGEMENT: eng_report,
        },
        "input_features": FEATURE_COLUMNS,
    }

    bundle = {
        "models": {
            TARGET_VIEWS: views_model,
            TARGET_ENGAGEMENT: eng_model,
        },
        "sigma_log": {
            TARGET_VIEWS: views_report["uncertainty"]["sigma_log"],
            TARGET_ENGAGEMENT: eng_report["uncertainty"]["sigma_log"],
        },
        "reference_stats": reference_stats,
        "metrics": metrics_payload,
    }

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(bundle, MODEL_ARTIFACT_PATH)
    METRICS_ARTIFACT_PATH.write_text(json.dumps(metrics_payload, indent=2), encoding="utf-8")

    return metrics_payload


if __name__ == "__main__":
    report = train_and_save(regenerate_data=False)
    print(json.dumps(report, indent=2))
