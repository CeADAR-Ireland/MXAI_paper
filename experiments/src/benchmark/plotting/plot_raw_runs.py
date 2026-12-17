"""Reads a *_raw.json file (already produced by run_benchmark.py)
and produces:
  1. A full stats table (min, median, mean, max, std) per condition,
     since the summary CSV only ever carried median/p95/std.
  2. TWO charts per view (per-run line chart, boxplot) -- one for all
     SHAP-family conditions, one for all LIME-family conditions -- rather
     than one mixed chart. SHAP and LIME are different algorithms on
     different scales; combining them forces the reader to already know
     what "_matched"/"_kernel_matched" mean before the chart makes sense.
     Within each chart, MXAI's own conditions come first (as-deployed,
     then its kernel/matched variants), followed by the other frameworks
     -- so the comparison that matters (MXAI vs. everyone else, same
     method) reads left-to-right / top-to-bottom without hunting.

Usage:
    python3 plotting/plot_raw_runs.py --raw_json results_svm_matched_raw.json --outdir figures_raw
    python3 plotting/plot_raw_runs.py --raw_json results_real_raw_latencies.json --outdir figures_raw
"""
import argparse
import json
import os

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

# Fixed, deliberate ordering: MXAI first (own variants in a logical
# progression: as-deployed -> forced-kernel-same-budget -> forced-kernel-
# matched-budget), then the other frameworks in a consistent order.
LIBRARY_ORDER = ["mxai", "dalex", "alibi", "interpret"]
MXAI_METHOD_ORDER = {
    "shap": 0, "shap_kernel_only": 1, "shap_kernel_matched": 2,
    "lime": 0, "lime_matched": 1,
}


def load_raw(paths):
    """Load one or more raw JSON files and merge them into a single dict.
    Allows combining conditions that were run separately (different
    --libraries/--methods subsets, different invocations) into one
    comparison. Warns rather than silently overwriting if the same
    (library, method) key shows up in more than one file.
    """
    merged = {}
    for path in paths:
        with open(path) as f:
            data = json.load(f)
        for key, values in data.items():
            if key in merged:
                print(f"Warning: '{key}' found in more than one input file -- "
                      f"using the value from {path}, ignoring the earlier one.",
                      file=__import__("sys").stderr)
            merged[key] = values
    return merged


def sort_key(key):
    """Order 'library|method' keys by the fixed library order, then by method."""
    library, method = key.split("|")
    lib_rank = LIBRARY_ORDER.index(library) if library in LIBRARY_ORDER else len(LIBRARY_ORDER)
    method_rank = MXAI_METHOD_ORDER.get(method, 0) if library == "mxai" else 0
    return (lib_rank, method_rank)


def split_by_method_family(raw):
    """SHAP-family = method name contains 'shap' (covers shap,
    shap_kernel_only, shap_kernel_matched). LIME-family = method name
    contains 'lime' (covers lime, lime_matched). Each returned as an
    ordered list of (key, values) pairs, not a dict, so plotting can
    rely on the order rather than re-sorting alphabetically.
    """
    shap_items, lime_items = [], []
    for key in raw:
        _, method = key.split("|")
        if "shap" in method:
            shap_items.append(key)
        elif "lime" in method:
            lime_items.append(key)
        else:
            print(f"Note: '{key}' matched neither shap nor lime family, skipping "
                  f"from the split charts (still in stats_min_max.csv).", file=__import__("sys").stderr)
    shap_items.sort(key=sort_key)
    lime_items.sort(key=sort_key)
    return [(k, raw[k]) for k in shap_items], [(k, raw[k]) for k in lime_items]


def stats_table(raw):
    """Print per-condition latency statistics (mean, median, spread) from the raw runs."""
    if not raw:
        print(
            "Error: the raw JSON has no conditions in it (empty {}). This usually means "
            "every condition in that run either errored or was skipped -- "
            "check the matching *.csv (not *_raw.json) for a 'status'/'error' column, "
            "or re-check the terminal output of run_benchmark.py for what went wrong.",
            file=__import__("sys").stderr,
        )
        raise SystemExit(1)
    rows = []
    for key, values in raw.items():
        v = np.array(values)
        library, method = key.split("|")
        rows.append({
            "library": library,
            "method": method,
            "n_runs": len(v),
            "min_ms": round(float(v.min()), 4),
            "median_ms": round(float(np.median(v)), 4),
            "mean_ms": round(float(v.mean()), 4),
            "max_ms": round(float(v.max()), 4),
            "std_ms": round(float(v.std(ddof=1)), 4) if len(v) > 1 else 0.0,
            "spread_max_over_min": round(float(v.max() / v.min()), 2) if v.min() > 0 else None,
        })
    return pd.DataFrame(rows).sort_values("median_ms")


