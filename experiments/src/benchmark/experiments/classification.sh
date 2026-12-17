#!/bin/bash
# Classification sweep: 100 timed repeats per condition, then plots.
#   Binary     : loan data (test_loan.csv, target loan_status)
#   Multiclass : crop data (Crop_recommendation.csv, target label, 22 classes)
# Models: random forest, neural network, XGBoost.
# Run from anywhere. Reads CSVs from data/, writes to output/ (repo root).
# Requires the image: docker build -t mxai-benchmark benchmark/
set -e

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
DATA_DIR="$ROOT/data"
OUTPUT_DIR="$ROOT/output/sweep_100"
mkdir -p "$OUTPUT_DIR"

run_test() {
    local model_type="$1" data_csv="$2" target_col="$3" label="$4"
    echo "=== [$label] $model_type on $data_csv ==="
    docker run --rm \
        -v "$DATA_DIR:/app/data" -v "$OUTPUT_DIR:/app/output" \
        mxai-benchmark \
        python3 run_benchmark.py \
            --data_csv "/app/data/$data_csv" \
            --target_column "$target_col" \
            --model_type "$model_type" --task_type classification \
            --background_size 100 \
            --methods shap lime shap_kernel_matched lime_matched \
            --n_timing_repeats 100 \
            --out "/app/output/results_${label}_100.csv" \
            --raw_out "/app/output/results_${label}_100_raw.json"
}

plot_test() {
    local label="$1"
    echo "--- plotting $label ---"
    docker run --rm -v "$OUTPUT_DIR:/app/output" mxai-benchmark \
        python3 plotting/plot_summary.py \
            --csv "/app/output/results_${label}_100.csv" \
            --outdir "/app/output/figures_${label}"
    docker run --rm -v "$OUTPUT_DIR:/app/output" mxai-benchmark \
        python3 plotting/plot_raw_runs.py \
            --raw_json "/app/output/results_${label}_100_raw.json" \
            --outdir "/app/output/figures_${label}_raw"
}

# binary (loan data)
run_test random_forest  test_loan.csv loan_status rf_binary
run_test neural_network test_loan.csv loan_status nn_binary
run_test xgboost        test_loan.csv loan_status xgb_binary
# multiclass (crop data, 22 classes)
run_test random_forest  Crop_recommendation.csv label rf_crop
run_test neural_network Crop_recommendation.csv label nn_crop
run_test xgboost        Crop_recommendation.csv label xgb_crop

for l in rf_binary nn_binary xgb_binary rf_crop nn_crop xgb_crop; do plot_test "$l"; done
echo "Done. Results and figures: $OUTPUT_DIR"
