"""Runs ONE (tool, method) condition: loads the dataset, trains or loads the model,
times the explanation (warm-up discarded, then N repeats) and measures peak
memory. Called as a subprocess by run_benchmark.py, so each condition is isolated.

    python3 run_condition.py --library mxai --method shap \
        --data_csv loan_data.csv --target_column loan_status
"""
import argparse
import json
import random
import sys
import time
import warnings

warnings.filterwarnings("ignore")

import joblib
import numpy as np
import pandas as pd
import xgboost as xgb
from memory_profiler import memory_usage
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.neural_network import MLPClassifier, MLPRegressor
from sklearn.svm import SVC, SVR

import tools
from data_loader import load_tabular_csv
from tools import REGISTRY, infer_task_type, make_predict_fn

# Added per team request: seeds Python's and NumPy's *global* random state.
# Harmless, but doesn't change any benchmark output -- every model/sample/
# explainer in this file and in tools.py already receives its own
# explicit random_state=42 (or args.seed) locally, at the point it's
# created, which takes precedence over and is independent of these
# global seeds. Kept here because it was requested, not because it
# affects results.
random.seed(42)
np.random.seed(42)

MODEL_TYPES = {
    ("random_forest", "classification"): lambda seed: RandomForestClassifier(n_estimators=100, random_state=seed),
    ("random_forest", "regression"): lambda seed: RandomForestRegressor(n_estimators=100, random_state=seed),
    ("logistic", "classification"): lambda seed: LogisticRegression(max_iter=1000, random_state=seed),
    ("linear", "regression"): lambda seed: LinearRegression(),
    ("svm", "classification"): lambda seed: SVC(probability=True, random_state=seed),
    ("svm", "regression"): lambda seed: SVR(),
    ("xgboost", "classification"): lambda seed: xgb.XGBClassifier(random_state=seed),
    ("xgboost", "regression"): lambda seed: xgb.XGBRegressor(random_state=seed),
    ("neural_network", "classification"): lambda seed: MLPClassifier(random_state=seed, max_iter=500),
    ("neural_network", "regression"): lambda seed: MLPRegressor(random_state=seed, max_iter=500),
}


def build_data_and_model_from_bundle(args, bundle):
    """Bundle dict path -- triggered when --model_path points at a dict with
    'model' + 'preprocessor' keys, the same shape the MXAI
    core.model_loader.ModelBundle uses (just a plain dict here instead of
    the class instance -- attribute access below uses .get() accordingly).

    Mirrors _preprocess() in the real shap_tabular.py/lime_tabular.py:
    applies the bundle's actual ColumnTransformer to the raw CSV columns
    (not a naive label-encoding), reuses the bundle's own background_data
    array when present instead of resampling, and derives categorical
    column indices the same way the MXAI code does -- post-hoc, by checking
    which transformed columns are binary (<=2 unique values), since a
    ColumnTransformer's output doesn't carry that information forward on
    its own.
    """
    model = bundle["model"]
    preprocessor = bundle.get("preprocessor")
    metadata = bundle.get("metadata") or {}
    task_type = metadata.get("task_type") or infer_task_type(model)
    target_column = args.target_column or metadata.get("target_column")
    if not target_column:
        raise ValueError("No --target_column given and none found in the bundle's metadata.")

    df = pd.read_csv(args.data_csv)
    if args.drop_columns:
        df = df.drop(columns=[c for c in args.drop_columns.split(",") if c in df.columns])
    df = df.dropna()
    if target_column not in df.columns:
        raise ValueError(f"target_column '{target_column}' not found in {args.data_csv}.")
    y = df[target_column].to_numpy()

    original_columns = metadata.get("original_columns")
    if original_columns:
        missing = [c for c in original_columns if c not in df.columns]
        if missing:
            raise ValueError(
                f"The bundle's preprocessor expects columns {missing} that aren't in "
                f"{args.data_csv}. This CSV doesn't match what this model was trained on."
            )
        X_raw = df[original_columns]
    else:
        X_raw = df.drop(columns=[target_column])

    n = len(df)
    instance_idx = n - 1 if args.instance_idx < 0 else min(args.instance_idx, n - 1)
    instance_raw = X_raw.iloc[[instance_idx]]

    if preprocessor is not None:
        X_instance = preprocessor.transform(instance_raw).astype(np.float64)
    else:
        X_instance = instance_raw.to_numpy().astype(np.float64)

    bg_from_bundle = bundle.get("background_data")
    other_rows = X_raw.drop(index=X_raw.index[instance_idx], errors="ignore")

    if isinstance(bg_from_bundle, np.ndarray):
        X_bg = bg_from_bundle.astype(np.float64)
        if args.background_size < len(X_bg):
            rng = np.random.RandomState(args.seed)
            X_bg = X_bg[rng.choice(len(X_bg), size=args.background_size, replace=False)]
        elif args.background_size > len(X_bg):
            # The bundle's own stored background is smaller than what was
            # asked for -- top it up with additional real rows sampled from
            # the CSV (through the same preprocessor), rather than silently
            # capping at whatever the bundle happened to ship with.
            n_extra = min(args.background_size - len(X_bg), len(other_rows))
            extra_sample = other_rows.sample(n_extra, random_state=args.seed)
            extra_transformed = (preprocessor.transform(extra_sample) if preprocessor is not None
                                  else extra_sample.to_numpy()).astype(np.float64)
            X_bg = np.vstack([X_bg, extra_transformed])
            if len(X_bg) < args.background_size:
                print(
                    f"Note: requested background_size={args.background_size} but only "
                    f"{len(X_bg)} rows were available (bundle background + CSV rows combined, "
                    f"minus the explained instance).",
                    file=sys.stderr,
                )
    else:
        sample = other_rows.sample(min(args.background_size, len(other_rows)), random_state=args.seed)
        X_bg = (preprocessor.transform(sample) if preprocessor is not None
                else sample.to_numpy()).astype(np.float64)
    # No paired y for background_data pulled straight from the bundle (it's
    # X-only) -- a placeholder is fine since only predict_fn (not y_bg) is
    # actually used to compute any of the SHAP/LIME explanations here;
    # dalex's Explainer just wants a same-length array for its own
    # diagnostic summary, which this benchmark never reads.
    y_bg = np.zeros(len(X_bg))

    feature_names = metadata.get("feature_names")
    if not feature_names:
        try:
            feature_names = preprocessor.get_feature_names_out().tolist()
        except Exception:
            feature_names = [f"feature_{i}" for i in range(X_bg.shape[1])]

    cat_indices = [i for i in range(X_bg.shape[1]) if len(np.unique(X_bg[:, i])) <= 2]

    return X_bg, y_bg, X_instance, model, feature_names, cat_indices, task_type