def plot_per_run(items, outdir, filename, chart_title, title_suffix=""):
    """Plot latency per run for each condition and save the figure."""
    if not items:
        print(f"  (skip) no conditions for {filename}")
        return
    fig, ax = plt.subplots(figsize=(9, 5.5))
    colors = plt.cm.tab10.colors
    for i, (key, values) in enumerate(items):
        v = np.array(values)
        run_numbers = np.arange(1, len(v) + 1)
        ax.plot(run_numbers, v, marker="o", markersize=4, linewidth=1.2,
                color=colors[i % len(colors)], label=key.replace("|", "/"))
    ax.set_xlabel("Run number")
    ax.set_ylabel("Latency (ms, log scale)")
    ax.set_yscale("log")
    ax.set_title(f"{chart_title}{title_suffix}")
    ax.grid(True, which="both", linestyle="--", alpha=0.3)
    ax.legend(fontsize=8, loc="center left", bbox_to_anchor=(1.0, 0.5))
    fig.tight_layout()
    out_path = f"{outdir}/{filename}"
    fig.savefig(out_path, dpi=150, bbox_inches="tight")
    plt.close(fig)
    print(f"wrote {out_path}")


def plot_boxplot(items, outdir, filename, chart_title, title_suffix=""):
    """Plot a latency box plot for each condition and save the figure."""
    if not items:
        print(f"  (skip) no conditions for {filename}")
        return
    fig, ax = plt.subplots(figsize=(8, 5.5))
    data = [values for _, values in items]
    labels = [key.replace("|", "/") for key, _ in items]
    bp = ax.boxplot(data, tick_labels=labels, patch_artist=True, showmeans=True)
    for patch in bp["boxes"]:
        patch.set_facecolor("#93c5fd")
    ax.set_ylabel("Latency (ms, log scale)")
    ax.set_yscale("log")
    ax.set_title(f"{chart_title}{title_suffix}")
    plt.setp(ax.get_xticklabels(), rotation=30, ha="right")
    ax.grid(axis="y", linestyle="--", alpha=0.3)
    fig.tight_layout()
    out_path = f"{outdir}/{filename}"
    fig.savefig(out_path, dpi=150)
    plt.close(fig)
    print(f"wrote {out_path}")


def main():
    """Parse arguments and generate the raw-run latency figures."""
    p = argparse.ArgumentParser()
    p.add_argument("--raw_json", required=True, nargs="+",
                    help="One or more raw *_raw.json files -- multiple files are merged, "
                         "so conditions can be combined that were run separately.")
    p.add_argument("--outdir", default="figures_raw")
    p.add_argument("--title_suffix", default="", help="e.g. ' (SVR, nsamples matched)'")
    args = p.parse_args()
    os.makedirs(args.outdir, exist_ok=True)

    raw = load_raw(args.raw_json)

    table = stats_table(raw)
    out_csv = f"{args.outdir}/stats_min_max.csv"
    table.to_csv(out_csv, index=False)
    print(f"wrote {out_csv}\n")
    print(table.to_string(index=False))
    print()

    shap_items, lime_items = split_by_method_family(raw)

    plot_per_run(shap_items, args.outdir, "latency_per_run_shap.png",
                 "Latency per individual run \u2014 SHAP", args.title_suffix)
    plot_per_run(lime_items, args.outdir, "latency_per_run_lime.png",
                 "Latency per individual run \u2014 LIME", args.title_suffix)
    plot_boxplot(shap_items, args.outdir, "latency_boxplot_shap.png",
                 "Latency distribution across runs \u2014 SHAP", args.title_suffix)
    plot_boxplot(lime_items, args.outdir, "latency_boxplot_lime.png",
                 "Latency distribution across runs \u2014 LIME", args.title_suffix)


if __name__ == "__main__":
    main()
