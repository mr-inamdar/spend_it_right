"""Feature engineering, imputation, encoding, and scaling for influencer ML."""

from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from app.ml.dataset import CATEGORICAL_FEATURES, NUMERIC_FEATURES

ENGINEERED_FEATURES = [
    "log_followers",
    "log_avg_views",
    "log_avg_likes",
    "log_avg_comments",
    "view_to_follower_ratio",
    "like_to_view_ratio",
    "comment_to_like_ratio",
    "interactions_per_1k_views",
    "relevance_x_engagement",
]


class InfluencerFeatureEngineer(BaseEstimator, TransformerMixin):
    """Add leak-free domain features from already-imputed numeric influencer inputs."""

    def fit(self, X, y=None):  # noqa: N803
        return self

    def transform(self, X):  # noqa: N803
        if isinstance(X, pd.DataFrame):
            arr = X[NUMERIC_FEATURES].to_numpy(dtype=float)
        else:
            arr = np.asarray(X, dtype=float)

        followers = np.clip(arr[:, 0], 0.0, None)
        avg_views = np.clip(arr[:, 1], 0.0, None)
        avg_likes = np.clip(arr[:, 2], 0.0, None)
        avg_comments = np.clip(arr[:, 3], 0.0, None)
        engagement_rate = np.clip(arr[:, 4], 0.0, None)
        audience_relevance = np.clip(arr[:, 5], 0.0, 100.0)

        log_followers = np.log1p(followers)
        log_avg_views = np.log1p(avg_views)
        log_avg_likes = np.log1p(avg_likes)
        log_avg_comments = np.log1p(avg_comments)

        view_to_follower_ratio = avg_views / np.maximum(followers, 1.0)
        like_to_view_ratio = avg_likes / np.maximum(avg_views, 1.0)
        comment_to_like_ratio = avg_comments / np.maximum(avg_likes, 1.0)
        interactions_per_1k_views = ((avg_likes + avg_comments) / np.maximum(avg_views, 1.0)) * 1000.0
        relevance_x_engagement = (audience_relevance / 100.0) * engagement_rate

        engineered = np.column_stack(
            [
                followers,
                avg_views,
                avg_likes,
                avg_comments,
                engagement_rate,
                audience_relevance,
                log_followers,
                log_avg_views,
                log_avg_likes,
                log_avg_comments,
                view_to_follower_ratio,
                like_to_view_ratio,
                comment_to_like_ratio,
                interactions_per_1k_views,
                relevance_x_engagement,
            ]
        )
        return engineered

    def get_feature_names_out(self, input_features=None):
        return np.array(NUMERIC_FEATURES + ENGINEERED_FEATURES, dtype=object)


def build_preprocessor() -> ColumnTransformer:
    """Create scikit-learn preprocessing pipeline (imputation, engineering, scaling, OHE)."""
    numeric_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("engineer", InfluencerFeatureEngineer()),
            ("scaler", StandardScaler()),
        ]
    )

    categorical_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("encoder", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
        ]
    )

    return ColumnTransformer(
        transformers=[
            ("num", numeric_pipeline, NUMERIC_FEATURES),
            ("cat", categorical_pipeline, CATEGORICAL_FEATURES),
        ],
        remainder="drop",
    )