def build_data_and_model_fresh(args):
    """No --model_path: label-encode the CSV ourselves (data_loader.py) and
    either train a fresh model or, if --model_path pointed at a raw
    (non-bundle) estimator, use that directly against this encoding.
    """
    X, y, feature_names, cat_indices = load_tabular_csv(
        args.data_csv, args.target_column,
        drop_columns=args.drop_columns.split(",") if args.drop_columns else None,
    )
    n = len(X)
    instance_idx = n - 1 if args.instance_idx < 0 else min(args.instance_idx, n - 1)

    if args.model_path:
        model = joblib.load(args.model_path)  # raw estimator, not a bundle dict
        task_type = infer_task_type(model)
    else:
        key = (args.model_type, args.task_type)
        if key not in MODEL_TYPES:
            raise ValueError(
                f"model_type={args.model_type!r} has no {args.task_type} variant. "
                f"Available combinations: {sorted(MODEL_TYPES.keys())}"
            )
        model = MODEL_TYPES[key](args.seed)
        model.fit(X, y)
        task_type = args.task_type

    remaining = np.array([i for i in range(n) if i != instance_idx])
    bg_size = min(args.background_size, len(remaining))
    rng = np.random.RandomState(args.seed)
    bg_idx = rng.choice(remaining, size=bg_size, replace=False)
    X_bg, y_bg = X[bg_idx], y[bg_idx]
    instance = X[instance_idx:instance_idx + 1]

    return X_bg, y_bg, instance, model, feature_names, cat_indices, task_type


def build_data_and_model(args):
    """Load the data and the model (trained fresh or from a bundle) for one condition."""
    bundle = None
    if args.model_path:
        loaded = joblib.load(args.model_path)
        if isinstance(loaded, dict) and "model" in loaded and "preprocessor" in loaded:
            bundle = loaded
    if bundle is not None:
        return build_data_and_model_from_bundle(args, bundle)
    return build_data_and_model_fresh(args)


