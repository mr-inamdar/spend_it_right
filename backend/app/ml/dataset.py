from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

DATA_DIR = Path(__file__).resolve().parent / "data"
DATASET_PATH = DATA_DIR / "synthetic_campaign_outcomes.csv"

DATA_SOURCE = "synthetic_demo"
DATA_DISCLAIMER = (
    "Trained on a synthetic dataset generated for development and testing because "
    "the database has insufficient verified historical campaign outcomes (8 demo "
    "creator profiles, 0 completed campaign-outcome logs). Predictions are illustrative "
    "estimates and must NOT be treated as verified real-world performance."
)

PLATFORMS = ("YouTube", "TikTok", "Instagram", "LinkedIn", "X (Twitter)", "Facebook")
CATEGORIES = (
    "Tech & AI",
    "Beauty & Skincare",
    "Fitness & Wellness",
    "Gaming",
    "Fashion",
    "Lifestyle",
)

NUMERIC_FEATURES = [
    "followers",
    "avg_views",
    "avg_likes",
    "avg_comments",
    "engagement_rate",
    "audience_relevance",
]
CATEGORICAL_FEATURES = ["platform", "category"]
FEATURE_COLUMNS = NUMERIC_FEATURES + CATEGORICAL_FEATURES

TARGET_VIEWS = "expected_campaign_views"
TARGET_ENGAGEMENT = "estimated_engagement"
TARGET_COLUMNS = [TARGET_VIEWS, TARGET_ENGAGEMENT]

_PLATFORM_VIEW_MULT = {
    "YouTube": 1.08,
    "TikTok": 1.24,
    "Instagram": 0.94,
    "LinkedIn": 0.82,
    "X (Twitter)": 0.88,
    "Facebook": 0.90,
}
_PLATFORM_BASE_ER = {
    "YouTube": 5.4,
    "TikTok": 7.1,
    "Instagram": 4.9,
    "LinkedIn": 3.8,
    "X (Twitter)": 3.2,
    "Facebook": 2.9,
}
_CATEGORY_VIEW_MULT = {
    "Tech & AI": 1.06,
    "Beauty & Skincare": 1.04,
    "Fitness & Wellness": 1.00,
    "Gaming": 1.14,
    "Fashion": 0.93,
    "Lifestyle": 0.97,
}
_CATEGORY_ENG_MULT = {
    "Tech & AI": 1.03,
    "Beauty & Skincare": 1.08,
    "Fitness & Wellness": 1.05,
    "Gaming": 1.10,
    "Fashion": 0.91,
    "Lifestyle": 0.98,
}

