"""SHAP Tabular Explainer
======================

Generates SHAP explanations for tabular models (regression & classification).

Supports three focus modes:
  • focus.type = 'latest'        → explain last row in CSV
  • focus.type = 'index'         → explain specific row by position
  • focus.type = 'class_summary' → explain all classes (why approved / why rejected)

Supports two bundle formats:
  • New contract  — preprocessor (ColumnTransformer) + background_data + metadata.task_type
  • Legacy format — scaler + label_encoders + feature_names (backward-compat)

Also handles models that already own their own preprocessing (sklearn Pipeline).
Such models receive raw feature DataFrames directly — running bundle.encoder on
top of them would preprocess the input a second time and corrupt predictions.

Handler signature (registered in app.py):
    run_shap_tabular(request_data: dict) -> dict

Author: Vicky Kumar
Project: CeADAR — Project Cyclops (MXAI)
"""

import logging
import os
import traceback

import matplotlib
import numpy as np
import pandas as pd
from sklearn.pipeline import Pipeline

matplotlib.use('Agg')
import matplotlib.pyplot as plt  # noqa: E402  (must follow matplotlib.use)

logger = logging.getLogger(__name__)


# ── SHAP import ───────────────────────────────────────────────────────────────
try:
    import shap
    SHAP_AVAILABLE = True
except ImportError:
    SHAP_AVAILABLE = False
    logger.warning("⚠️  SHAP not installed. Run: pip install shap")


# ─────────────────────────────────────────────────────────────────────────────
# SHARED HELPERS
# ─────────────────────────────────────────────────────────────────────────────

def _model_handles_preprocessing(model) -> bool:
    """Return True when the model already owns its own preprocessing
    (e.g. a sklearn Pipeline with StandardScaler/OneHotEncoder steps).
    Such models must receive raw feature values — running bundle.encoder
    on the input first would preprocess it twice and corrupt predictions.
    """
    try:
        return isinstance(model, Pipeline)
    except Exception:
        return False


def _row0(X):
    """Return row 0 as a flat array, whether X is a DataFrame or ndarray."""
    if isinstance(X, pd.DataFrame):
        return X.iloc[0].values
    return X[0]


def _to_int_or_native(val):
    """Cast to int only when the value is genuinely int-like; otherwise
    leave it unchanged. Classification targets may be integer-encoded
    (0,1,2...) OR raw string labels ('apple','rice',...) depending on
    how the model was trained — this keeps both safe.
    """
    try:
        return int(val)
    except (TypeError, ValueError):
        return val


# ─────────────────────────────────────────────────────────────────────────────
# MAIN HANDLER
# ─────────────────────────────────────────────────────────────────────────────

