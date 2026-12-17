"""LIME Tabular Explainer
======================

Generates LIME explanations for tabular models (regression & classification).

Supports three focus modes:
  • focus.type = 'latest'        → explain last row in CSV
  • focus.type = 'index'         → explain specific row by position
  • focus.type = 'class_summary' → explain all classes (why approved / why rejected)

Supports two bundle formats:
  • New contract  — preprocessor (ColumnTransformer) + metadata.task_type
  • Legacy format — scaler + label_encoders (backward-compat)

Handler signature (registered in app.py):
    run_lime_tabular(request_data: dict) -> dict

Author: Vicky Kumar
Project: CeADAR — Project Cyclops (MXAI)
"""

import json
import logging
import os
import traceback

import matplotlib
import numpy as np
import pandas as pd

matplotlib.use('Agg')
import matplotlib.pyplot as plt  # noqa: E402  (must follow matplotlib.use)

logger = logging.getLogger(__name__)


# ── LIME import ───────────────────────────────────────────────────────────────
try:
    from lime import lime_tabular
    LIME_AVAILABLE = True
except ImportError:
    LIME_AVAILABLE = False
    logger.warning("⚠️  LIME not installed. Run: pip install lime")


# ─────────────────────────────────────────────────────────────────────────────
# MAIN HANDLER
# ─────────────────────────────────────────────────────────────────────────────

