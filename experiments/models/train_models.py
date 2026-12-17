"""
Trains and saves the models used in the benchmark, with the same code, seed and
data loading as benchmark/run_condition.py (the harness trains these models
itself on every run; this script only saves copies).

Usage (from the repository root):
    python3 models/train_models.py --data_dir data --out_dir models

Datasets: data/Crop_recommendation.csv (target "label", 22 classes) and
data/test_loan.csv (target "loan_status"). A missing CSV is skipped.
Models: random forest, XGBoost, neural network (MLP).
Loan data is trained both as classification (binary) and regression.
"""
import argparse
import json
import os
import sys

import joblib
import sklearn
import xgboost

# sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "benchmark"))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "benchmark"))
from data_loader import load_tabular_csv  # noqa: E402
from run_condition import MODEL_TYPES  # noqa: E402

SEED = 42
MODELS = ["random_forest", "xgboost", "neural_network"]
DATASETS = [
    # (csv file, target column, tag, task types)
    ("Crop_recommendation.csv", "label", "crop", ["classification"]),
    ("test_loan.csv", "loan_status", "loan", ["classification", "regression"]),
]


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--data_dir", default="data")
    p.add_argument("--out_dir", default="models")
    args = p.parse_args()
    os.makedirs(args.out_dir, exist_ok=True)

    manifest = []
    for csv_name, target, tag, tasks in DATASETS:
        path = os.path.join(args.data_dir, csv_name)
        if not os.path.exists(path):
            print(f"skip {csv_name}: not found in {args.data_dir}", file=sys.stderr)
            continue
        X, y, feature_names, _ = load_tabular_csv(path, target)
        for task in tasks:
            for mt in MODELS:
                model = MODEL_TYPES[(mt, task)](SEED)
                model.fit(X, y)
                suffix = {"classification": "cls", "regression": "reg"}[task]
                fname = f"{mt}_{tag}_{suffix}.joblib"
                joblib.dump(model, os.path.join(args.out_dir, fname))
                manifest.append({
                    "file": fname, "model_class": type(model).__name__, "dataset": csv_name,
                    "target": target, "task": task, "n_rows": int(len(X)),
                    "n_features": int(X.shape[1]), "feature_names": feature_names,
                    "seed": SEED, "params": {k: str(v) for k, v in model.get_params().items()},
                })
                print(f"saved {fname}", file=sys.stderr)

    versions = {"scikit-learn": sklearn.__version__, "xgboost": xgboost.__version__}
    with open(os.path.join(args.out_dir, "manifest.json"), "w") as f:
        json.dump({"library_versions": versions, "models": manifest}, f, indent=2)


if __name__ == "__main__":
    main()
