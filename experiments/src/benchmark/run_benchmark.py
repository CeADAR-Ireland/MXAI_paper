"""MAIN ENTRY POINT. Runs every (tool, method) combination on one dataset and model
(fixed background size and instance) and writes a results CSV and a raw per-run
latency JSON. Each condition runs in its own subprocess (run_condition.py).

Usage:
    python3 run_benchmark.py \
        --data_csv loan_data.csv --target_column loan_status \
        --out results_real.csv

    # against a pretrained model instead of training a fresh one:
    python3 run_benchmark.py \
        --data_csv loan_data.csv --target_column loan_status \
        --model_path my_model.joblib \
        --out results_real.csv
"""
import argparse
import csv
import json
import os
import subprocess
import sys
import time

LIBRARIES = ["dalex", "alibi", "interpret", "mxai"]
METHODS = ["shap", "lime"]


def run_condition(args, library, method):
    """Run one library and method condition in a subprocess and return its parsed result."""
    cmd = [
        sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), "run_condition.py"),
        "--library", library, "--method", method,
        "--data_csv", args.data_csv,
        "--background_size", str(args.background_size),
        "--instance_idx", str(args.instance_idx),
        "--n_timing_repeats", str(args.n_timing_repeats),
        "--sleep_between_runs", str(args.sleep_between_runs),
        "--n_memory_repeats", str(args.n_memory_repeats),
        "--model_type", args.model_type,
        "--task_type", args.task_type,
    ]
    if args.target_column:
        cmd += ["--target_column", args.target_column]
    if args.drop_columns:
        cmd += ["--drop_columns", args.drop_columns]
    if args.model_path:
        cmd += ["--model_path", args.model_path]

    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=args.condition_timeout,check=False)
    except subprocess.TimeoutExpired:
        return {"error": f"timed out after {args.condition_timeout}s (raise --condition_timeout if this condition legitimately needs longer)"}
    if proc.returncode != 0:
        return {"error": f"subprocess failed: {proc.stderr[-500:]}"}
    last_line = proc.stdout.strip().splitlines()[-1] if proc.stdout.strip() else "{}"
    try:
        return json.loads(last_line)
    except json.JSONDecodeError:
        return {"error": f"could not parse output: {proc.stdout[-500:]} / {proc.stderr[-500:]}"}


def main():
    """Run every library and method condition and write the results CSV."""
    p = argparse.ArgumentParser()
    p.add_argument("--data_csv", required=True)
    p.add_argument("--target_column", default=None,
                    help="Optional if --model_path is a bundle with metadata.target_column.")
    p.add_argument("--drop_columns", default=None)
    p.add_argument("--model_path", default=None)
    p.add_argument("--model_type", default="random_forest",
                    choices=["random_forest", "logistic", "linear", "svm", "xgboost", "neural_network"])
    p.add_argument("--task_type", default="classification",
                    choices=["classification", "regression"])
    p.add_argument("--background_size", type=int, default=100)
    p.add_argument("--instance_idx", type=int, default=-1)
    p.add_argument("--n_timing_repeats", type=int, default=15)
    p.add_argument("--sleep_between_runs", type=float, default=0.0,
                    help="Seconds to sleep after each timed repeat, not counted in the "
                         "measurement. 0 = no sleep (previous default behavior).")
    p.add_argument("--n_memory_repeats", type=int, default=5)
    p.add_argument("--condition_timeout", type=int, default=3600,
                    help="Max seconds for a single (library, method) condition's subprocess "
                         "before it's killed and marked as a timeout error. Default 3600 (1hr) "
                         "-- raise this for large --n_timing_repeats on slow conditions rather "
                         "than letting it silently kill the whole run.")
    p.add_argument("--out", default="results_real.csv")
    p.add_argument("--raw_out", default="results_real_raw_latencies.json")
    p.add_argument("--libraries", nargs="+", default=LIBRARIES)
    p.add_argument("--methods", nargs="+", default=METHODS)
    args = p.parse_args()

    rows, raw = [], {}
    total = len(args.libraries) * len(args.methods)
    done = 0
    for library in args.libraries:
        for method in args.methods:
            done += 1
            print(f"[{done}/{total}] {library}/{method}", file=sys.stderr)
            t0 = time.time()
            result = run_condition(args, library, method)
            elapsed = time.time() - t0

            if result.get("skipped"):
                print(f"  skipped: {result['reason']}", file=sys.stderr)
                continue
            if "error" in result:
                print(f"  ERROR: {result['error']}", file=sys.stderr)
                rows.append({"library": library, "method": method,
                             "status": "error", "error": result["error"]})
                continue

            result["status"] = "ok"
            result["wall_time_s"] = round(elapsed, 2)
            raw[f"{library}|{method}"] = result.pop("latency_all_ms", [])
            rows.append(result)
            print(f"  median latency: {result['latency_median_ms']:.1f} ms, "
                  f"peak mem: {result['peak_memory_median_mib']:.1f} MiB "
                  f"({elapsed:.1f}s)", file=sys.stderr)

    if rows:
        fieldnames = sorted({k for r in rows for k in r})
        with open(args.out, "w", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=fieldnames)
            writer.writeheader()
            writer.writerows(rows)
        print(f"\nWrote {len(rows)} rows to {args.out}", file=sys.stderr)

    with open(args.raw_out, "w") as f:
        json.dump(raw, f)
    print(f"Wrote raw per-run latencies to {args.raw_out}", file=sys.stderr)


if __name__ == "__main__":
    main()
