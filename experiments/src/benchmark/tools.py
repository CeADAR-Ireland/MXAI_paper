"""One explanation function per tool and condition (MXAI, dalex, alibi-explain,
interpret.ml; as-deployed and matched).

Each function takes the same inputs (background data, a fixed single-output
predict function, and the instance to explain) and performs ONE explanation call.
The caller (run_condition.py) discards the return value; only the time and memory
of the call are measured, so every function must do the real work.

IMPORTANT: all wrappers explain the SAME scalar quantity per row -- P(class
== 1) for classification, or the raw predicted value for regression -- via
a single-output predict_fn (see make_predict_fn / TASK_TYPE below). This
sidesteps a real compatibility bug found during setup: alibi 0.9.6's
KernelShap explanation builder (_build_explanation -> rank_by_importance)
breaks on multi-column predict_proba output when paired with shap>=0.45's
return format (TypeError: only integer scalar arrays can be converted to a
scalar index). Using a single-output predict_fn avoids that branch
entirely and, as a side benefit, makes the four tools explain literally
the same scalar output, which is a cleaner apples-to-apples comparison
anyway. Note this compatibility issue explicitly in the paper if the pinned versions change
it -- it is a documented incompatibility in alibi's current
shap-version support.
"""
import numpy as np

# Overridable by run_condition.py before calling the wrappers, so a real
# dataset's actual categorical columns, feature names, and task type get
# used instead of the classification-only assumptions that are correct for
# the classification default but wrong for a regression CSV.
CATEGORICAL_FEATURE_INDICES = []
FEATURE_NAMES_OVERRIDE = None
TASK_TYPE = "classification"  # or "regression"


def infer_task_type(model):
    """Heuristic used by the real-data runners: sklearn classifiers expose
    predict_proba, regressors don't. Good enough for the model types this
    harness trains/loads (RandomForest*, LogisticRegression, LinearRegression,
    SVC/SVR).
    """
    return "classification" if hasattr(model, "predict_proba") else "regression"


def make_predict_fn(model):
    """Single-output predict function every wrapper explains the same
    quantity through: P(class == 1) for classification, the raw predicted
    value for regression. Reads the module-level TASK_TYPE override.
    """
    if TASK_TYPE == "classification" and hasattr(model, "predict_proba"):
        return lambda x: model.predict_proba(np.asarray(x))[:, 1]
    return lambda x: np.asarray(model.predict(np.asarray(x))).ravel()


# ---------------------------------------------------------------- dalex ---
def explain_dalex_shap(model, X_bg, y_bg, instance, predict_fn):
    """NOTE: previously called with an explicit B=10 override -- that was
    neither dalex's own default (B=25, confirmed from
    dx.Explainer.predict_parts's real signature) nor matched to anything
    else in this benchmark. It was an arbitrary leftover from before the
    same-ground/matched methodology existed, and every dalex/shap number
    in earlier results used it. Fixed here to match the same "as-deployed
    means untouched" principle already used for alibi/interpret's
    nsamples -- B is no longer overridden, so dalex runs its own real
    default (25 paths) instead.

    Separately: dalex's B (permutation paths) and shap.KernelExplainer's
    nsamples (coalition samples) are NOT the same unit of work -- they're
    different sampling schemes for the same underlying Shapley estimate.
    There is no exact "B = X to match nsamples = 2074" the way MXAI's
    kernel_matched control could exactly match alibi/interpret (all three
    call the literal same shap.KernelExplainer class). So unlike SHAP,
    dalex has no true same-work control in this harness -- only an
    honest as-deployed number.
    """
    import dalex as dx
    exp = dx.Explainer(
        model, X_bg, y_bg,
        predict_function=lambda m, d: predict_fn(d),
        verbose=False,
    )
    result = exp.predict_parts(instance[0], type='shap')
    return result


# ---------------------------------------------------------------- alibi ---
def explain_alibi_shap(model, X_bg, y_bg, instance, predict_fn):
    """Explain one instance with alibi's KernelShap."""
    from alibi.explainers import KernelShap
    explainer = KernelShap(predict_fn)
    explainer.fit(X_bg)
    result = explainer.explain(instance)
    return result


# ------------------------------------------------------------ interpret ---
def explain_interpret_shap(model, X_bg, y_bg, instance, predict_fn):
    """Explain one instance with interpret's ShapKernel."""
    from interpret.blackbox import ShapKernel
    explainer = ShapKernel(predict_fn, X_bg)
    result = explainer.explain_local(instance, np.array([0]))
    return result