def run_lime_tabular(request_data: dict) -> dict:
    """Entry point registered in app.py.

    focus modes:
        { type: 'latest' }              → explain last row
        { type: 'index', value: 42 }    → explain row at position 42
        { type: 'class_summary' }       → explain all classes grouped by target value
    """
    if not LIME_AVAILABLE:
        raise ImportError("LIME is not installed. Run: pip install lime")

    explanation_id = request_data.get('explanation_id', 'unknown')
    model_path     = request_data['model_path']
    data_path      = request_data['data_path']
    output_dir     = request_data['output_dir']
    focus          = request_data.get('focus', {})
    focus_type     = focus.get('type', 'latest')

    # explanation_id arrives as "{parent}_{method}" e.g. "XAI-041_lime" — app.py
    # depends on this exact suffix for routing/DB lookup, so explanation_id
    # itself must stay untouched everywhere except filenames. file_base_id is
    # the stripped version used ONLY when building output filenames, so we
    # don't end up with "..._lime_lime_bar.png".
    file_base_id = explanation_id.removesuffix('_lime')

    logger.info(f"🍋 LIME Tabular | {explanation_id} | mode: {focus_type}")
    os.makedirs(output_dir, exist_ok=True)

    # ── 1. Load model bundle ──────────────────────────────────────────────────
    from core.model_loader import ModelBundle, load_model
    bundle = load_model(model_path)

    if not isinstance(bundle, ModelBundle):
        raise TypeError(f"Expected ModelBundle, got {type(bundle)}")

    model        = bundle.model
    metadata     = bundle.metadata or {}
    task_type    = metadata.get('task_type', 'classification')
    model_class  = metadata.get('model_class') or type(model).__name__
    class_labels = metadata.get('class_labels')

    logger.info(f"   task_type   : {task_type}")
    logger.info(f"   model_class : {model_class}")

    # ── 2. Load dataset ───────────────────────────────────────────────────────
    df         = pd.read_csv(data_path)
    target_col = metadata.get('target_column') or bundle.target_column

    df_with_target = df.copy()

    if target_col and target_col in df.columns:
        df = df.drop(columns=[target_col])

    drop_cols = metadata.get('drop_columns', [])
    if drop_cols:
        df = df.drop(columns=[c for c in drop_cols if c in df.columns])

    df             = df.dropna()
    df_with_target = df_with_target.loc[df.index]

    # ── 3. Route to correct mode ──────────────────────────────────────────────
    if focus_type == 'class_summary':
        return _run_class_summary(
            model, model_class, task_type, class_labels,
            bundle, df, df_with_target, target_col,
            output_dir, explanation_id, file_base_id
        )

    # ── Row-level mode (latest or index) ──────────────────────────────────────
    focus_value = focus.get('value', None)
    idx = int(focus_value) if focus_type == 'index' and focus_value is not None else len(df) - 1
    idx = max(0, min(idx, len(df) - 1))

    instance_raw = df.iloc[[idx]]
    logger.info(f"   Explaining row index: {idx}")

    # ── 4. Preprocess ─────────────────────────────────────────────────────────
    X_instance, X_background, feature_names, cat_indices = \
        _preprocess(bundle, instance_raw, df, idx)
    logger.info(f"   Feature count: {X_instance.shape[1]}")

    # ── 5. Build LIME explainer ───────────────────────────────────────────────
    lime_mode = 'classification' if task_type == 'classification' else 'regression'

    explainer = lime_tabular.LimeTabularExplainer(
        training_data        = X_background,
        feature_names        = feature_names,
        class_names          = class_labels if class_labels else None,
        categorical_features = cat_indices,
        mode                 = lime_mode,
        random_state         = 42,
    )

    # ── 6. Predict function ───────────────────────────────────────────────────
    predict_fn = _get_predict_fn(model, task_type)

    # ── 7. Run LIME ───────────────────────────────────────────────────────────
    lime_exp = explainer.explain_instance(
        data_row   = X_instance[0],
        predict_fn = predict_fn,
        num_features = min(15, len(feature_names)),
        num_samples  = 1000,
    )

    # ── 8. Plots ──────────────────────────────────────────────────────────────
    saved_files = []
    bar_path = _plot_lime_bar(lime_exp, task_type, class_labels, output_dir, file_base_id)
    if bar_path:
        saved_files.append(bar_path)

    # ── 9. Build output ───────────────────────────────────────────────────────
    lime_explanation = _extract_lime_weights(lime_exp, task_type)
    summary          = _build_summary(lime_explanation, task_type, model_class, idx)
    prediction_info  = _build_prediction_info(
        model, task_type, X_instance,
        df_raw=df_with_target, instance_idx=idx,
        target_col=target_col, class_labels=class_labels,
        metadata=metadata
    )

    logger.info(f"✅ LIME Tabular (row) complete | {len(saved_files)} files")

    result = {
        'visualizations':      saved_files,
        'summary':             summary,
        'lime_explanation':    lime_explanation,
        'task_type':           task_type,
        'model_class':         model_class,
        'explained_row_index': idx,
        'prediction_info':     prediction_info,
    }

    # Save generic.json alongside PNG files
    generic_path = _save_generic_json(
        output_dir=output_dir,
        explanation_id=explanation_id,
        file_base_id=file_base_id,
        focus_type=focus_type,
        task_type=task_type,
        model_class=model_class,
        target_col=target_col,
        visualizations=saved_files,
        prediction_info=prediction_info,
        lime_explanation=lime_explanation,
        summary=summary,
        explained_row_index=idx,
        total_rows=len(df),
    )
    if generic_path:
        result['visualizations'].append(generic_path)

    return result


# ─────────────────────────────────────────────────────────────────────────────
# CLASS SUMMARY MODE
# ─────────────────────────────────────────────────────────────────────────────

