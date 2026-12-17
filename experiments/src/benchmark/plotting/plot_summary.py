"""Reads results.csv (from run_benchmark.py) and plots one latency bar chart and one
memory bar chart, one bar per (tool, method).

Usage:
    python3 plotting/plot_summary.py --csv results.csv --outdir figures
"""
import argparse
import os

import matplotlib.pyplot as plt
import pandas as pd


def bar_chart(df, y_col, ylabel, title, out_path):
    """Draw a bar chart of one metric for the successful conditions and save it."""
    ok = df[df["status"] == "ok"].copy()
    if ok.empty:
        print(f"  (skip) no data for {title}")
        return
    ok["label"] = ok["library"] + "/" + ok["method"]
    ok = ok.sort_values(y_col)

    fig, ax = plt.subplots(figsize=(7, 4.5))
    ax.barh(ok["label"], ok[y_col], color="#2563eb")
    ax.set_xlabel(ylabel)
    ax.set_title(title)
    ax.grid(axis="x", linestyle="--", alpha=0.4)
    fig.tight_layout()
    fig.savefig(out_path, dpi=150)
    plt.close(fig)
    print(f"  wrote {out_path}")


def main():
    """Parse arguments and generate the summary figures from the results CSV."""
    p = argparse.ArgumentParser()
    p.add_argument("--csv", default="results_real.csv")
    p.add_argument("--outdir", default="figures_real")
    args = p.parse_args()
    os.makedirs(args.outdir, exist_ok=True)

    df = pd.read_csv(args.csv)

    bar_chart(df, "latency_median_ms", "median latency (ms)",
              "Latency by tool (dataset)", f"{args.outdir}/latency.png")
    bar_chart(df, "peak_memory_median_mib", "peak memory delta (MiB)",
              "Memory by tool (dataset)", f"{args.outdir}/memory.png")

    ok = df[df["status"] == "ok"]
    if not ok.empty:
        table = ok[["library", "method", "n_background", "n_features",
                     "n_categorical_features", "model_type",
                     "latency_median_ms", "latency_p95_ms",
                     "peak_memory_median_mib"]].sort_values("latency_median_ms")
        out_csv = f"{args.outdir}/summary_table.csv"
        table.to_csv(out_csv, index=False)
        print(f"\nWrote {out_csv}")
        print(table.to_string(index=False))


if __name__ == "__main__":
    main()
