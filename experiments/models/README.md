# Models

**These files are optional.** The benchmark trains its models itself on every run
(`benchmark/run_condition.py`, seed 42, trained on all rows of the dataset), so you do not need
anything in this folder to reproduce the experiments. It holds saved copies of those models so they
can be inspected or reused, and a script to regenerate them. The saved files are pickles and only
load with the pinned scikit-learn and XGBoost versions.

| File | Model | Dataset | Task |
|---|---|---|---|
| `random_forest_crop_cls.joblib` | `RandomForestClassifier(n_estimators=100)` | Crop | 22-class |
| `xgboost_crop_cls.joblib` | `XGBClassifier` (defaults) | Crop | 22-class |
| `neural_network_crop_cls.joblib` | `MLPClassifier(max_iter=500)` | Crop | 22-class |
| `random_forest_loan_cls.joblib` | `RandomForestClassifier(n_estimators=100)` | Loan | binary |
| `xgboost_loan_cls.joblib` | `XGBClassifier` (defaults) | Loan | binary |
| `neural_network_loan_cls.joblib` | `MLPClassifier(max_iter=500)` | Loan | binary |
| `random_forest_loan_reg.joblib` | `RandomForestRegressor(n_estimators=100)` | Loan | regression on `loan_status` |
| `xgboost_loan_reg.joblib` | `XGBRegressor` (defaults) | Loan | regression on `loan_status` |
| `neural_network_loan_reg.joblib` | `MLPRegressor(max_iter=500)` | Loan | regression on `loan_status` |

`manifest.json` lists each model's class, parameters, features, row count and the library
versions used. The saved files were produced with scikit-learn 1.8.0 and XGBoost 3.4.1; load
them with the same versions (`benchmark/requirements.txt`).

To regenerate all models from the datasets:

```bash
pip install -r benchmark/requirements.txt
python3 models/train_models.py --data_dir data --out_dir models
```

Use a saved model in the benchmark with `--model_path` (the CSV must be the one it was trained on):

```bash
python3 benchmark/run_benchmark.py \
    --data_csv data/Crop_recommendation.csv --target_column label \
    --model_type random_forest --task_type classification \
    --model_path models/random_forest_crop_cls.joblib \
    --out results.csv --raw_out results_raw.json
```

Joblib files are Python pickles: load only files you trust.
