# Datasets

| File | Rows | Features | Target | Task | Included |
|---|---|---|---|---|---|
| `Crop_recommendation.csv` | 2,200 | 7 numeric | `label` (22 crops) | multiclass classification | yes |
| `test_loan.csv` | 6,750 | 13 (5 categorical) | `loan_status` | binary classification; also run as regression | yes |

## Crop_recommendation.csv

Columns: `N, P, K` (soil nutrients), `temperature`, `humidity`, `ph`, `rainfall`, and the target
`label` with 22 crop classes. No missing values. This is the public "Crop Recommendation"
dataset.

## test_loan.csv

Columns: `person_age, person_gender, person_education, person_income, person_emp_exp,
person_home_ownership, loan_amnt, loan_intent, loan_int_rate, loan_percent_income,
cb_person_cred_hist_length, credit_score, previous_loan_defaults_on_file` and the target
`loan_status` (0 = 5,250 rows, 1 = 1,500 rows). The five categorical columns are `person_gender,
person_education, person_home_ownership, loan_intent, previous_loan_defaults_on_file`. No
missing values. The rows are a subset of the "Loan Approval Classification Dataset" (synthetic
data for binary loan-approval classification).

## Sources

- Crop Recommendation Dataset: <https://www.kaggle.com/datasets/atharvaingle/crop-recommendation-dataset>
- Loan Approval Classification Dataset: <https://www.kaggle.com/datasets/taweilo/loan-approval-classification-data>

Check each Kaggle page for its current license and citation text before redistributing.

## How the benchmark uses them

`benchmark/src/data_loader.py` drops rows with missing values, label-encodes categorical columns and
the target, and converts everything to float64. The last row is the explained instance; the
background set is 100 rows sampled from the remaining rows (seed 42).