def explain_interpret_lime(model, X_bg, y_bg, instance, predict_fn):
    """NOTE: this was previously (wrongly) described as "same fixed sample
    count (1000) as mxai/lime" throughout earlier reports. That was never
    verified and is incorrect. No num_samples is passed here, so it falls
    through **kwargs all the way to shap's... no, LIME's own
    explain_instance() default, which is 5000 -- confirmed directly from
    lime_tabular.LimeTabularExplainer.explain_instance's real signature.
    mxai/lime uses num_samples=1000 (its own hardcoded production default,
    see mxai_handlers/lime_tabular.py). These are NOT the same amount of work --
    5x apart. As-deployed numbers for both are still honestly comparable
    (each tool's real behavior), but "same algorithm, same sample count"
    was false. See explain_mxai_lime_matched below for the actual matched
    control.
    """
    from interpret.blackbox import LimeTabular
    explainer = LimeTabular(
        predict_fn, X_bg,
        feature_names=FEATURE_NAMES_OVERRIDE,
        categorical_features=CATEGORICAL_FEATURE_INDICES,  # passed through **kwargs to lime
    )
    result = explainer.explain_local(instance, np.array([0]))  # no num_samples -> LIME's own default, 5000
    return result


# ------------------------------------------------------- MXAI --
def explain_mxai_shap(model, X_bg, y_bg, instance, predict_fn):
    """Calls the real _run_explainer() from shap_tabular.py directly -- the
    exact same routing logic app.py's run_shap_tabular() uses (TreeExplainer
    for tree models, LinearExplainer for linear models, KernelExplainer as
    the fallback), with file I/O (model_path/data_path loading), matplotlib
    plotting, and generic.json writing all stripped out. This is a Layer-A
    call: same computation the MXAI Flask service runs, no HTTP/auth/storage.

    NOTE -- read before citing this number against dalex/alibi/interpret:
    RandomForestClassifier (the model this harness trains) routes to
    shap.TreeExplainer here, which is exact and much faster than the
    Kernel/sampling-based SHAP every other tool in this harness uses
    (dalex's path-sampling 'shap', alibi's KernelShap, interpret's
    ShapKernel). That's a genuine, real difference in what each system
    ships -- MXAI dynamically dispatches to the fastest exact method
    when the model type allows it -- but it means a faster number here
    reflects algorithm choice as much as implementation efficiency. Report
    it as "MXAI as deployed" and see explain_mxai_shap_kernel_only
    below for a same-algorithm control.
    """
    from mxai_handlers import shap_tabular as mxai_shap_tabular
    model_class = type(model).__name__  # "RandomForestClassifier" -> routes to TreeExplainer
    # explainer, shap_values = mxai_shap_tabular._run_explainer(
    #     model, model_class, TASK_TYPE, instance, X_bg
    # )
    explainer, shap_values = mxai_shap_tabular._run_explainer(
        model, model_class, TASK_TYPE, instance, X_bg
    )
    return shap_values


def explain_mxai_shap_kernel_only(model, X_bg, y_bg, instance, predict_fn):
    """Same _run_explainer(), but with model_class forced to a string that
    matches neither the tree_models nor linear_models lists, so the
    function's own fallback branch runs: shap.KernelExplainer(..., nsamples=100).
    This isolates implementation overhead from algorithm choice -- a fair
    same-algorithm comparison against alibi's KernelShap and interpret's
    ShapKernel (dalex's native 'shap' is a different sampling scheme, not
    literal KernelSHAP, so treat that leg of the comparison as approximate
    even here). Register under method="shap_kernel_only" if this
    as a separate benchmark track alongside the "shap" (as-deployed) one.

    NOTE: this still uses the production nsamples=100. On real data with
    more than a handful of features, alibi/interpret's *default* sample
    count (shap's own 'auto' formula, 2*n_features+2048) ends up far
    larger than 100 -- so this control isolates algorithm choice, but NOT
    sample-budget choice. See explain_mxai_shap_kernel_matched below for
    the version that also controls for that.
    """
    from mxai_handlers import shap_tabular as mxai_shap_tabular
    explainer, shap_values = mxai_shap_tabular._run_explainer(
        model, "CustomBlackBoxModel", TASK_TYPE, instance, X_bg
    )
    return shap_values