def _run_class_summary(model, model_class, task_type, class_labels,
                        bundle, df, df_with_target, target_col,
                        output_dir, explanation_id, file_base_id) -> dict:
    """For each unique class in target_col:
      - Sample up to 200 rows belonging to that class
      - Run LIME on each sampled row
      - Average weights per feature condition across all rows
    Returns one bar chart per class + combined comparison chart.
    """
    if task_type != 'classification':
        raise ValueError("class_summary mode only supports classification models")

    if not target_col or target_col not in df_with_target.columns:
        raise ValueError(
            f"target_column '{target_col}' not found in dataset. "
            "class_summary requires the target column to be present in the CSV."
        )

    logger.info(f"   Running class_summary on target: {target_col}")

    unique_classes = sorted(df_with_target[target_col].dropna().unique().tolist())
    logger.info(f"   Classes found: {unique_classes}")

    # Build LIME explainer once using background from full dataset
    _, X_background, feature_names, cat_indices = _preprocess(bundle, df.iloc[[0]], df, 0)

    lime_explainer = lime_tabular.LimeTabularExplainer(
        training_data        = X_background,
        feature_names        = feature_names,
        class_names          = class_labels if class_labels else None,
        categorical_features = cat_indices,
        mode                 = 'classification',
        random_state         = 42,
    )

    predict_fn = _get_predict_fn(model, task_type)

    class_explanations       = {}
    all_class_mean_weights   = {}   # feature_name → mean weight per class

    for class_val in unique_classes:
        label = _get_class_label(class_val, class_labels)
        logger.info(f"   Processing class {class_val} ({label})...")

        class_mask = df_with_target[target_col] == class_val
        class_df   = df[class_mask].dropna()

        if len(class_df) == 0:
            logger.warning(f"   No rows for class {class_val}, skipping")
            continue

        # Sample up to 50 rows (LIME is slower than SHAP per row)
        sample_size = min(50, len(class_df))
        sample_df   = class_df.sample(sample_size, random_state=42)
        logger.info(f"   Sampled {sample_size}/{len(class_df)} rows")

        # Preprocess sample
        if bundle.encoder is not None:
            X_sample = bundle.encoder.transform(sample_df).astype(np.float64)
        else:
            X_sample = _preprocess_legacy(bundle, sample_df, feature_names)

        # Run LIME on each row — collect weights per feature
        feature_weight_accumulator = {}   # feature_name → list of weights

        for i in range(len(X_sample)):
            try:
                lime_exp = lime_explainer.explain_instance(
                    data_row     = X_sample[i],
                    predict_fn   = predict_fn,
                    num_features = min(15, len(feature_names)),
                    num_samples  = 500,   # fewer samples for speed
                )
                # Get weights for positive class
                label_idx = 1 if lime_exp.available_labels() and 1 in lime_exp.available_labels() \
                            else lime_exp.available_labels()[0]
                for feat_cond, weight in lime_exp.as_list(label=label_idx):
                    # Extract base feature name from condition string
                    feat_name = _extract_feature_name(feat_cond, feature_names)
                    if feat_name not in feature_weight_accumulator:
                        feature_weight_accumulator[feat_name] = []
                    feature_weight_accumulator[feat_name].append(weight)
            except Exception as e:
                logger.warning(f"   LIME failed on row {i}: {e}")
                continue

        if not feature_weight_accumulator:
            logger.warning(f"   No weights collected for class {class_val}")
            continue

        # Average weights per feature
        mean_weights = {
            feat: float(np.mean(weights))
            for feat, weights in feature_weight_accumulator.items()
        }
        all_class_mean_weights[class_val] = mean_weights

        sorted_features = sorted(mean_weights.items(), key=lambda x: abs(x[1]), reverse=True)

        top_positive = [
            {'feature': f, 'mean_weight': round(w, 6)}
            for f, w in sorted_features if w > 0
        ][:5]
        top_negative = [
            {'feature': f, 'mean_weight': round(w, 6)}
            for f, w in sorted_features if w < 0
        ][:5]
        all_features = [
            {'feature': f, 'mean_weight': round(w, 6)}
            for f, w in sorted_features
        ]

        class_explanations[str(class_val)] = {
            'label':                 label,
            'class_value':           int(class_val),
            'sample_count':          sample_size,
            'total_count':           int(class_mask.sum()),
            'top_positive_features': top_positive,
            'top_negative_features': top_negative,
            'all_features':          all_features,
            'summary':               _build_class_summary_text(label, top_positive, top_negative)
        }

    # ── Plots ─────────────────────────────────────────────────────────────────
    saved_files = []

    comparison_path = _plot_class_comparison(
        all_class_mean_weights, class_labels, output_dir, file_base_id
    )
    if comparison_path:
        saved_files.append(comparison_path)

    for class_val, mean_weights in all_class_mean_weights.items():
        label = _get_class_label(class_val, class_labels)
        per_class_path = _plot_class_bar(
            mean_weights, label, output_dir, file_base_id, class_val
        )
        if per_class_path:
            saved_files.append(per_class_path)

    logger.info(f"✅ LIME class_summary complete | {len(unique_classes)} classes | {len(saved_files)} files")

    class_result = {
        'visualizations':     saved_files,
        'task_type':          'classification',
        'model_class':        model_class,
        'focus_type':         'class_summary',
        'target_column':      target_col,
        'classes_explained':  list(class_explanations.keys()),
        'class_explanations': class_explanations,
        'summary': {
            'xai_method':     'lime',
            'focus_type':     'class_summary',
            'target_column':  target_col,
            'n_classes':      len(class_explanations),
            'impact_summary': (
                f"Class-level LIME explanation for '{target_col}'. "
                f"Analysed {len(unique_classes)} classes across the dataset."
            )
        }
    }

    # Save generic.json
    generic_path = _save_generic_json(
        output_dir=output_dir,
        explanation_id=explanation_id,
        file_base_id=file_base_id,
        focus_type='class_summary',
        task_type=task_type,
        model_class=model_class,
        target_col=target_col,
        visualizations=saved_files,
        class_explanations=class_explanations,
    )
    if generic_path:
        class_result['visualizations'].append(generic_path)

    return class_result


