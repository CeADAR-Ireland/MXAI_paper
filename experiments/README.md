# MXAI experiments

Scripts that produce the results in the paper:

1. **Benchmark**: latency and memory of MXAI's SHAP and LIME against dalex, alibi-explain and interpret.ml.
2. **Concurrency test**: throughput and latency of a deployed MXAI service under parallel requests.

Everything runs in Docker. You do not need to install Python packages.

```
Experiments/
├── data/                    datasets (see data/README.md)
├── models/                  trained models and train_models.py (see models/README.md)
├── output/                  results and figures appear here (created on first run)
└── src/
    ├── benchmark/           benchmark code, Dockerfile, experiments/*.sh
    └── concurrency/         load test, mock server, docker-compose.yml
```

All commands below are run from the `Experiments/` folder.

## Requirements

- Docker (Docker Desktop on Mac or Windows, Docker Engine on Linux), with Compose v2
- About 10 GB of free disk space and 8 GB of RAM for Docker
- Internet access for the first build (Python packages are downloaded)

## 1. Benchmark

### Run it

```bash
# 1. cd Experiments
# 2. Build the image (once; the first build takes 10-20 minutes)
docker build -t mxai-benchmark src/benchmark

# 3. Run an experiment
bash src/benchmark/experiments/classification.sh   # binary (loan) and 22-class (crop); RF, NN, XGBoost
bash src/benchmark/experiments/regression.sh       # regression (loan target); RF, NN, XGBoost
bash src/benchmark/experiments/scalability.sh      # linear model, background of 100 / 1000 / 6749 rows
```

Results and figures are written to `output/`:

| Script | Output folder |
|---|---|
| `classification.sh` | `output/sweep_100/` |
| `regression.sh` | `output/sweep_reg_100/` |
| `scalability.sh` | `output/scalability/` |

Each folder holds a results CSV (`results_*.csv`), the raw per-run timings (`results_*_raw.json`) and figures (`figures_*/`).

The experiments run many timed repeats and take a long time. For a long run, start it in the background:

```bash
nohup bash src/benchmark/experiments/classification.sh > classification.log 2>&1 &
tail -f classification.log
```

### Check that it worked

- `ls data/` must list `test_loan.csv` and `Crop_recommendation.csv`. The scripts stop with a "Missing ..." message if they do not.
- Lines such as `skipped: no wrapper for ('dalex', 'lime')` are **expected**. Not every tool supports every method (see "What is measured").
- Lines starting with `ERROR:` are not expected. If you see them, check the data files and the Docker memory setting.

### What is measured

| Method | What runs |
|---|---|
| `shap` | Each tool as shipped. MXAI uses an exact explainer where the model allows it (for example `TreeExplainer`), otherwise `KernelExplainer` with `nsamples=100`. |
| `lime` | Each tool as shipped. MXAI: `num_samples=1000`. interpret.ml: its default, 5,000. |
| `shap_kernel_matched` | MXAI forced to `KernelExplainer` with `nsamples = 2·n_features + 2048`, the budget alibi-explain and interpret.ml use by default. |
| `lime_matched` | MXAI LIME with `num_samples=5000`, matching interpret.ml. |

- **Tools:** MXAI, dalex 1.8.0, alibi-explain 0.9.6, interpret.ml 0.7.8. LIME exists only in MXAI and interpret.ml. "Matched" conditions exist only for MXAI.
- **Models:** random forest, XGBoost, neural network (scikit-learn `MLP`).
- **Tasks:** regression and binary classification (loan data, target `loan_status`); 22-class classification (crop data, target `label`).
- **Per condition:** background of 100 rows, one instance explained, one discarded warm-up call, then 100 timed repeats. The median latency is reported.
- **Memory:** peak increase in resident memory during one explanation, median of 5 repeats.
- **Isolation:** every (tool, method) pair runs in its own process, so libraries cannot affect each other's numbers.
- **Seed:** 42.

**Multi-class note.** dalex, alibi-explain and interpret.ml explain a single class (`P(class==1)` for classification, the predicted value for regression). On the 22-class task they cannot process the full output. MXAI explains all 22 classes in one call, so its multi-class latency covers a larger task.

### Run a single condition

```bash
docker run --rm \
  -v "$(pwd)/data:/app/data" -v "$(pwd)/output:/app/output" \
  mxai-benchmark \
  python3 run_benchmark.py \
    --data_csv /app/data/test_loan.csv --target_column loan_status \
    --model_type random_forest --task_type classification \
    --background_size 100 --methods shap lime \
    --n_timing_repeats 100 \
    --out /app/output/results.csv --raw_out /app/output/results_raw.json
```

Main options: `--model_type {random_forest,xgboost,neural_network,linear,logistic,svm}`, `--task_type {classification,regression}`, `--libraries`, `--methods`, `--drop_columns`, `--model_path`, `--condition_timeout`.

### Plots

The experiment scripts make the plots for you. To plot a single result:

```bash
docker run --rm -v "$(pwd)/output:/app/output" mxai-benchmark \
  python3 plotting/plot_summary.py --csv /app/output/results.csv --outdir /app/output/figures

docker run --rm -v "$(pwd)/output:/app/output" mxai-benchmark \
  python3 plotting/plot_raw_runs.py --raw_json /app/output/results_raw.json --outdir /app/output/figures_raw
```