def main():
    """Run one library and method condition and print its metrics as JSON."""
    p = argparse.ArgumentParser()
    p.add_argument("--library", required=True, choices=["dalex", "alibi", "interpret", "mxai"])
    p.add_argument("--method", required=True, choices=["shap", "lime", "shap_kernel_only", "shap_kernel_matched", "lime_matched"])
    p.add_argument("--data_csv", required=True)
    p.add_argument("--target_column", default=None,
                    help="Required unless --model_path is a bundle dict with "
                         "metadata.target_column, in which case it's used as the default.")
    p.add_argument("--drop_columns", default=None, help="comma-separated column names to drop")
    p.add_argument("--model_path", default=None,
                    help="joblib/pickle file: a raw estimator, or a bundle dict with "
                         "'model'+'preprocessor' keys (the MXAI ModelBundle shape) -- the "
                         "bundle's real preprocessor and background_data are used when "
                         "present. If omitted, a fresh model is trained via --model_type/"
                         "--task_type on this harness's own (simple label-encoded) CSV reading.")
    p.add_argument("--model_type", default="random_forest",
                    choices=sorted({k[0] for k in MODEL_TYPES}))
    p.add_argument("--task_type", default="classification",
                    choices=["classification", "regression"],
                    help="Only used when training a fresh model (no --model_path). "
                         "For --model_path, task type is auto-detected (bundle metadata, "
                         "or has predict_proba -> classification for a raw estimator).")
    p.add_argument("--background_size", type=int, default=100)
    p.add_argument("--instance_idx", type=int, default=-1, help="-1 = last row")
    p.add_argument("--n_timing_repeats", type=int, default=15)
    p.add_argument("--sleep_between_runs", type=float, default=0.0,
                    help="Seconds to sleep after each timed repeat (not counted in the "
                         "measurement). 0 = no sleep, the previous default behavior.")
    p.add_argument("--n_memory_repeats", type=int, default=5)
    p.add_argument("--seed", type=int, default=42)
    args = p.parse_args()

    if not args.target_column:
        loaded = joblib.load(args.model_path) if args.model_path else None
        meta_target = (loaded or {}).get("metadata", {}).get("target_column") \
            if isinstance(loaded, dict) else None
        if not meta_target:
            print(json.dumps({"error": "--target_column is required (no bundle metadata to default from)"}))
            return
        args.target_column = meta_target

    key = (args.library, args.method)
    if key not in REGISTRY:
        print(json.dumps({"skipped": True, "reason": f"no wrapper for {key}"}))
        return
    fn = REGISTRY[key]

    try:
        X_bg, y_bg, instance, model, feature_names, cat_indices, task_type = build_data_and_model(args)
    except Exception as e:
        print(json.dumps({"error": f"data/model loading failed: {type(e).__name__}: {e}"}))
        return

    # Real feature names/categorical columns/task type, used by the wrappers
    # (see tools.py). Left at defaults for the synthetic-data path.
    tools.FEATURE_NAMES_OVERRIDE = feature_names
    tools.CATEGORICAL_FEATURE_INDICES = cat_indices
    tools.TASK_TYPE = task_type

    predict_fn = make_predict_fn(model)

    try:
        fn(model, X_bg, y_bg, instance, predict_fn)  # warm-up, discarded
    except NotImplementedError as e:
        print(json.dumps({"skipped": True, "reason": str(e)}))
        return
    except Exception as e:
        print(json.dumps({"error": f"{type(e).__name__}: {e}"}))
        return

    latencies_s = []
    for i in range(args.n_timing_repeats):
        t0 = time.perf_counter()
        fn(model, X_bg, y_bg, instance, predict_fn)
        latencies_s.append(time.perf_counter() - t0)
        if args.sleep_between_runs > 0 and i < args.n_timing_repeats - 1:
            time.sleep(args.sleep_between_runs)  # after append(), so never counted in the measurement

    peak_deltas_mib = []
    for _ in range(args.n_memory_repeats):
        baseline = memory_usage(-1, interval=0.01, timeout=0.05, max_usage=True)
        peak = memory_usage(
            (fn, (model, X_bg, y_bg, instance, predict_fn)),
            interval=0.005, max_usage=True, retval=False,
        )
        peak_deltas_mib.append(max(0.0, peak - baseline))

    result = {
        "library": args.library,
        "method": args.method,
        "n_background": X_bg.shape[0],
        "n_features": X_bg.shape[1],
        "n_categorical_features": len(cat_indices),
        "model_type": type(model).__name__,
        "task_type": task_type,
        "latency_median_ms": 1000 * float(np.median(latencies_s)),
        "latency_p95_ms": 1000 * float(np.percentile(latencies_s, 95)),
        "latency_std_ms": 1000 * float(np.std(latencies_s)),
        "latency_all_ms": [1000 * v for v in latencies_s],
        "peak_memory_median_mib": float(np.median(peak_deltas_mib)),
        "peak_memory_max_mib": float(np.max(peak_deltas_mib)),
    }
    print(json.dumps(result))


if __name__ == "__main__":
    sys.exit(main())