def explain_mxai_shap_kernel_matched(model, X_bg, y_bg, instance, predict_fn):
    """Same idea as explain_mxai_shap_kernel_only (forces KernelExplainer),
    but ALSO matches the sample budget alibi/interpret get by default,
    instead of the production nsamples=100. This does NOT modify the
    real mxai_handlers/shap_tabular.py or its nsamples=100 default -- that stays
    exactly as shipped, so the "as-deployed" result (explain_mxai_shap)
    remains honest. This function replicates _run_explainer's own
    predict_fn selection logic and calls shap.KernelExplainer directly,
    here in the benchmark only, with nsamples set to shap's own 'auto'
    formula (2*n_features + 2048) -- the exact number alibi's KernelShap
    and interpret's ShapKernel land on when nothing overrides it, computed
    dynamically from X_bg's actual feature count (so it's correct whether
    testing on 6, 13, or 22 features, not hardcoded to one dataset).

    Use this alongside explain_mxai_shap_kernel_only to separate two
    different questions:
      - kernel_only  (nsamples=100):  is MXAI's engine faster doing LESS
        work than alibi/interpret's default?
      - kernel_matched (nsamples=2*F+2048): is MXAI's engine faster doing
        the SAME amount of work as alibi/interpret's default?
    Only the second one isolates pure implementation efficiency.
    """
    import shap
    n_features = X_bg.shape[1]
    matched_nsamples = 2 * n_features + 2048  # shap's own default 'auto' formula

    if TASK_TYPE == "classification" and hasattr(model, "predict_proba"):
        pred_fn = model.predict_proba
    else:
        pred_fn = model.predict

    explainer = shap.KernelExplainer(pred_fn, X_bg)
    shap_values = explainer.shap_values(instance, nsamples=matched_nsamples)
    return shap_values


def explain_mxai_lime(model, X_bg, y_bg, instance, predict_fn):
    """Calls the real LimeTabularExplainer + _get_predict_fn() from
    lime_tabular.py directly, with identical parameters to production
    (num_features capped at 15, num_samples=1000, random_state=42) --
    file I/O, plotting, and generic.json writing stripped out, matching
    the same Layer-A scope as explain_mxai_shap above.
    """
    from lime import lime_tabular as lime_tabular_lib

    from mxai_handlers import lime_tabular as mxai_lime_tabular

    feature_names = FEATURE_NAMES_OVERRIDE or [f"f{i}" for i in range(X_bg.shape[1])]
    lime_mode = "classification" if TASK_TYPE == "classification" else "regression"

    explainer = lime_tabular_lib.LimeTabularExplainer(
        training_data=X_bg,
        feature_names=feature_names,
        class_names=None,
        categorical_features=CATEGORICAL_FEATURE_INDICES,
        mode=lime_mode,
        random_state=42,
    )
    mxai_predict_fn = mxai_lime_tabular._get_predict_fn(model, TASK_TYPE)
    result = explainer.explain_instance(
        data_row=instance[0],
        predict_fn=mxai_predict_fn,
        num_features=min(15, len(feature_names)),
        num_samples=1000,
    )
    return result


def explain_mxai_lime_matched(model, X_bg, y_bg, instance, predict_fn):
    """Same as explain_mxai_lime, but with num_samples=5000 -- LIME's own
    real default, and what interpret/lime actually runs at (it never
    overrides this). The real mxai_handlers/lime_tabular.py hardcodes
    num_samples=1000 with no override parameter, so -- same reasoning as
    explain_mxai_shap_kernel_matched -- this bypasses that file and calls
    LimeTabularExplainer directly here, using the same
    _get_predict_fn(model, TASK_TYPE) the real code uses, so the only
    thing that changes is the sample count. The production file itself
    is untouched; this is benchmark-only, same as the SHAP matched control.
    """
    from lime import lime_tabular as lime_tabular_lib

    from mxai_handlers import lime_tabular as mxai_lime_tabular

    feature_names = FEATURE_NAMES_OVERRIDE or [f"f{i}" for i in range(X_bg.shape[1])]
    lime_mode = "classification" if TASK_TYPE == "classification" else "regression"

    explainer = lime_tabular_lib.LimeTabularExplainer(
        training_data=X_bg,
        feature_names=feature_names,
        class_names=None,
        categorical_features=CATEGORICAL_FEATURE_INDICES,
        mode=lime_mode,
        random_state=42,
    )
    mxai_predict_fn = mxai_lime_tabular._get_predict_fn(model, TASK_TYPE)
    result = explainer.explain_instance(
        data_row=instance[0],
        predict_fn=mxai_predict_fn,
        num_features=min(15, len(feature_names)),
        num_samples=5000,  # matched to LIME's real default / interpret's actual behavior
    )
    return result


REGISTRY = {
    ("dalex", "shap"): explain_dalex_shap,
    ("alibi", "shap"): explain_alibi_shap,
    ("interpret", "shap"): explain_interpret_shap,
    ("interpret", "lime"): explain_interpret_lime,
    ("mxai", "shap"): explain_mxai_shap,
    ("mxai", "shap_kernel_only"): explain_mxai_shap_kernel_only,
    ("mxai", "shap_kernel_matched"): explain_mxai_shap_kernel_matched,
    ("mxai", "lime"): explain_mxai_lime,
    ("mxai", "lime_matched"): explain_mxai_lime_matched,
}
