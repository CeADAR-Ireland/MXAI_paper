#!/bin/bash
# Background-size scalability (Linear Regression, SHAP + LIME).
# Background rows: 100, 1000 and 6749 (all rows of test_loan.csv except the explained one).
# Outside the main benchmark; it isolates exact (LinearExplainer) routing in MXAI vs.
# KernelExplainer-based tools.
#
# The Linear Regression model is built from the CSV on the first run
# (benchmark/make_linear_bundle.py): the 13 loan columns are one-hot encoded
# (first level dropped) to 22 model features. It is saved to data/linear_regression_loan.pkl
# and reused afterwards. To use your own bundle, set BUNDLE to a file name in data/.
# Requires the image: docker build -t mxai-benchmark benchmark/
set -e

BUNDLE="${BUNDLE:-linear_regression_loan.pkl}"
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
DATA_DIR="$ROOT/data"
OUTPUT_DIR="$ROOT/output/scalability"
mkdir -p "$OUTPUT_DIR"

if [ ! -f "$DATA_DIR/$BUNDLE" ]; then
    echo "=== building $BUNDLE from test_loan.csv ==="
    docker run --rm -v "$DATA_DIR:/app/data" mxai-benchmark \
        python3 make_linear_bundle.py \
            --data_csv /app/data/test_loan.csv \
            --out "/app/data/$BUNDLE"
fi

for bg in 100 1000 6749; do
    echo "=== background_size=$bg ==="
    docker run --rm \
        -v "$DATA_DIR:/app/data" -v "$OUTPUT_DIR:/app/output" \
        mxai-benchmark \
        python3 run_benchmark.py \
            --data_csv /app/data/test_loan.csv \
            --model_path "/app/data/$BUNDLE" \
            --background_size "$bg" \
            --methods shap lime \
            --n_timing_repeats 15 \
            --out "/app/output/results_linear_bg${bg}.csv" \
            --raw_out "/app/output/results_linear_bg${bg}_raw.json"
done
echo "Done. Results: $OUTPUT_DIR"