### Files in `src/benchmark/`

| File | Purpose |
|---|---|
| `run_benchmark.py` | Main entry point. Runs every (tool, method) condition |
| `run_condition.py` | Runs one condition: builds data and model, times it, measures memory |
| `tools.py` | One explanation function per tool |
| `data_loader.py` | Loads a CSV and label-encodes categorical columns |
| `mxai_handlers/` | The MXAI SHAP and LIME code under test |
| `plotting/` | Figures |
| `experiments/*.sh` | The paper's experiments |
| `Dockerfile`, `requirements.txt` | Environment |

## 2. Concurrency test

The load test sends requests to an HTTP endpoint. At each concurrency level it keeps at most *C* requests in flight, sends a fixed number in total, and reports throughput, median / P95 / P99 latency and errors.

It measures the whole request path (HTTP, authentication, storage, explanation), so the result depends on the deployment. It applies to MXAI only; the other tools are libraries, not services.

### Try it in one command (no MXAI deployment needed)

A mock server stands in for the service (4 workers, 30 ms per request). Use this to confirm the tool works:

```bash
cd src/concurrency
docker compose up --build --abort-on-container-exit --exit-code-from test
docker compose down
```

Results are written to `src/concurrency/output/`: `concurrency_results.csv` and `figures/`.
Expected result: throughput rises with concurrency, then levels off near **4 workers ÷ 0.03 s ≈ 130 requests/s**, and latency grows after that.

### Test your own MXAI deployment

1. Start the platform (see `software/README.md`) and sign in once at http://localhost:5173.
2. Save the request body the frontend sends for a tabular SHAP explanation to `src/concurrency/payloads/request_body.json`. In the browser, open DevTools, go to Network, create an explanation, and copy the request body.
3. Get an access token (demo account of the bundled Keycloak):

```bash
curl -s -d "client_id=mxai-client" -d "username=demo" -d "password=demo" \
     -d "grant_type=password" \
     http://localhost:8080/realms/xai-realm/protocol/openid-connect/token
```
Copy the `access_token` value from the response.

4. Run the test:

```bash
cd src/concurrency
docker run --rm --add-host=host.docker.internal:host-gateway \
  -v "$(pwd)/payloads:/app/payloads" -v "$(pwd)/output:/app/output" \
  mxai-concurrency \
  python3 concurrency_test.py \
    --url http://host.docker.internal:5001/api/xai/explain \
    --payload_file /app/payloads/request_body.json \
    --header "Authorization: Bearer <access_token>" \
    --concurrency 1 5 10 25 50 100 \
    --requests_per_level 50 \
    --out /app/output/concurrency_results.csv

docker run --rm -v "$(pwd)/output:/app/output" mxai-concurrency \
  python3 plot_concurrency.py --csv /app/output/concurrency_results.csv --outdir /app/output/figures
```

The image `mxai-concurrency` is built by the compose command above, or with `docker build -t mxai-concurrency src/concurrency`.

Notes:
- The `data_path` and `model_path` in the request body must point to files that exist in your object storage (use the sample model and dataset).
- Tokens expire after a few minutes. Get a new one if you see `401` errors.
- Test against a service on a stable connection. Network drops between client and server appear as connection errors.
- The `--header` option can be repeated.

### Output columns

`concurrency, total_requests, successful, failed, error_rate_pct, wall_time_s, throughput_rps, latency_median_ms, latency_p95_ms, latency_p99_ms, latency_max_ms, error_breakdown`

## 3. Troubleshooting

| Problem | Fix |
|---|---|
| `FileNotFoundError: /app/data/...csv` | The CSVs are not in `Experiments/data/`. Add them, then re-run from `Experiments/`. |
| `Missing .../test_loan.csv` | Same as above. |
| No `output/` folder | It is created on the first successful run, inside `Experiments/`. |
| Build fails with `Failed to resolve files.pythonhosted.org` or `incomplete-download` | Network problem. Re-run the build; downloads are cached. Check your connection or VPN. |
| `Bad response from Docker engine` | Restart Docker Desktop and raise its memory in Settings, Resources. |
| `the raw JSON has no conditions in it` | Every condition failed or was skipped. Read the `ERROR:` lines above it. |
| Concurrency test: `Payload file not found` | Create `payloads/request_body.json` (see "Test your own MXAI deployment"). |
| Concurrency test: `401` | The token expired. Get a new one. |

## 4. Limitations

- The benchmark measures one explanation of one instance on one machine, with a 100-row background (except the scalability run). It measures speed and memory, not explanation quality.
- It excludes platform overhead (HTTP, authentication, storage). The concurrency test covers the platform, for MXAI only.
- alibi-explain 0.9.6 fails on multi-column output with the pinned `shap` version, so the other tools explain one class.
- Absolute timings depend on hardware. Re-run on your own machine before comparing.

## 5. License and citation

The MXAI handlers in `src/benchmark/mxai_handlers/` are part of the MXAI platform, released under the same license as the rest of this repository. See the top-level `LICENSE` and the citation in the top-level `README.md`.