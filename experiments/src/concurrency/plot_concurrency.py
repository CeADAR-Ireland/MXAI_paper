"""Reads concurrency_results.csv (from concurrency_test.py) and plots the
two standard load-test curves: throughput vs concurrency, and latency
vs concurrency. Where throughput flattens and latency starts climbing
linearly is the server's real saturation point -- worth marking on the
chart when found, since that is usually the number people actually
want ("how many concurrent users can this handle").

Usage:
    python3 plot_concurrency.py --csv concurrency_results.csv --outdir figures_concurrency
"""
import argparse
import os

import matplotlib.pyplot as plt
import pandas as pd


def main():
    """Read the concurrency results CSV and save the figures."""
    p = argparse.ArgumentParser()
    p.add_argument("--csv", default="concurrency_results.csv")
    p.add_argument("--outdir", default="figures_concurrency")
    args = p.parse_args()
    os.makedirs(args.outdir, exist_ok=True)

    df = pd.read_csv(args.csv).sort_values("concurrency")

    fig, ax1 = plt.subplots(figsize=(7.5, 5))
    ax1.plot(df["concurrency"], df["throughput_rps"], marker="o", color="#2563eb", label="Throughput (req/s)")
    ax1.set_xlabel("Concurrency (in-flight requests)")
    ax1.set_ylabel("Throughput (req/s)", color="#2563eb")
    ax1.tick_params(axis="y", labelcolor="#2563eb")
    ax1.grid(True, linestyle="--", alpha=0.35)

    ax2 = ax1.twinx()
    ax2.plot(df["concurrency"], df["latency_median_ms"], marker="s", color="#dc2626", label="Median latency (ms)")
    ax2.plot(df["concurrency"], df["latency_p95_ms"], marker="^", color="#f97316", linestyle="--", label="p95 latency (ms)")
    ax2.set_ylabel("Latency (ms)", color="#dc2626")
    ax2.tick_params(axis="y", labelcolor="#dc2626")

    lines1, labels1 = ax1.get_legend_handles_labels()
    lines2, labels2 = ax2.get_legend_handles_labels()
    ax1.legend(lines1 + lines2, labels1 + labels2, loc="upper left", fontsize=9)

    ax1.set_title("Throughput & Latency vs. Concurrency")
    fig.tight_layout()
    out_path = f"{args.outdir}/concurrency_curve.png"
    fig.savefig(out_path, dpi=150)
    print(f"wrote {out_path}")

    if (df["error_rate_pct"] > 0).any():
        fig2, ax = plt.subplots(figsize=(7, 3.5))
        ax.bar(df["concurrency"].astype(str), df["error_rate_pct"], color="#dc2626")
        ax.set_xlabel("Concurrency")
        ax.set_ylabel("Error rate (%)")
        ax.set_title("Error Rate vs. Concurrency")
        fig2.tight_layout()
        err_path = f"{args.outdir}/error_rate.png"
        fig2.savefig(err_path, dpi=150)
        print(f"wrote {err_path}")


if __name__ == "__main__":
    main()