def _get_predict_fn(model, task_type: str):
    """Return the right prediction function for LIME."""
    if task_type == 'classification' and hasattr(model, 'predict_proba'):
        return model.predict_proba
    elif task_type == 'classification':
        def predict_fn(X):
            preds     = model.predict(X)
            n_classes = len(np.unique(preds))
            proba     = np.zeros((len(preds), n_classes))
            for i, p in enumerate(preds):
                proba[i, int(p)] = 1.0
            return proba
        return predict_fn
    else:
        return model.predict


def _get_class_label(class_val, class_labels) -> str:
    if class_labels and int(class_val) < len(class_labels):
        return class_labels[int(class_val)]
    return f"Class {class_val}"


def _build_class_summary_text(label, top_positive, top_negative) -> str:
    pos_str = ', '.join(f['feature'] for f in top_positive[:3]) or 'none'
    neg_str = ', '.join(f['feature'] for f in top_negative[:3]) or 'none'
    return (
        f"For {label}: features supporting this outcome: {pos_str}. "
        f"Features opposing: {neg_str}."
    )


def _extract_feature_name(condition: str, feature_names: list) -> str:
    """Extract the base feature name from a LIME condition string.
    e.g. 'loan_percent_income > 0.23' → 'loan_percent_income'
         'previous_loan_defaults_on_file_Yes=0' → 'previous_loan_defaults_on_file_Yes'
    """
    for feat in sorted(feature_names, key=len, reverse=True):
        if condition.startswith(feat):
            return feat
    # Fallback: return everything before first operator
    for op in [' <= ', ' > ', ' < ', ' >= ', '=']:
        if op in condition:
            return condition.split(op)[0].strip()
    return condition


def _preprocess_legacy(bundle, df_sample: pd.DataFrame, feature_names: list) -> np.ndarray:
    df_enc = df_sample.copy()
    for col, le in (bundle.label_encoders or {}).items():
        if col in df_enc.columns:
            s = df_enc[col].astype(str)
            df_enc[col] = s.where(s.isin(le.classes_), le.classes_[0])
            df_enc[col] = le.transform(df_enc[col])
    num_cols = bundle.numerical_columns or []
    if bundle.scaler and num_cols:
        df_enc[num_cols] = bundle.scaler.transform(df_enc[num_cols])
    return df_enc[feature_names].values.astype(np.float64)


# ─────────────────────────────────────────────────────────────────────────────
# CLASS SUMMARY PLOTS
# ─────────────────────────────────────────────────────────────────────────────

