#!/bin/bash
# Regression sweep: 100 timed repeats per condition. Same data/target as the
# binary run (test_loan.csv, loan_status), treated as a regression target.
# Models: random forest, neural network, XGBoost.
set -e

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
DATA_DIR="$ROOT/data"
OUTPUT_DIR="$ROOT/output/sweep_reg_100"
mkdir -p "$OUTPUT_DIR"

for entry in random_forest:rf_reg neural_network:nn_reg xgboost:xgb_reg; do
    model_type="${entry%%:*}"; label="${entry##*:}"
    echo "=== [$label] $model_type regression ==="
    docker run --rm \
        -v "$DATA_DIR:/app/data" -v "$OUTPUT_DIR:/app/output" \
        mxai-benchmark \
        python3 run_benchmark.py \
            --data_csv /app/data/test_loan.csv \
            --target_column loan_status \
            --model_type "$model_type" --task_type regression \
            --background_size 100 \
            --methods shap lime shap_kernel_matched lime_matched \
            --n_timing_repeats 100 \
            --out "/app/output/results_${label}_100.csv" \
            --raw_out "/app/output/results_${label}_100_raw.json"
    docker run --rm -v "$OUTPUT_DIR:/app/output" mxai-benchmark \
        python3 plotting/plot_summary.py \
            --csv "/app/output/results_${label}_100.csv" \
            --outdir "/app/output/figures_${label}"
    docker run --rm -v "$OUTPUT_DIR:/app/output" mxai-benchmark \
        python3 plotting/plot_raw_runs.py \
            --raw_json "/app/output/results_${label}_100_raw.json" \
            --outdir "/app/output/figures_${label}_raw"
done
echo "Done. Results and figures: $OUTPUT_DIR"
