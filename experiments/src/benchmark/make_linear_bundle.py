"""Builds the Linear Regression model bundle used by experiments/scalability.sh.

The bundle is a plain dict with 'model', 'preprocessor' and 'metadata' (the shape
run_condition.py expects for --model_path). The preprocessor one-hot encodes the
loan CSV's 5 categorical columns (first level dropped) and passes the 8 numeric
columns through, giving 22 model features from 13 raw columns.

Usage:
    python3 make_linear_bundle.py --data_csv data/test_loan.csv --out data/linear_regression_loan.pkl
"""
import argparse

import joblib
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.linear_model import LinearRegression
from sklearn.preprocessing import OneHotEncoder


def main():
    """Train a Linear Regression model on the CSV and save it as a model bundle."""
    p = argparse.ArgumentParser()
    p.add_argument("--data_csv", required=True)
    p.add_argument("--target_column", default="loan_status")
    p.add_argument("--out", required=True)
    args = p.parse_args()

    df = pd.read_csv(args.data_csv).dropna()
    y = df[args.target_column].to_numpy()
    X = df.drop(columns=[args.target_column])
    categorical = [c for c in X.columns if not pd.api.types.is_numeric_dtype(X[c])]
    numeric = [c for c in X.columns if c not in categorical]

    preprocessor = ColumnTransformer([
        ("cat", OneHotEncoder(drop="first", sparse_output=False, handle_unknown="ignore"), categorical),
        ("num", "passthrough", numeric),
    ])
    X_t = preprocessor.fit_transform(X)
    model = LinearRegression().fit(X_t, y)

    bundle = {
        "model": model,
        "preprocessor": preprocessor,
        "metadata": {
            "task_type": "regression",
            "target_column": args.target_column,
            "original_columns": list(X.columns),
            "feature_names": preprocessor.get_feature_names_out().tolist(),
        },
    }
    joblib.dump(bundle, args.out)
    print(f"Saved {args.out}: {X.shape[1]} raw columns -> {X_t.shape[1]} model features, {len(df)} rows")


if __name__ == "__main__":
    main()