def _plot_class_bar(mean_weights: dict, label: str,
                     output_dir: str, file_base_id: str, class_val) -> str:
    try:
        sorted_items = sorted(mean_weights.items(), key=lambda x: abs(x[1]), reverse=True)
        n            = min(15, len(sorted_items))
        features     = [f for f, _ in sorted_items[:n]]
        values       = [w for _, w in sorted_items[:n]]
        colors       = ['#2563eb' if v > 0 else '#dc2626' for v in values]

        _, ax = plt.subplots(figsize=(10, max(5, n * 0.45)))
        ax.barh(range(n), values[::-1], color=colors[::-1], height=0.65)
        ax.set_yticks(range(n))
        ax.set_yticklabels(features[::-1], fontsize=10)
        ax.axvline(0, color='#1e293b', linewidth=0.8, linestyle='--')
        ax.set_xlabel('Mean LIME Weight', fontsize=11)
        ax.set_title(f"LIME Class Explanation — {label}", fontsize=13, pad=10)
        ax.grid(axis='x', linestyle='--', alpha=0.4)
        plt.tight_layout()

        out_path = os.path.join(
            output_dir,
            f"{file_base_id}_lime_class_{class_val}_{label.replace(' ', '_')}.png"
        )
        plt.savefig(out_path, dpi=150, bbox_inches='tight')
        plt.close()
        logger.info(f"   💾 Saved LIME class bar ({label}): {out_path}")
        return out_path
    except Exception as e:
        logger.error(f"❌ LIME class bar failed: {e}\n{traceback.format_exc()}")
        return None


def _plot_class_comparison(all_class_mean_weights: dict, class_labels,
                             output_dir: str, file_base_id: str) -> str:
    try:
        class_vals = sorted(all_class_mean_weights.keys())
        labels     = [_get_class_label(c, class_labels) for c in class_vals]

        # Top 10 features by combined absolute weight across all classes
        all_features = set()
        for mw in all_class_mean_weights.values():
            all_features.update(mw.keys())

        feature_importance = {
            feat: sum(abs(all_class_mean_weights[c].get(feat, 0)) for c in class_vals)
            for feat in all_features
        }
        top_features = sorted(feature_importance, key=feature_importance.get, reverse=True)[:10]

        n_feat    = len(top_features)
        n_classes = len(class_vals)
        x         = np.arange(n_feat)
        width     = 0.8 / n_classes
        colors    = ['#2563eb', '#16a34a', '#dc2626', '#f59e0b']

        _, ax = plt.subplots(figsize=(12, 6))
        for i, (class_val, label) in enumerate(zip(class_vals, labels)):
            vals   = [all_class_mean_weights[class_val].get(f, 0) for f in top_features]
            offset = (i - n_classes / 2 + 0.5) * width
            ax.bar(x + offset, vals, width, label=label,
                   color=colors[i % len(colors)], alpha=0.85)

        ax.set_xticks(x)
        ax.set_xticklabels(top_features, rotation=30, ha='right', fontsize=9)
        ax.axhline(0, color='#1e293b', linewidth=0.8, linestyle='--')
        ax.set_ylabel('Mean LIME Weight', fontsize=11)
        ax.set_title('LIME Class Comparison — Feature Impact by Class', fontsize=13, pad=10)
        ax.legend(fontsize=10)
        ax.grid(axis='y', linestyle='--', alpha=0.4)
        plt.tight_layout()

        out_path = os.path.join(output_dir, f"{file_base_id}_lime_class_comparison.png")
        plt.savefig(out_path, dpi=150, bbox_inches='tight')
        plt.close()
        logger.info(f"   💾 Saved LIME comparison: {out_path}")
        return out_path
    except Exception as e:
        logger.error(f"❌ LIME comparison plot failed: {e}\n{traceback.format_exc()}")
        return None


# ─────────────────────────────────────────────────────────────────────────────
# PREPROCESSING HELPER
# ─────────────────────────────────────────────────────────────────────────────