def generate_synthetic_dataset(
    n_samples: int = 800,
    random_state: int = 42,
    save_path: Path | None = DATASET_PATH,
) -> pd.DataFrame:
    rng = np.random.default_rng(random_state)

    platforms = rng.choice(
        PLATFORMS,
        size=n_samples,
        p=[0.24, 0.24, 0.26, 0.09, 0.09, 0.08],
    )
    categories = rng.choice(
        CATEGORIES,
        size=n_samples,
        p=[0.22, 0.18, 0.17, 0.16, 0.14, 0.13],
    )

    followers = np.round(np.exp(rng.uniform(np.log(15_000), np.log(2_000_000), size=n_samples)))

    platform_er = np.array([_PLATFORM_BASE_ER[p] for p in platforms])
    category_eng = np.array([_CATEGORY_ENG_MULT[c] for c in categories])
    size_dilution = np.clip(1.22 - 0.14 * np.log10(followers / 15_000), 0.55, 1.25)
    engagement_rate = np.clip(
        platform_er * category_eng * size_dilution * rng.lognormal(0.0, 0.22, size=n_samples),
        0.8,
        15.0,
    )

    platform_vm = np.array([_PLATFORM_VIEW_MULT[p] for p in platforms])
    category_vm = np.array([_CATEGORY_VIEW_MULT[c] for c in categories])
    view_ratio = np.clip(
        0.22 * platform_vm * (engagement_rate / 5.0) ** 0.45 * rng.lognormal(0.0, 0.30, size=n_samples),
        0.04,
        1.15,
    )
    avg_views = np.round(np.maximum(1_500, followers * view_ratio))

    like_rate = np.clip(
        (engagement_rate / 100.0) * rng.uniform(0.78, 0.94, size=n_samples),
        0.005,
        0.14,
    )
    avg_likes = np.round(np.maximum(50, avg_views * like_rate))
    comment_share = np.clip(rng.lognormal(np.log(0.055), 0.35, size=n_samples), 0.015, 0.22)
    avg_comments = np.round(np.maximum(5, avg_likes * comment_share))

    audience_relevance = np.clip(rng.normal(76.0, 14.0, size=n_samples), 30.0, 99.0)

    relevance_factor = 0.62 + 0.55 * (audience_relevance / 100.0)
    campaign_view_noise = rng.lognormal(mean=0.0, sigma=0.22, size=n_samples)
    expected_campaign_views = np.round(
        np.maximum(
            1_000,
            avg_views
            * (0.86 + 0.22 * platform_vm - 0.10 * (1.0 - category_vm))
            * relevance_factor
            * campaign_view_noise,
        )
    )

    sponsored_er_mult = 0.78 + 0.34 * (audience_relevance / 100.0)
    campaign_eng_noise = rng.lognormal(mean=0.0, sigma=0.20, size=n_samples)
    raw_interaction_rate = (avg_likes + avg_comments) / np.maximum(avg_views, 1.0)
    estimated_engagement = np.round(
        np.maximum(
            20,
            expected_campaign_views
            * raw_interaction_rate
            * sponsored_er_mult
            * category_eng
            * campaign_eng_noise,
        )
    )

    df = pd.DataFrame(
        {
            "followers": followers.astype(float),
            "avg_views": avg_views.astype(float),
            "avg_likes": avg_likes.astype(float),
            "avg_comments": avg_comments.astype(float),
            "engagement_rate": np.round(engagement_rate, 2),
            "audience_relevance": np.round(audience_relevance, 1),
            "platform": platforms,
            "category": categories,
            TARGET_VIEWS: expected_campaign_views.astype(float),
            TARGET_ENGAGEMENT: estimated_engagement.astype(float),
            "is_synthetic": True,
        }
    )

    for col, rate in [
        ("avg_likes", 0.04),
        ("avg_comments", 0.05),
        ("engagement_rate", 0.03),
        ("audience_relevance", 0.03),
    ]:
        missing_mask = rng.random(n_samples) < rate
        df.loc[missing_mask, col] = np.nan

    if save_path is not None:
        save_path.parent.mkdir(parents=True, exist_ok=True)
        df.to_csv(save_path, index=False)

    return df

def load_dataset(regenerate: bool = False) -> pd.DataFrame:
    if regenerate or not DATASET_PATH.exists():
        return generate_synthetic_dataset()
    return pd.read_csv(DATASET_PATH)

def get_dataset_summary(df: pd.DataFrame) -> dict:
    missing_counts = {
        col: int(df[col].isna().sum()) for col in FEATURE_COLUMNS if col in df.columns
    }
    feature_medians = {
        col: round(float(df[col].median()), 4) for col in NUMERIC_FEATURES if col in df.columns
    }
    return {
        "data_source": DATA_SOURCE,
        "is_synthetic": True,
        "rows": int(len(df)),
        "path": str(DATASET_PATH.name),
        "missing_values_before_imputation": missing_counts,
        "numeric_feature_medians": feature_medians,
        "platforms": sorted(df["platform"].dropna().unique().tolist()),
        "categories": sorted(df["category"].dropna().unique().tolist()),
        "disclaimer": DATA_DISCLAIMER,
    }
