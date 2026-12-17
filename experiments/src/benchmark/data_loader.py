"""Loads a real tabular CSV into the (X, y, feature_names, cat_indices) shape
every wrapper in tools.py expects.

Encoding is deliberately simple -- LabelEncoder per categorical column, cast
everything to float64 -- because this harness benchmarks explanation
*computation cost*, not explanation quality, so the exact encoding scheme
doesn't change what's being measured (latency/memory of the SHAP/LIME call
itself). It does NOT try to reproduce the production ColumnTransformer
pipeline. See the README for what that
means when --model_path is used.
"""
import numpy as np
import pandas as pd
from sklearn.preprocessing import LabelEncoder


def load_tabular_csv(csv_path, target_column, drop_columns=None):
    """Load a CSV and return its features and target, dropping any excluded columns."""
    df = pd.read_csv(csv_path)
    if drop_columns:
        df = df.drop(columns=[c for c in drop_columns if c in df.columns])
    df = df.dropna()

    if target_column not in df.columns:
        raise ValueError(
            f"target_column '{target_column}' not found in {csv_path}. "
            f"Available columns: {list(df.columns)}"
        )

    y_raw = df[target_column]
    X_df = df.drop(columns=[target_column])

    if not pd.api.types.is_numeric_dtype(y_raw) or pd.api.types.is_bool_dtype(y_raw):
        y = LabelEncoder().fit_transform(y_raw.astype(str))
    else:
        y = y_raw.to_numpy()

    # non-numeric (object / string / category) and boolean columns are label-encoded
    cat_cols = [c for c in X_df.columns
                if pd.api.types.is_bool_dtype(X_df[c]) or not pd.api.types.is_numeric_dtype(X_df[c])]
    for c in cat_cols:
        X_df[c] = LabelEncoder().fit_transform(X_df[c].astype(str))

    feature_names = X_df.columns.tolist()
    cat_indices = [feature_names.index(c) for c in cat_cols]
    X = X_df.to_numpy().astype(np.float64)

    return X, np.asarray(y), feature_names, cat_indices