def _preprocess(bundle, instance_raw: pd.DataFrame, full_df: pd.DataFrame, instance_idx: int):
    if bundle.encoder is not None:
        preprocessor  = bundle.encoder
        metadata      = bundle.metadata or {}
        feature_names = metadata.get('feature_names') or bundle.feature_names or []

        X_instance   = preprocessor.transform(instance_raw).astype(np.float64)

        bg_raw = metadata.get('background_data')
        if bg_raw is not None and isinstance(bg_raw, np.ndarray):
            X_background = bg_raw.astype(np.float64)
        else:
            other        = full_df.drop(index=full_df.index[instance_idx], errors='ignore')
            sample       = other.sample(min(100, len(other)), random_state=42)
            X_background = preprocessor.transform(sample).astype(np.float64)

        if not feature_names:
            try:
                raw_names     = preprocessor.get_feature_names_out().tolist()
                feature_names = [n.replace('num__', '').replace('cat__', '') for n in raw_names]
            except Exception:
                feature_names = [f"feature_{i}" for i in range(X_instance.shape[1])]

        cat_indices = [
            i for i, name in enumerate(feature_names)
            if len(np.unique(X_background[:, i])) <= 2
        ]

        return X_instance, X_background, feature_names, cat_indices

    # ── Legacy ────────────────────────────────────────────────────────────────
    logger.warning("⚠️  Bundle uses legacy format.")
    df_enc        = full_df.copy()
    inst_enc      = instance_raw.copy()
    cat_cols      = bundle.categorical_columns or []
    num_cols      = bundle.numerical_columns or []
    label_encoders = bundle.label_encoders or {}
    scaler        = bundle.scaler
    feature_names = bundle.feature_names or list(df_enc.columns)

    for col, le in label_encoders.items():
        if col in df_enc.columns:
            s_all  = df_enc[col].astype(str)
            s_inst = inst_enc[col].astype(str)
            df_enc[col]   = s_all.where(s_all.isin(le.classes_), le.classes_[0])
            df_enc[col]   = le.transform(df_enc[col])
            inst_enc[col] = s_inst.where(s_inst.isin(le.classes_), le.classes_[0])
            inst_enc[col] = le.transform(inst_enc[col])

    if scaler and num_cols:
        df_enc[num_cols]   = scaler.transform(df_enc[num_cols])
        inst_enc[num_cols] = scaler.transform(inst_enc[num_cols])

    X_all        = df_enc[feature_names].values.astype(np.float64)
    X_instance   = inst_enc[feature_names].values.astype(np.float64)
    bg_indices   = [i for i in range(len(X_all)) if i != instance_idx]
    bg_sample    = np.random.choice(bg_indices, min(100, len(bg_indices)), replace=False)
    X_background = X_all[bg_sample]
    cat_indices  = [feature_names.index(c) for c in cat_cols if c in feature_names]

    return X_instance, X_background, feature_names, cat_indices


# ─────────────────────────────────────────────────────────────────────────────
# ROW-LEVEL PLOT
# ─────────────────────────────────────────────────────────────────────────────

def _plot_lime_bar(lime_exp, task_type: str, class_labels,
                   output_dir: str, file_base_id: str) -> str:
    try:
        if task_type == 'classification':
            label = 1 if lime_exp.available_labels() and 1 in lime_exp.available_labels() \
                    else lime_exp.available_labels()[0]
            weights    = lime_exp.as_list(label=label)
            class_name = (class_labels[label] if class_labels and label < len(class_labels)
                          else f"Class {label}")
            title = f"LIME Explanation — {class_name}"
        else:
            weights = lime_exp.as_list()
            title   = "LIME Explanation — Regression"

        if not weights:
            return None

        features, values = zip(*weights)
        n      = len(features)
        colors = ['#2563eb' if v > 0 else '#dc2626' for v in values]

        _, ax = plt.subplots(figsize=(10, max(4, n * 0.45)))
        ax.barh(range(n), values, color=colors, edgecolor='white', height=0.65)
        ax.set_yticks(range(n))
        ax.set_yticklabels(features, fontsize=10)
        ax.axvline(0, color='#1e293b', linewidth=0.8, linestyle='--')
        ax.set_xlabel('LIME Weight', fontsize=11)
        ax.set_title(title, fontsize=13, pad=10)
        ax.grid(axis='x', linestyle='--', alpha=0.4)

        from matplotlib.patches import Patch
        ax.legend(handles=[
            Patch(facecolor='#2563eb', label='Pushes toward prediction'),
            Patch(facecolor='#dc2626', label='Pushes away from prediction'),
        ], loc='lower right', fontsize=9)

        plt.tight_layout()
        out_path = os.path.join(output_dir, f"{file_base_id}_lime_bar.png")
        plt.savefig(out_path, dpi=150, bbox_inches='tight')
        plt.close()
        logger.info(f"   💾 Saved LIME bar: {out_path}")
        return out_path
    except Exception as e:
        logger.error(f"❌ LIME bar failed: {e}\n{traceback.format_exc()}")
        return None