def run_shap_tabular(request_data: dict) -> dict:
    """Entry point registered in app.py.

    focus modes:
        { type: 'latest' }              → explain last row
        { type: 'index', value: 42 }    → explain row at position 42
        { type: 'class_summary' }       → explain all classes grouped by target value
    """
    if not SHAP_AVAILABLE:
        raise ImportError("SHAP is not installed. Run: pip install shap")

    explanation_id = request_data.get('explanation_id', 'unknown')
    model_path     = request_data['model_path']
    data_path      = request_data['data_path']
    output_dir     = request_data['output_dir']
    focus          = request_data.get('focus', {})
    focus_type     = focus.get('type', 'latest')

    # explanation_id arrives as "{parent}_{method}" e.g. "XAI-041_shap" — app.py
    # depends on this exact suffix for routing/DB lookup (see app.py ~L298-315),
    # so explanation_id itself must stay untouched everywhere except filenames.
    # file_base_id is the stripped version used ONLY when building output
    # filenames, so we don't end up with "..._shap_shap_waterfall.png".
    file_base_id = explanation_id.removesuffix('_shap')

    logger.info(f"🔍 SHAP Tabular | {explanation_id} | mode: {focus_type}")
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
    class_labels = metadata.get('class_labels') or metadata.get('classes')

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
    X_instance, X_background, feature_names = _preprocess(bundle, instance_raw, df, idx)
    logger.info(f"   Feature count: {X_instance.shape[1]}")

    # ── 5. Run SHAP ───────────────────────────────────────────────────────────
    explainer, shap_values  = _run_explainer(model, model_class, task_type, X_instance, X_background)
    shap_vals_instance      = _extract_instance_shap(shap_values, task_type)

    # ── 6. Plots ──────────────────────────────────────────────────────────────
    saved_files = []

    wf_path = _plot_waterfall(explainer, shap_vals_instance, X_instance,
                               feature_names, output_dir, file_base_id, task_type)
    if wf_path:
        saved_files.append(wf_path)

    bar_path = _plot_bar(model, model_class, task_type, X_background,
                          feature_names, output_dir, file_base_id)
    if bar_path:
        saved_files.append(bar_path)

    # ── 7. Build output ───────────────────────────────────────────────────────
    feature_importances = _build_feature_importances(shap_vals_instance, feature_names)
    summary             = _build_summary(task_type, model_class, feature_importances,
                                         idx, shap_vals_instance)
    prediction_info = _build_prediction_info(model, task_type, X_instance,
                                             df_raw=df_with_target, instance_idx=idx,
                                             target_col=target_col, class_labels=class_labels, metadata=metadata)

    logger.info(f"✅ SHAP Tabular (row) complete | {len(saved_files)} files")

    result = {
        'visualizations':      saved_files,
        'summary':             summary,
        'feature_importances': feature_importances,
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
        feature_importances=feature_importances,
        summary=summary,
        explained_row_index=idx,
        total_rows=len(df),
    )
    if generic_path:
        result['visualizations'].append(generic_path)

    return result


def _get_class_index(class_val, class_labels, model):
    """Resolve a class value to its actual position in model.classes_,
    so we pull the right slice out of SHAP's output instead of always index 0.
    """
    classes = getattr(model, 'classes_', None)

    # Pipeline models: classes_ lives on the final estimator, not the Pipeline itself
    if classes is None and _model_handles_preprocessing(model):
        try:
            classes = model.steps[-1][1].classes_
        except Exception:
            classes = None

    if classes is not None:
        classes_list = list(classes)
        for i, c in enumerate(classes_list):
            if c == class_val:
                return i
        for i, c in enumerate(classes_list):
            if str(c) == str(class_val):
                return i

    if class_labels:
        for i, label in enumerate(class_labels):
            if str(label) == str(class_val):
                return i

    if isinstance(class_val, (int, np.integer)):
        return int(class_val)

    raise ValueError(f"Unable to resolve class index for class '{class_val}'")

# ─────────────────────────────────────────────────────────────────────────────
# CLASS SUMMARY MODE
# ─────────────────────────────────────────────────────────────────────────────