# ─────────────────────────────────────────────────────────────────────────────
# PREDICTION INFO HELPER
# ─────────────────────────────────────────────────────────────────────────────

def _build_prediction_info(model, task_type: str, X_instance: np.ndarray,
                             df_raw: pd.DataFrame, instance_idx: int,
                             target_col: str, class_labels, metadata) -> dict:
    info     = {}
    raw_pred = model.predict(X_instance)

    if task_type == 'regression':
        info['predicted_value']  = round(float(raw_pred[0]), 4)
        info['prediction_proba'] = None
    else:
        class_offset = (metadata or {}).get('class_offset', 0)
        info['predicted_value'] = int(raw_pred[0]) + class_offset
        if hasattr(model, 'predict_proba'):
            proba = model.predict_proba(X_instance)[0]
            info['prediction_proba'] = {
                'values':         [round(float(p), 4) for p in proba],
                'positive_class': round(float(proba[1]), 4) if len(proba) > 1 else round(float(proba[0]), 4),
                'negative_class': round(float(proba[0]), 4) if len(proba) > 1 else None,
                'class_labels':   class_labels or [f"Class {i}" for i in range(len(proba))]
            }
        else:
            info['prediction_proba'] = None

    if target_col and target_col in df_raw.columns:
        raw_actual           = df_raw.iloc[instance_idx][target_col]
        info['actual_value'] = int(raw_actual) if task_type == 'classification' \
                               else round(float(raw_actual), 4)
    else:
        info['actual_value'] = None

    feature_row = df_raw.iloc[instance_idx].drop(
        labels=[target_col] if target_col and target_col in df_raw.columns else [],
        errors='ignore'
    )
    info['feature_details'] = {
        col: (val.item() if hasattr(val, 'item') else val)
        for col, val in feature_row.items()
    }
    info['total_rows'] = len(df_raw)
    return info


# ─────────────────────────────────────────────────────────────────────────────
# OUTPUT HELPERS
# ─────────────────────────────────────────────────────────────────────────────

def _extract_lime_weights(lime_exp, task_type: str) -> list:
    if task_type == 'classification':
        label   = 1 if lime_exp.available_labels() and 1 in lime_exp.available_labels() \
                  else lime_exp.available_labels()[0]
        weights = lime_exp.as_list(label=label)
    else:
        weights = lime_exp.as_list()
    return [
        {'feature_condition': cond, 'weight': round(w, 6)}
        for cond, w in sorted(weights, key=lambda x: abs(x[1]), reverse=True)
    ]


def _build_summary(lime_explanation: list, task_type: str,
                    model_class: str, row_idx: int) -> dict:
    positive   = [e for e in lime_explanation if e['weight'] > 0][:3]
    negative   = [e for e in lime_explanation if e['weight'] < 0][:3]
    pos_str    = ', '.join(e['feature_condition'] for e in positive) or 'none'
    neg_str    = ', '.join(e['feature_condition'] for e in negative) or 'none'
    impact_str = (
        f"Conditions supporting prediction: {pos_str}. "
        f"Conditions opposing prediction: {neg_str}."
    ) if task_type == 'classification' else (
        f"Features increasing predicted value: {pos_str}. "
        f"Features decreasing predicted value: {neg_str}."
    )
    return {
        'explained_row':  row_idx,
        'task_type':      task_type,
        'model_class':    model_class,
        'top_positive':   [e['feature_condition'] for e in positive],
        'top_negative':   [e['feature_condition'] for e in negative],
        'impact_summary': impact_str,
        'n_features':     len(lime_explanation),
        'xai_method':     'lime',
    }


# ─────────────────────────────────────────────────────────────────────────────
# GENERIC JSON — user-facing summary saved alongside PNG files
# ─────────────────────────────────────────────────────────────────────────────

def _save_generic_json(output_dir: str, explanation_id: str, file_base_id: str, focus_type: str,
                        task_type: str, model_class: str, target_col: str,
                        visualizations: list,
                        prediction_info=None,
                        lime_explanation=None,
                        summary=None,
                        explained_row_index=None,
                        total_rows=None,
                        class_explanations=None) -> str:
    """Saves generic.json to output_dir.
    Contains all user-facing information in a clean structure for the frontend.
    Works for both row-level and class_summary modes.

    Note: `explanation_id` here is the REAL id (with the _lime suffix intact) —
    it's what Node/the frontend uses to match this record back to the DB.
    `file_base_id` is only used to strip the redundant prefix off filenames
    when building the display keys under "visualizations".
    """
    generic = {
        "explanation_id": explanation_id,
        "xai_method":     "lime",
        "data_type":      "tabular",
        "focus_type":     focus_type,

        "model": {
            "class":         model_class,
            "task_type":     task_type,
            "target_column": target_col
        },

        "visualizations": {
            os.path.basename(p).replace(file_base_id + "_", "").replace(".png", "").replace(".json", ""): p
            for p in (visualizations or [])
            if not p.endswith('.json')   # exclude generic.json itself
        }
    }

    # ── Row-level mode ────────────────────────────────────────────────────────
    if focus_type in ('index', 'latest') and prediction_info is not None:

        pi = prediction_info

        pred_block = {
            "explained_row": explained_row_index,
            "total_rows":    total_rows or pi.get('total_rows'),
            "predicted_value": pi.get('predicted_value'),
            "actual_value":    pi.get('actual_value'),
            "correct":         pi.get('predicted_value') == pi.get('actual_value')
                               if pi.get('actual_value') is not None else None,
        }

        proba = pi.get('prediction_proba')
        if proba:
            labels = proba.get('class_labels', [])
            pred_val = pi.get('predicted_value')
            act_val  = pi.get('actual_value')
            pred_block['predicted_label'] = (
                labels[pred_val] if labels and pred_val is not None
                and pred_val < len(labels) else str(pred_val)
            )
            pred_block['actual_label'] = (
                labels[act_val] if labels and act_val is not None
                and act_val < len(labels) else str(act_val)
            )
            pred_block['probabilities'] = {
                lbl: round(float(proba['values'][i]), 4)
                for i, lbl in enumerate(labels)
            } if labels and proba.get('values') else proba.get('values')
        else:
            pred_block['predicted_label'] = None
            pred_block['actual_label']    = None

        generic['prediction'] = pred_block
        generic['instance']   = pi.get('feature_details', {})

        # LIME explanation — conditions are human-readable so include them directly
        if lime_explanation:
            positives = [e for e in lime_explanation if e['weight'] > 0]
            negatives = [e for e in lime_explanation if e['weight'] < 0]
            generic['explanation'] = {
                'summary':               summary.get('impact_summary') if summary else None,
                'top_positive_conditions': [
                    {'condition': e['feature_condition'],
                     'weight': e['weight'],
                     'direction': 'supports_prediction'}
                    for e in positives[:5]
                ],
                'top_negative_conditions': [
                    {'condition': e['feature_condition'],
                     'weight': e['weight'],
                     'direction': 'opposes_prediction'}
                    for e in negatives[:5]
                ],
                'all_conditions': lime_explanation
            }

    # ── Class summary mode ────────────────────────────────────────────────────
    elif focus_type == 'class_summary' and class_explanations is not None:
        generic['class_summary'] = {
            'target_column':     target_col,
            'n_classes':         len(class_explanations),
            'classes_explained': list(class_explanations.keys()),
            'per_class': {
                class_val: {
                    'label':                 info['label'],
                    'total_count':           info['total_count'],
                    'sample_count':          info['sample_count'],
                    'summary':               info['summary'],
                    'top_positive_features': info['top_positive_features'],
                    'top_negative_features': info['top_negative_features'],
                    'all_features':          info['all_features']
                }
                for class_val, info in class_explanations.items()
            }
        }

    out_path = os.path.join(output_dir, "generic.json")
    try:
        with open(out_path, 'w') as f:
            json.dump(generic, f, indent=2, default=str)
        logger.info(f"   💾 Saved generic.json: {out_path}")
    except Exception as e:
        logger.error(f"❌ Failed to save generic.json: {e}")

    return out_path