def _run_class_summary(model, model_class, task_type, class_labels,
                        bundle, df, df_with_target, target_col,
                        output_dir, explanation_id, file_base_id) -> dict:
    """For each unique class in target_col:
      - Sample up to 200 rows belonging to that class
      - Run SHAP on the sample
      - Average SHAP values across rows → mean contribution per feature
    Returns one bar chart per class + one grouped comparison chart.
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

    # Build explainer once using background data
    _, X_background, feature_names = _preprocess(bundle, df.iloc[[0]], df, 0)
    explainer, _ = _run_explainer(model, model_class, task_type,
                                   X_background[:1], X_background)

    class_explanations  = {}
    all_class_mean_shap = {}

    for class_val in unique_classes:
        label = _get_class_label(class_val, class_labels)
        logger.info(f"   Processing class {class_val} ({label})...")

        # Filter rows for this class
        class_mask = df_with_target[target_col] == class_val
        class_df   = df[class_mask].dropna()

        if len(class_df) == 0:
            logger.warning(f"   No rows for class {class_val}, skipping")
            continue

        # Sample up to 200 rows
        sample_size = min(200, len(class_df))
        sample_df   = class_df.sample(sample_size, random_state=42)
        logger.info(f"   Sampled {sample_size}/{len(class_df)} rows")

        # Preprocess sample — Pipeline models own their preprocessing and must
        # receive raw values; only bare models go through bundle.encoder.
        if _model_handles_preprocessing(model):
            X_sample = sample_df.copy()
        elif bundle.encoder is not None:
            X_sample = bundle.encoder.transform(sample_df).astype(np.float64)
        else:
            X_sample = _preprocess_legacy(bundle, sample_df, feature_names)

        # Run SHAP
        sv = explainer.shap_values(X_sample)

        # Extract SHAP values for the class currently being processed
        if isinstance(sv, list):
            if len(sv) == 2:
                sv_class = sv[1]   # binary — positive class stays as-is
            else:
                class_index = _get_class_index(class_val, class_labels, model)
                sv_class = sv[class_index]
        elif sv.ndim == 3:
            class_index = _get_class_index(class_val, class_labels, model)
            sv_class = sv[:, :, class_index]
        else:
            sv_class = sv

        # Mean SHAP per feature across all sampled rows
        mean_shap = sv_class.mean(axis=0)
        all_class_mean_shap[class_val] = mean_shap

        sorted_idx    = np.argsort(np.abs(mean_shap))[::-1]
        top_positive  = [
            {'feature': feature_names[i], 'mean_shap': round(float(mean_shap[i]), 6)}
            for i in sorted_idx if mean_shap[i] > 0
        ][:5]
        top_negative  = [
            {'feature': feature_names[i], 'mean_shap': round(float(mean_shap[i]), 6)}
            for i in sorted_idx if mean_shap[i] < 0
        ][:5]
        all_features  = [
            {'feature': feature_names[i], 'mean_shap': round(float(mean_shap[i]), 6)}
            for i in sorted_idx
        ]

        class_explanations[str(class_val)] = {
            'label':                 label,
            'class_value':           class_val,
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
        all_class_mean_shap, feature_names, class_labels, output_dir, file_base_id
    )
    if comparison_path:
        saved_files.append(comparison_path)

    for class_val, mean_shap in all_class_mean_shap.items():
        label = _get_class_label(class_val, class_labels)
        per_class_path = _plot_class_bar(
            mean_shap, feature_names, label, output_dir, file_base_id, class_val
        )
        if per_class_path:
            saved_files.append(per_class_path)

    logger.info(f"✅ SHAP class_summary complete | {len(unique_classes)} classes | {len(saved_files)} files")

    class_result = {
        'visualizations':     saved_files,
        'task_type':          'classification',
        'model_class':        model_class,
        'focus_type':         'class_summary',
        'target_column':      target_col,
        'classes_explained':  list(class_explanations.keys()),
        'class_explanations': class_explanations,
        'summary': {
            'xai_method':     'shap',
            'focus_type':     'class_summary',
            'target_column':  target_col,
            'n_classes':      len(class_explanations),
            'impact_summary': (
                f"Class-level SHAP explanation for '{target_col}'. "
                f"Analysed {len(unique_classes)} classes across the dataset."
            )
        }
    }

    # Save generic.json alongside PNG files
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


def _get_class_label(class_val, class_labels) -> str:
    if class_labels:
        if class_val in class_labels:
            return str(class_val)
        if isinstance(class_val, (int, np.integer)):
            idx = int(class_val)
            if 0 <= idx < len(class_labels):
                return str(class_labels[idx])
    return str(class_val)


def _build_class_summary_text(label, top_positive, top_negative) -> str:
    pos_str = ', '.join(f['feature'] for f in top_positive[:3]) or 'none'
    neg_str = ', '.join(f['feature'] for f in top_negative[:3]) or 'none'
    return (
        f"For {label}: features pushing toward this outcome: {pos_str}. "
        f"Features pushing away: {neg_str}."
    )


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

def _plot_class_bar(mean_shap: np.ndarray, feature_names: list,
                     label: str, output_dir: str,
                     file_base_id: str, class_val) -> str:
    try:
        n          = min(15, len(feature_names))
        sorted_idx = np.argsort(np.abs(mean_shap))[-n:][::-1]
        features   = [feature_names[i] for i in sorted_idx]
        values     = [float(mean_shap[i]) for i in sorted_idx]
        colors     = ['#2563eb' if v > 0 else '#dc2626' for v in values]

        _, ax = plt.subplots(figsize=(10, max(5, n * 0.45)))
        ax.barh(range(n), values[::-1], color=colors[::-1], height=0.65)
        ax.set_yticks(range(n))
        ax.set_yticklabels(features[::-1], fontsize=10)
        ax.axvline(0, color='#1e293b', linewidth=0.8, linestyle='--')
        ax.set_xlabel('Mean SHAP Value', fontsize=11)
        ax.set_title(f"SHAP Class Explanation — {label}", fontsize=13, pad=10)
        ax.grid(axis='x', linestyle='--', alpha=0.4)
        plt.tight_layout()

        out_path = os.path.join(
            output_dir,
            f"{file_base_id}_shap_class_{class_val}_{label.replace(' ', '_')}.png"
        )
        plt.savefig(out_path, dpi=150, bbox_inches='tight')
        plt.close()
        logger.info(f"   💾 Saved class bar ({label}): {out_path}")
        return out_path
    except Exception as e:
        logger.error(f"❌ Class bar plot failed: {e}\n{traceback.format_exc()}")
        return None


def _plot_class_comparison(all_class_mean_shap: dict, feature_names: list,
                             class_labels, output_dir: str,
                             file_base_id: str) -> str:
    try:
        class_vals = sorted(all_class_mean_shap.keys())
        labels     = [_get_class_label(c, class_labels) for c in class_vals]

        # Top 10 features by combined importance across all classes
        overall = np.zeros(len(feature_names))
        for sv in all_class_mean_shap.values():
            overall += np.abs(sv)
        top_idx  = np.argsort(overall)[-10:][::-1]
        top_feat = [feature_names[i] for i in top_idx]

        n_feat    = len(top_feat)
        n_classes = len(class_vals)
        x         = np.arange(n_feat)
        width     = 0.8 / n_classes
        colors    = ['#2563eb', '#16a34a', '#dc2626', '#f59e0b']

        _, ax = plt.subplots(figsize=(12, 6))
        for i, (class_val, label) in enumerate(zip(class_vals, labels)):
            vals   = [float(all_class_mean_shap[class_val][j]) for j in top_idx]
            offset = (i - n_classes / 2 + 0.5) * width
            ax.bar(x + offset, vals, width, label=label,
                   color=colors[i % len(colors)], alpha=0.85)

        ax.set_xticks(x)
        ax.set_xticklabels(top_feat, rotation=30, ha='right', fontsize=9)
        ax.axhline(0, color='#1e293b', linewidth=0.8, linestyle='--')
        ax.set_ylabel('Mean SHAP Value', fontsize=11)
        ax.set_title('SHAP Class Comparison — Feature Impact by Class', fontsize=13, pad=10)
        ax.legend(fontsize=10)
        ax.grid(axis='y', linestyle='--', alpha=0.4)
        plt.tight_layout()

        out_path = os.path.join(output_dir, f"{file_base_id}_shap_class_comparison.png")
        plt.savefig(out_path, dpi=150, bbox_inches='tight')
        plt.close()
        logger.info(f"   💾 Saved comparison: {out_path}")
        return out_path
    except Exception as e:
        logger.error(f"❌ Comparison plot failed: {e}\n{traceback.format_exc()}")
        return None


# ─────────────────────────────────────────────────────────────────────────────
# PREPROCESSING HELPER
# ─────────────────────────────────────────────────────────────────────────────

def _preprocess(bundle, instance_raw: pd.DataFrame, full_df: pd.DataFrame, instance_idx: int):
    # ── Pipeline-owned preprocessing ─────────────────────────────────────────
    # Models that already contain their own scaling/encoding must receive
    # raw feature values. Checked BEFORE bundle.encoder so a bundle that
    # happens to carry both a Pipeline model and a leftover external
    # preprocessor still does the right thing.
    if _model_handles_preprocessing(bundle.model):
        feature_names = (
            bundle.metadata.get('feature_names')
            or bundle.feature_names
            or list(instance_raw.columns)
        )
        X_instance = instance_raw.copy()

        bg_raw = bundle.metadata.get('background_data')
        if bg_raw is not None and isinstance(bg_raw, pd.DataFrame):
            X_background = bg_raw.copy()
        else:
            other        = full_df.drop(index=full_df.index[instance_idx], errors='ignore')
            X_background = other.sample(min(100, len(other)), random_state=42)

        return X_instance, X_background, feature_names

    if bundle.encoder is not None:
        preprocessor  = bundle.encoder
        feature_names = bundle.metadata.get('feature_names') or bundle.feature_names or []
        X_instance    = preprocessor.transform(instance_raw).astype(np.float64)

        bg_raw = bundle.metadata.get('background_data')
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

        return X_instance, X_background, feature_names

    # ── Legacy ────────────────────────────────────────────────────────────────
    logger.warning("⚠️  Bundle uses legacy format.")
    df_enc        = full_df.copy()
    inst_enc      = instance_raw.copy()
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

    return X_instance, X_background, feature_names


# ─────────────────────────────────────────────────────────────────────────────
# EXPLAINER SELECTION
# ─────────────────────────────────────────────────────────────────────────────

def _run_explainer(model, model_class: str, task_type: str,
                    X_instance, X_background):
    tree_models   = ('randomforest', 'gradientboosting', 'xgboost', 'lightgbm',
                     'decisiontree', 'extratrees', 'adaboost')
    linear_models = ('linearregression', 'logisticregression', 'ridge', 'lasso',
                     'elasticnet', 'sgd', 'linear')
    mc_lower      = model_class.lower()

    if any(m in mc_lower for m in tree_models):
        logger.info("   Explainer: TreeExplainer")
        explainer   = shap.TreeExplainer(model, data=X_background)
        shap_values = explainer.shap_values(X_instance)
    elif any(m in mc_lower for m in linear_models):
        logger.info("   Explainer: LinearExplainer")
        explainer   = shap.LinearExplainer(model, X_background)
        shap_values = explainer.shap_values(X_instance)
    else:
        logger.info("   Explainer: KernelExplainer")

        if task_type == 'classification' and hasattr(model, 'predict_proba'):
            predict_fn = lambda X: model.predict_proba(X)
        else:
            predict_fn = lambda X: model.predict(X)

        explainer = shap.KernelExplainer(predict_fn, X_background)
        shap_values = explainer.shap_values(X_instance, nsamples=100)

    return explainer, shap_values


# ─────────────────────────────────────────────────────────────────────────────
# SHAP VALUE EXTRACTION
# ─────────────────────────────────────────────────────────────────────────────

def _extract_instance_shap(shap_values, task_type: str) -> np.ndarray:
    if isinstance(shap_values, list):
        if len(shap_values) == 2:
            vals = shap_values[1][0]
        else:
            means = [np.abs(sv[0]).sum() for sv in shap_values]
            vals  = shap_values[int(np.argmax(means))][0]
    elif shap_values.ndim == 3:
        if shap_values.shape[2] == 2:
            vals = shap_values[0, :, 1]
        else:
            means = np.abs(shap_values[0]).sum(axis=0)
            vals  = shap_values[0, :, int(np.argmax(means))]
    elif shap_values.ndim == 2:
        vals = shap_values[0]
    else:
        vals = shap_values
    return vals


# ─────────────────────────────────────────────────────────────────────────────
# ROW-LEVEL PLOTS
# ─────────────────────────────────────────────────────────────────────────────

def _plot_waterfall(explainer, shap_vals: np.ndarray, X_instance,
                     feature_names: list, output_dir: str,
                     file_base_id: str, task_type: str) -> str:
    try:
        expected_value = explainer.expected_value
        if isinstance(expected_value, (list, np.ndarray)):
            expected_value = expected_value[1] if len(expected_value) == 2 else expected_value[0]

        exp_obj = shap.Explanation(
            values        = shap_vals,
            base_values   = float(expected_value),
            data          = _row0(X_instance),
            feature_names = feature_names
        )
        plt.subplots(figsize=(10, 7))   # shap.plots.waterfall draws on the current figure
        shap.plots.waterfall(exp_obj, max_display=15, show=False)
        plt.title(f"SHAP Waterfall — {task_type.capitalize()}", fontsize=13, pad=12)
        plt.tight_layout()

        out_path = os.path.join(output_dir, f"{file_base_id}_shap_waterfall.png")
        plt.savefig(out_path, dpi=150, bbox_inches='tight')
        plt.close()
        logger.info(f"   💾 Saved waterfall: {out_path}")
        return out_path
    except Exception as e:
        logger.error(f"❌ Waterfall failed: {e}\n{traceback.format_exc()}")
        return None


def _plot_bar(model, model_class: str, task_type: str,
               X_background, feature_names: list,
               output_dir: str, file_base_id: str) -> str:
    try:
        tree_models = ('randomforest', 'gradientboosting', 'xgboost',
                       'lightgbm', 'decisiontree', 'extratrees')

        if any(m in model_class.lower() for m in tree_models) and \
                hasattr(model, 'feature_importances_'):
            importances = model.feature_importances_
            title = f"Feature Importance (Gini) — {model_class}"
        else:
            if any(m in model_class.lower() for m in tree_models):
                exp = shap.TreeExplainer(model)
            elif 'linear' in model_class.lower() or 'logistic' in model_class.lower():
                exp = shap.LinearExplainer(model, X_background)
            else:
                if task_type == 'classification' and hasattr(model, 'predict_proba'):
                    predict_fn = lambda X: model.predict_proba(X)
                else:
                    predict_fn = lambda X: model.predict(X)
                exp = shap.KernelExplainer(predict_fn, X_background[:20])

            sv = exp.shap_values(X_background[:50])
            if isinstance(sv, list):
                sv = sv[1] if len(sv) == 2 else sv[0]
            if sv.ndim == 3:
                sv = sv[:, :, 1] if sv.shape[2] == 2 else sv[:, :, 0]
            importances = np.abs(sv).mean(axis=0)
            title = f"Mean |SHAP| Feature Importance — {model_class}"

        n          = min(20, len(feature_names))
        idx_sorted = np.argsort(importances)[-n:][::-1]
        top_feat   = [feature_names[i] for i in idx_sorted]
        top_vals   = [importances[i] for i in idx_sorted]

        _, ax = plt.subplots(figsize=(10, max(5, n * 0.4)))
        colors  = plt.cm.Blues(np.linspace(0.4, 0.9, n))[::-1]
        ax.barh(range(n), top_vals[::-1], color=colors[::-1])
        ax.set_yticks(range(n))
        ax.set_yticklabels(top_feat[::-1], fontsize=10)
        ax.set_xlabel('Importance', fontsize=11)
        ax.set_title(title, fontsize=13, pad=10)
        ax.grid(axis='x', linestyle='--', alpha=0.5)
        plt.tight_layout()

        out_path = os.path.join(output_dir, f"{file_base_id}_shap_importance.png")
        plt.savefig(out_path, dpi=150, bbox_inches='tight')
        plt.close()
        logger.info(f"   💾 Saved importance bar: {out_path}")
        return out_path
    except Exception as e:
        logger.error(f"❌ Bar plot failed: {e}\n{traceback.format_exc()}")
        return None


# ─────────────────────────────────────────────────────────────────────────────
# PREDICTION INFO HELPER
# ─────────────────────────────────────────────────────────────────────────────

def _build_prediction_info(model, task_type: str, X_instance,
                             df_raw: pd.DataFrame, instance_idx: int,
                             target_col: str, class_labels, metadata) -> dict:
    info     = {}
    raw_pred = model.predict(X_instance)

    if task_type == 'regression':
        info['predicted_value']  = round(float(raw_pred[0]), 4)
        info['prediction_proba'] = None
    else:
        class_offset = (metadata or {}).get('class_offset', 0)
        info['predicted_value'] = _to_int_or_native(raw_pred[0])
        if isinstance(info['predicted_value'], int):
            info['predicted_value'] += class_offset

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
        info['actual_value'] = _to_int_or_native(raw_actual) if task_type == 'classification' \
                               else round(float(raw_actual), 4)
    else:
        info['actual_value'] = None

    # Human-readable labels — safe for both integer-encoded and string classes.
    # Kept separate from 'predicted_value'/'actual_value' so regression callers
    # are unaffected (both stay None for task_type == 'regression').
    if task_type == 'classification':
        info['predicted_label'] = _get_class_label(info['predicted_value'], class_labels)
        info['actual_label'] = (
            _get_class_label(info['actual_value'], class_labels)
            if info.get('actual_value') is not None else None
        )
    else:
        info['predicted_label'] = None
        info['actual_label'] = None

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

def _build_feature_importances(shap_vals: np.ndarray, feature_names: list) -> list:
    pairs = sorted(
        zip(feature_names, shap_vals.tolist()),
        key=lambda x: abs(x[1]), reverse=True
    )
    return [{'feature': f, 'shap_value': round(v, 6)} for f, v in pairs]


def _build_summary(task_type: str, model_class: str,
                    feature_importances: list, row_idx: int,
                    shap_vals: np.ndarray) -> dict:
    top       = feature_importances[:3]
    top_names = [f['feature'] for f in top]

    if task_type == 'regression':
        direction  = 'increased' if shap_vals.sum() > 0 else 'decreased'
        impact_str = f"The prediction was {direction} most strongly by: {', '.join(top_names)}."
    else:
        positives  = [f for f in feature_importances if f['shap_value'] > 0][:3]
        negatives  = [f for f in feature_importances if f['shap_value'] < 0][:3]
        impact_str = (
            f"Features pushing toward positive class: {', '.join(f['feature'] for f in positives)}. "
            f"Features pushing away: {', '.join(f['feature'] for f in negatives)}."
        )

    return {
        'explained_row':  row_idx,
        'task_type':      task_type,
        'model_class':    model_class,
        'top_features':   top_names,
        'impact_summary': impact_str,
        'n_features':     len(feature_importances),
        'xai_method':     'shap',
    }


# ─────────────────────────────────────────────────────────────────────────────
# GENERIC JSON — user-facing summary saved alongside PNG files
# ─────────────────────────────────────────────────────────────────────────────

def _save_generic_json(output_dir: str, explanation_id: str, file_base_id: str, focus_type: str,
                        task_type: str, model_class: str, target_col: str,
                        visualizations: list,
                        # row-level fields (None in class_summary mode)
                        prediction_info=None,
                        feature_importances=None,
                        summary=None,
                        explained_row_index=None,
                        total_rows=None,
                        # class_summary fields (None in row-level mode)
                        class_explanations=None) -> str:
    """Saves generic.json to output_dir.
    Contains all user-facing information — predictions, feature impacts,
    visualisation paths — in a clean structure for the frontend to render.
    Works for both row-level and class_summary modes.

    Note: `explanation_id` here is the REAL id (with the _shap suffix intact) —
    it's what Node/the frontend uses to match this record back to the DB.
    `file_base_id` is only used to strip the redundant prefix off filenames
    when building the display keys under "visualizations".
    """
    import json

    generic = {
        "explanation_id": explanation_id,
        "xai_method":     "shap",
        "data_type":      "tabular",
        "focus_type":     focus_type,

        "model": {
            "class":       model_class,
            "task_type":   task_type,
            "target_column": target_col
        },

        "visualizations": {
            os.path.basename(p).replace(file_base_id + "_", "").replace(".png", ""): p
            for p in (visualizations or [])
        }
    }

    # ── Row-level mode ────────────────────────────────────────────────────────
    if focus_type in ('index', 'latest') and prediction_info is not None:

        pi = prediction_info

        # Prediction block. predicted_label/actual_label come from
        # _build_prediction_info(), which already resolved them safely for
        # both integer-encoded and string class labels — no re-deriving here.
        pred_block = {
            "explained_row":    explained_row_index,
            "total_rows":       total_rows or pi.get('total_rows'),
            "predicted_value":  pi.get('predicted_value'),
            "actual_value":     pi.get('actual_value'),
            "predicted_label":  pi.get('predicted_label'),
            "actual_label":     pi.get('actual_label'),
            "correct":          (pi.get('predicted_label') == pi.get('actual_label'))
                                if pi.get('actual_label') is not None else None,
        }

        # Attach per-class probabilities when available (classification only)
        proba = pi.get('prediction_proba')
        if proba:
            labels = proba.get('class_labels', [])
            pred_block['probabilities'] = (
                {lbl: round(float(proba['values'][i]), 4) for i, lbl in enumerate(labels)}
                if labels and proba.get('values') else proba.get('values')
            )

        generic['prediction'] = pred_block

        # Raw feature values for this instance
        generic['instance'] = pi.get('feature_details', {})

        # SHAP explanation
        if feature_importances:
            positives = [f for f in feature_importances if f['shap_value'] > 0]
            negatives = [f for f in feature_importances if f['shap_value'] < 0]
            generic['explanation'] = {
                'summary':              summary.get('impact_summary') if summary else None,
                'top_features':         summary.get('top_features', []) if summary else [],
                'top_positive_features': [
                    {'feature': f['feature'], 'shap_value': f['shap_value'],
                     'direction': 'toward_positive_class'}
                    for f in positives[:5]
                ],
                'top_negative_features': [
                    {'feature': f['feature'], 'shap_value': f['shap_value'],
                     'direction': 'toward_negative_class'}
                    for f in negatives[:5]
                ],
                'all_features': feature_importances
            }

    # ── Class summary mode ────────────────────────────────────────────────────
    elif focus_type == 'class_summary' and class_explanations is not None:
        generic['class_summary'] = {
            'target_column':     target_col,
            'n_classes':         len(class_explanations),
            'classes_explained': list(class_explanations.keys()),
            'per_class': {
                class_val: {
                    'label':       info['label'],
                    'total_count': info['total_count'],
                    'sample_count': info['sample_count'],
                    'summary':     info['summary'],
                    'top_positive_features': info['top_positive_features'],
                    'top_negative_features': info['top_negative_features'],
                    'all_features': info['all_features']
                }
                for class_val, info in class_explanations.items()
            }
        }

    # Save
    out_path = os.path.join(output_dir, "generic.json")
    try:
        with open(out_path, 'w') as f:
            json.dump(generic, f, indent=2, default=str)
        logger.info(f"   💾 Saved generic.json: {out_path}")
    except Exception as e:
        logger.error(f"❌ Failed to save generic.json: {e}")

    return out_path
