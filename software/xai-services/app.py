"""Unified XAI Service - Main Flask Application with MinIO Support
================================================================

Supports two storage modes:
1. Shared Filesystem (Docker volumes) - Default
2. MinIO Object Storage - Production

Date: 2025-02-26
Version: 2.1 - Explainability Validation API with MinIO Support
"""

import logging
import os
import pickle
import tempfile
import time
import traceback
from collections.abc import Callable
from pathlib import Path
from typing import Any

import requests
from dotenv import load_dotenv
from flask import Flask, jsonify, request

from core.minio_adapter import MinIOStorageAdapter

load_dotenv()

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


# ============================================================================
# STORAGE CONFIGURATION
# ============================================================================

STORAGE_MODE = os.getenv('STORAGE_MODE', 'filesystem')  # 'filesystem' or 'minio'

if STORAGE_MODE == 'minio':
    try:
        MINIO_ENABLED = True
        logger.info("📦 MinIO storage mode enabled")
    except ImportError:
        logger.warning("⚠️ MinIO not available, falling back to filesystem mode")
        STORAGE_MODE = 'filesystem'
        MINIO_ENABLED = False
else:
    MINIO_ENABLED = False
    logger.info("📁 Filesystem storage mode enabled")

# ============================================================================
# FLASK APP INITIALIZATION
# ============================================================================

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 500 * 1024 * 1024  # 500MB
app.config['JSON_SORT_KEYS'] = False

# Shared storage directories (used in filesystem mode)
SHARED_DIR = os.getenv('SHARED_DIR', os.path.join(os.getcwd(), 'shared'))
MODELS_DIR = os.path.join(SHARED_DIR, 'models')
UPLOADS_DIR = os.path.join(SHARED_DIR, 'uploads')
OUTPUTS_DIR = os.path.join(SHARED_DIR, 'outputs')

# Callback configuration for Node.js backend
NODEJS_CALLBACK_URL = os.getenv('NODEJS_CALLBACK_URL', None)
ENABLE_CALLBACK = os.getenv('ENABLE_CALLBACK', 'false').lower() == 'true'

if ENABLE_CALLBACK:
    logger.info(f"🔔 Callback enabled: {NODEJS_CALLBACK_URL}")
else:
    logger.info("🔕 Callback disabled")

# Ensure directories exist (filesystem mode)
if STORAGE_MODE == 'filesystem':
    for directory in [SHARED_DIR, MODELS_DIR, UPLOADS_DIR, OUTPUTS_DIR]:
        os.makedirs(directory, exist_ok=True)
        logger.info(f"✅ Directory ready: {directory}")

# ============================================================================
# HANDLER REGISTRY
# ============================================================================

class HandlerRegistry:
    """Registry for XAI method handlers"""

    def __init__(self):
        self._handlers: dict[tuple, Callable] = {}

    def register(self, data_type: str, xai_method: str, handler: Callable):
        """Register a handler"""
        key = (data_type.lower(), xai_method.lower())
        self._handlers[key] = handler
        logger.info(f"📝 Registered handler: {data_type}/{xai_method}")

    def get_handler(self, data_type: str, xai_method: str) -> Callable:
        """Get handler"""
        key = (data_type.lower(), xai_method.lower())

        if key not in self._handlers:
            available = [f"{dt}/{method}" for dt, method in self._handlers.keys()]
            raise ValueError(
                f"No handler for {data_type}/{xai_method}. "
                f"Available: {', '.join(available)}"
            )

        return self._handlers[key]

    def list_handlers(self) -> list:
        """List all handlers"""
        return [
            {'data_type': dt, 'xai_method': method}
            for dt, method in self._handlers.keys()
        ]

registry = HandlerRegistry()


# ============================================================================
# REGISTER HANDLERS
# ============================================================================

def register_all_handlers():
    """Import and register all handlers"""
    # Tabular handlers
    try:
        from xai_methods.tabular.shap_tabular import run_shap_tabular
        registry.register('tabular', 'shap', run_shap_tabular)
    except ImportError as e:
        logger.warning(f"⚠️ Could not import tabular/shap: {e}")

    try:
        from xai_methods.tabular.lime_tabular import run_lime_tabular
        registry.register('tabular', 'lime', run_lime_tabular)
    except ImportError as e:
        logger.warning(f"⚠️ Could not import tabular/lime: {e}")


register_all_handlers()

# ============================================================================
# STORAGE HANDLER
# ============================================================================



class StorageHandler:
    """Abstraction layer for file storage"""

    def __init__(self, mode: str):
        self.mode = mode
        self.minio_adapter = None

        if mode == 'minio' and MINIO_ENABLED:
            self.minio_adapter = MinIOStorageAdapter()

    def prepare_inputs(self, request_data: dict[str, Any]) -> dict[str, Any]:
        """Prepare input files for processing."""
        print('request_data', request_data)

        # Ensure minio_adapter is available
        # Even in filesystem mode, paths may be HTTP URLs that need downloading
        if self.minio_adapter is None:
            self.minio_adapter = MinIOStorageAdapter()

        modified_request = request_data.copy()

        # Download model file — handles HTTP URLs, presigned URLs, proxy URLs, local paths
        if 'model_path' in request_data and request_data['model_path'] is not None:
            modified_request['model_path'] = self.minio_adapter.download_file(
                request_data['model_path']
            )

        # Download data file — same
        if 'data_path' in request_data:
            modified_request['data_path'] = self.minio_adapter.download_file(
                request_data['data_path']
            )

        # ── Filesystem mode: downloads done, no temp output dir needed ────────────
        if self.mode == 'filesystem':
            return modified_request

        # ── MinIO mode: additionally manage temp output dir ───────────────────────
        explanation_id = request_data['explanation_id']
        temp_dir = Path(tempfile.mkdtemp(prefix=f'xai_{explanation_id}_'))
        output_dir = temp_dir / 'outputs'
        output_dir.mkdir(parents=True, exist_ok=True)
        modified_request['output_dir'] = str(output_dir)
        modified_request['_temp_dir'] = str(temp_dir)

        logger.info(f"📥 Downloaded inputs to: {temp_dir}")
        return modified_request

    def handle_outputs(self, request_data: dict[str, Any], results: dict[str, Any]) -> dict[str, Any]:
        """Handle output files."""
        if self.mode == 'filesystem':
            return results

        # MinIO mode - upload results
        explanation_id = request_data['explanation_id']
        output_dir = request_data['output_dir']

        custom_dir = request_data.get('custom_output_dir')
        if custom_dir:
            minio_prefix = custom_dir.strip('/')
            logger.info(f"📁 Using custom output directory: {minio_prefix}")
        else:
            minio_prefix = f"outputs/{explanation_id}"

        # Upload all files in output directory
        uploaded_paths = self.minio_adapter.upload_directory(output_dir, minio_prefix)
        presigned_urls = self.minio_adapter.get_presigned_urls(uploaded_paths)

        # Replace local paths with MinIO paths and add URLs
        modified_results = results.copy()

        if 'visualizations' in results:
            vis_mapping = {}
            for local_path in results['visualizations']:
                filename = Path(local_path).name
                minio_path = f"{minio_prefix}/{filename}"
                if minio_path in presigned_urls:
                    vis_mapping[local_path] = {
                        'minio_path': minio_path,
                        'url': presigned_urls[minio_path]
                    }

            modified_results['visualizations'] = list(vis_mapping.values())

        modified_results['download_urls'] = presigned_urls

        # Cleanup temp directory
        if '_temp_dir' in request_data:
            import shutil
            shutil.rmtree(request_data['_temp_dir'], ignore_errors=True)
            logger.info("🧹 Cleaned up temp directory")

        logger.info(f"📤 Uploaded {len(uploaded_paths)} files to MinIO")
        return modified_results

# ============================================================================
# CALLBACK FUNCTIONS
# ============================================================================

def send_status_callback(explanation_id: str, status: str, error_message: str = None, output_dir: str = None,
                         token=None, parent_id: str = None):
    """Send status update to Node.js backend."""
    logger.info("sending job status to nodeJs server")
    if not ENABLE_CALLBACK or not NODEJS_CALLBACK_URL:
        return
    try:
        standardized_output = get_standardized_files(output_dir)

        #  Extract parent_explanation_id and method from explanation_id
        # explanation_id format: "XAI-041_shap" -> parent: "XAI-041", method: "shap"
        # if '_' in explanation_id:
        #     parent_explanation_id, method = explanation_id.rsplit('_', 1)
        # else:
        #     # Fallback for single-method explanations
        #     parent_explanation_id = explanation_id
        #     method = None

        # TO:
        # In send_status_callback — revert to simple logic, just use parent_id for parent:
        parent_explanation_id = parent_id or explanation_id  # parent_id comes from request

        # Method = everything after parent_explanation_id in the explanation_id
        if parent_explanation_id and explanation_id.startswith(parent_explanation_id + '_'):
            method = explanation_id[len(parent_explanation_id) + 1:]  # Gets 'shap', 'shap_concept' etc
        else:
            method = explanation_id.rsplit('_', 1)[1] if '_' in explanation_id else None

        payload = {
            'explanation_id': explanation_id,  # "XAI-041_shap"
            'parent_explanation_id': parent_explanation_id,  # "XAI-041" - NEW
            'method': method,  # "shap" - NEW
            'status': status,
            'error_message': error_message or '',
            'result': standardized_output
        }

        logger.info(f"📤 Sending callback to Node.js: {NODEJS_CALLBACK_URL}")
        logger.info(f"   Payload: {payload}")
        headers = {'Content-Type': 'application/json'}
        if token:
            headers['Authorization'] = token
        response = requests.post(
            NODEJS_CALLBACK_URL,
            json=payload,
            timeout=10,
            headers=headers
        )
        if response.status_code == 200:
            logger.info(f"✅ Callback successful: {response.json()}")
        else:
            logger.warning(f"⚠️ Callback failed: {response.status_code} - {response.text}")
    except Exception as e:
        logger.error(f"❌ Callback error: {e}")


# ============================================================================
# EXPLAINABILITY VALIDATION FUNCTIONS
# ============================================================================




def validate_model_for_explainability(file_path: str, filename: str) -> dict:
    """Validate model file for explainability requirements using REAL model introspection.

    Loads and analyzes the actual model structure instead of guessing from filenames.
    Currently supports deep analysis for .pkl files only.
    """
    filename_lower = filename.lower()
    detected_info = {
        "framework": "unknown",
        "preprocessing": "unknown",
        "class_labels": "unknown",
        "input_size": "unknown",
        "model_type": "unknown",
        "data_types_supported": []
    }

    available_metadata = []
    missing_metadata = []
    explainability_requirements = []

    print(f"🔍 Deep model introspection: {filename}")

    # DEEP ANALYSIS FOR PKL FILES
    if filename_lower.endswith('.pkl') or filename_lower.endswith('.joblib'):
        try:
            pkl_analysis = analyze_pkl_model_deep(file_path)
            detected_info.update(pkl_analysis["detected_info"])
            available_metadata.extend(pkl_analysis["available_metadata"])
            missing_metadata.extend(pkl_analysis["missing_metadata"])
            explainability_requirements.extend(pkl_analysis["requirements"])

            print("📦 PKL Analysis Complete:")
            print(f"   Framework: {detected_info['framework']}")
            print(f"   Data Types: {detected_info['data_types_supported']}")
            print(f"   Model Type: {detected_info['model_type']}")

        except Exception as e:
            print(f"❌ PKL analysis failed: {e}")
            missing_metadata.extend(["framework", "model_structure", "data_compatibility"])
            explainability_requirements.append({
                "requirement": "pkl_analysis_failed",
                "level": "BLOCKER",
                "description": f"Could not analyze PKL model: {e!s}",
                "impact": "🚫 Cannot determine model capabilities",
                "solutions": [
                    "Ensure PKL file contains a valid model",
                    "Check if model uses supported libraries (sklearn, xgboost, etc.)",
                    "Try re-saving the model with current library versions"
                ]
            })

    # BASIC ANALYSIS FOR OTHER FORMATS (unchanged for now)
    elif filename_lower.endswith(('.h5', '.keras', '.pb')):
        detected_info["framework"] = "tensorflow"
        detected_info["model_type"] = "keras"
        detected_info["data_types_supported"] = ["image", "tabular"]
        available_metadata.append("framework")

        # Add requirements for TensorFlow models
        missing_metadata.extend(["preprocessing", "class_labels"])
        explainability_requirements.extend([
            {
                "requirement": "tensorflow_preprocessing",
                "level": "HIGH",
                "description": "TensorFlow model preprocessing parameters needed",
                "impact": "⚠️ Wrong preprocessing → incorrect explanations",
                "solutions": ["Provide preprocessing metadata", "Configure input normalization"]
            },
            {
                "requirement": "tensorflow_labels",
                "level": "MEDIUM",
                "description": "Class labels needed for interpretable results",
                "impact": "📊 Explanations show indices instead of class names",
                "solutions": ["Provide class labels mapping", "Use standard dataset labels"]
            }
        ])

    elif filename_lower.endswith(('.pth', '.pt')):
        detected_info["framework"] = "pytorch"
        detected_info["model_type"] = "pytorch"
        detected_info["data_types_supported"] = ["image", "tabular"]
        available_metadata.append("framework")

        missing_metadata.extend(["preprocessing", "class_labels"])
        explainability_requirements.extend([
            {
                "requirement": "pytorch_preprocessing",
                "level": "HIGH",
                "description": "PyTorch model preprocessing parameters needed",
                "impact": "⚠️ Wrong preprocessing → incorrect explanations",
                "solutions": ["Provide preprocessing metadata", "Configure tensor transforms"]
            }
        ])

    elif filename_lower.endswith('.zip'):
        zip_info = analyze_zip_contents_lightweight(file_path)
        detected_info["framework"] = zip_info.get("framework", "unknown")
        detected_info["model_type"] = zip_info.get("model_type", "unknown")
        detected_info["data_types_supported"] = ["image", "tabular"]  # Assume both
        if detected_info["framework"] != "unknown":
            available_metadata.append("framework")

    else:
        missing_metadata.append("framework")
        explainability_requirements.append({
            "requirement": "unsupported_format",
            "level": "BLOCKER",
            "description": "Unsupported model file format",
            "impact": "🚫 Cannot load model for analysis",
            "solutions": [
                "Convert to supported format: .pkl (sklearn), .h5 (TensorFlow), .pth (PyTorch)",
                "Upload model in standard format"
            ]
        })

    # Calculate readiness based on requirements
    has_blockers = any(req["level"] == "BLOCKER" for req in explainability_requirements)
    has_high_issues = any(req["level"] == "HIGH" for req in explainability_requirements)
    has_medium_issues = any(req["level"] == "MEDIUM" for req in explainability_requirements)

    if has_blockers:
        readiness_level = "not_ready"
        readiness_score = 0.1
    elif has_high_issues:
        readiness_level = "needs_configuration"
        readiness_score = 0.4
    elif has_medium_issues:
        readiness_level = "needs_configuration"
        readiness_score = 0.7
    else:
        readiness_level = "ready"
        readiness_score = 1.0

    is_ready = readiness_level == "ready"

    print("✅ Deep model validation complete:")
    print(f"   Available: {available_metadata}")
    print(f"   Missing: {missing_metadata}")
    print(f"   Readiness: {readiness_level} ({readiness_score:.1%})")

    return {
        "explainability_ready": is_ready,
        "readiness_level": readiness_level,
        "readiness_score": readiness_score,
        "detected_info": detected_info,
        "available_metadata": available_metadata,
        "missing_metadata": missing_metadata,
        "requirements": explainability_requirements,
        "summary": generate_readiness_summary(readiness_level, available_metadata, missing_metadata, explainability_requirements)
    }

def get_standardized_files(output_dict):
    """Converts {'path/file.ext': 'url'} into
    [{'fileName': 'file.ext', 'url': 'url', 'extension': 'ext', 'fullPath': 'path/file.ext'}]
    """
    standardized_files = []
    if not isinstance(output_dict, dict):
        return []

    for path, url in output_dict.items():
        file_name = os.path.basename(path)
        extension = file_name.split('.')[-1] if '.' in file_name else ''

        standardized_files.append({
            "file_name": file_name,
            "url": url,
            "extension": extension,
            "file_path": path
        })
    return standardized_files

def analyze_pkl_model_deep(pkl_path: str) -> dict:
    """Inspect a pickled model bundle and return its metadata (type, features, task)."""
    # ── Peek at data_type ─────────────────────────────────────────────────────
    try:
        import joblib
        try:
            _peek = joblib.load(pkl_path)
        except Exception:
            with open(pkl_path, 'rb') as _f:
                _peek = pickle.load(_f)
        if isinstance(_peek, dict):
            if 'data_type' in _peek:
                _data_type = _peek['data_type']
            elif 'preprocessor' in _peek or (
                    'metadata' in _peek and 'task_type' in _peek.get('metadata', {})
            ):
                _data_type = 'tabular'
            elif 'model_name' in _peek and 'metadata' in _peek and \
                    'labels' in _peek.get('metadata', {}):  # ← text detection
                _data_type = 'text'
            elif 'feature_names' in _peek and 'target_column' in _peek:
                _data_type = 'timeseries'
            else:
                _data_type = 'image'
        else:
            _data_type = 'image'

    except Exception:
        _data_type = 'image'



    # ── Default missing keys differ by data type ──────────────────────────────
    if _data_type == 'timeseries':
        _default_missing = ["framework", "feature_names", "feature_engineering"]
    elif _data_type == 'tabular':
        _default_missing = ["framework"]  # tabular validates via analyze_tabular_bundle
    elif _data_type == 'text':
        task_type = _peek.get('metadata', {}).get('task_type', 'classification')
        if task_type == 'generation':
            _default_missing = ["model_arch", "gen_max_length"]
        else:
            _default_missing = ["model_name", "metadata.labels"]
    else:
        _default_missing = ["framework", "preprocessing", "class_labels"]  # image

    result = {
        "detected_info": {
            "framework": "unknown",
            "model_type": "unknown",
            "data_types_supported": [],
            "class_labels": "unknown"
        },
        "available_metadata": [],
        "missing_metadata": _default_missing,
        "requirements": []
    }

    try:
        logger.info(f"📂 Loading PKL model: {pkl_path}")
        import joblib
        try:
            model_data = joblib.load(pkl_path)
        except Exception:
            with open(pkl_path, 'rb') as f:
                model_data = pickle.load(f)

        if isinstance(model_data, dict):
            analysis = analyze_model_bundle(model_data)
            result["detected_info"].update(analysis)

            if analysis.get("framework") != "unknown":
                result["available_metadata"].append("framework")
                if "framework" in result["missing_metadata"]:
                    result["missing_metadata"].remove("framework")

            if analysis.get("class_labels"):
                result["available_metadata"].append("class_labels")
                if "class_labels" in result["missing_metadata"]:
                    result["missing_metadata"].remove("class_labels")

            if analysis.get("preprocessing") == "included":
                result["available_metadata"].append("preprocessing")
                if "preprocessing" in result["missing_metadata"]:
                    result["missing_metadata"].remove("preprocessing")

            if _data_type == 'timeseries':
                missing_keys = analysis.get("missing_keys", [])
                if not missing_keys:
                    result["available_metadata"].extend(["feature_names", "feature_engineering"])
                    for k in ["feature_names", "feature_engineering"]:
                        if k in result["missing_metadata"]:
                            result["missing_metadata"].remove(k)
                else:
                    result["requirements"].extend([{
                        "requirement": k,
                        "level": "BLOCKER",
                        "description": f"Bundle missing required key: {k}",
                        "impact": "Cannot run timeseries XAI without this field",
                        "solutions": [
                            "Re-encode your model using the timeseries encoder notebook",
                            f"Ensure '{k}' is included in your PKL bundle"
                        ]
                    } for k in missing_keys])

            if _data_type == 'tabular':
                missing_keys = analysis.get("missing_keys", [])
                if not missing_keys:
                    # Bundle is complete — clear all missing metadata
                    result["missing_metadata"] = []
                else:
                    result["requirements"].extend([{
                        "requirement": k,
                        "level": "BLOCKER",
                        "description": f"Bundle missing required key: {k}",
                        "impact": "Cannot run tabular XAI without this field",
                        "solutions": [
                            "Re-run the Colab training template",
                            f"Ensure '{k}' is included in your PKL bundle"
                        ]
                    } for k in missing_keys])

            if _data_type == 'text':
                missing_keys = analysis.get("missing_keys", [])
                if not missing_keys:
                    result["missing_metadata"] = []
                else:
                    result["requirements"].extend([{
                        "requirement": k,
                        "level": "BLOCKER",
                        "description": f"Bundle missing required key: {k}",
                        "impact": "Cannot run text XAI without this field",
                        "solutions": [
                            "Ensure 'model_name' is the HuggingFace model ID string",
                            "Ensure metadata contains task_type, model_class, and labels"
                        ]
                    } for k in missing_keys])

        data_types = determine_data_compatibility(result["detected_info"])
        result["detected_info"]["data_types_supported"] = data_types

        if not result["missing_metadata"]:
            result["requirements"] = []
        else:
            for missing in result["missing_metadata"]:
                result["requirements"].append({
                    "requirement": missing,
                    "level": "HIGH",
                    "description": f"Missing {missing} metadata",
                    "impact": "⚠️ Validation incomplete",
                    "solutions": ["Ensure your Colab script includes this key"]
                })

    except Exception as e:
        logger.error(f"❌ PKL analysis error: {e}")
        result["requirements"].append({
            "requirement": "pkl_loading_failed",
            "level": "BLOCKER",
            "description": f"Could not load PKL file: {e!s}",
            "impact": "🚫 Cannot analyze model structure",
            "solutions": ["Check for library version mismatches"]
        })

    print(f"DEBUG _data_type detected: {_data_type}")

    return result

def analyze_sklearn_model(model) -> dict:
    """Analyze sklearn or sklearn-compatible model."""
    info = {
        "framework": "scikit-learn",
        "model_type": type(model).__name__,
        "n_features": "unknown",
        "n_classes": "unknown"
    }

    # Get model class name
    model_class = model.__class__.__name__
    print(f"🧠 Sklearn model detected: {model_class}")

    # Feature information
    if hasattr(model, 'n_features_in_'):
        info["n_features"] = model.n_features_in_
        print(f"📊 Features: {info['n_features']}")
    elif hasattr(model, 'feature_names_in_'):
        info["feature_names"] = list(model.feature_names_in_)
        info["n_features"] = len(model.feature_names_in_)

    # Class information (for classifiers)
    if hasattr(model, 'classes_'):
        info["n_classes"] = len(model.classes_)
        info["class_labels"] = list(model.classes_)
        print(f"🏷️ Classes: {info['n_classes']} classes")

    # Check for specific model types that need preprocessing
    if any(name in model_class.lower() for name in ['svm', 'logistic', 'neural', 'mlp']):
        info["needs_scaling"] = True

    return info

def analyze_model_bundle(model_dict) -> dict:
    """Route a loaded model bundle to the analyzer for its data_type and return its metadata."""
    # Route to correct analyzer based on data_type explicitly saved in bundle
    data_type = model_dict.get('data_type', 'image')

    if data_type == 'timeseries':
        return analyze_timeseries_bundle(model_dict)

    if data_type == 'tabular':
        return analyze_tabular_bundle(model_dict)

    if data_type == 'text':
        return analyze_text_bundle(model_dict)

    # Image path (existing logic, unchanged)
    info = {
        "framework": "pytorch",
        "model_type": "resnet",
        "data_types_supported": ["image"]
    }

    if 'model_config' in model_dict:
        config = model_dict['model_config']
        info["class_labels"] = config.get('id2label')

    if 'processor_config' in model_dict:
        info["preprocessing"] = "included"
        info["input_size"] = model_dict['processor_config'].get('size', 224)

    return info


def analyze_timeseries_bundle(model_dict) -> dict:
    """Validate a timeseries PKL bundle from the timeseries encoder notebook."""
    info = {
        "framework": model_dict.get('model_type', 'unknown'),
        "model_type": model_dict.get('model_type', 'unknown'),
        "data_types_supported": ["timeseries"],
        "data_type": "timeseries",
    }

    # Check all required bundle keys
    required_keys = ['model', 'data_type', 'model_type', 'feature_names',
                     'target_column', 'date_column', 'freq']
    missing = [k for k in required_keys if k not in model_dict]

    # Check metadata.feature_engineering
    meta = model_dict.get('metadata', {})
    if 'feature_engineering' not in meta:
        missing.append('metadata.feature_engineering')

    # Prophet: must have xai_method = decomposition
    if model_dict.get('model_type') == 'prophet':
        if meta.get('xai_method') != 'decomposition':
            missing.append('metadata.xai_method (must be decomposition for prophet)')

    # Keras LSTM: warn if lstm_config missing (not a blocker, has defaults)
    if model_dict.get('model_type') == 'keras':
        if 'lstm_config' not in meta:
            logger.warning("Timeseries LSTM bundle missing metadata.lstm_config "
                           "-- will use default lookback=10, input_type=3d_sequence")

    info["missing_keys"] = missing
    info["feature_names"] = model_dict.get('feature_names', [])
    info["target_column"] = model_dict.get('target_column')
    info["date_column"] = model_dict.get('date_column')
    info["freq"] = model_dict.get('freq')

    # Mark preprocessing included if bundle is complete
    if not missing:
        info["preprocessing"] = "included"
        info["class_labels"] = "n/a (timeseries)"

    return info

def analyze_tabular_bundle(model_dict) -> dict:
    """Validate a tabular PKL bundle from the standard training template."""
    meta = model_dict.get('metadata', {})

    info = {
        "framework": "scikit-learn",
        "model_type": meta.get('model_class', model_dict.get('model_type', 'unknown')),
        "data_types_supported": ["tabular"],
        "data_type": "tabular",
    }

    # Required keys for new contract
    required_keys = ['model', 'preprocessor', 'metadata', 'background_data']
    # Required metadata keys
    required_meta = ['task_type', 'model_class', 'feature_names', 'target_column']

    missing = [k for k in required_keys if k not in model_dict]
    missing += [f"metadata.{k}" for k in required_meta if k not in meta]

    # Legacy bundle (scaler + label_encoders) — warn but don't block
    if 'preprocessor' not in model_dict and 'scaler' in model_dict:
        missing = [m for m in missing if m != 'preprocessor']  # remove preprocessor from blockers
        logger.warning("Tabular bundle uses legacy format (scaler + label_encoders). "
                       "Works but recommend repackaging with standard training template.")

    info["missing_keys"] = missing
    info["feature_names"] = meta.get('feature_names', model_dict.get('feature_names', []))
    info["target_column"] = meta.get('target_column')
    info["task_type"] = meta.get('task_type', 'unknown')

    if not missing:
        info["preprocessing"] = "included"
        info["class_labels"] = (
            str(meta.get('class_labels')) if meta.get('class_labels')
            else "n/a (regression)"
        )

    return info


def analyze_text_bundle(model_dict) -> dict:
    """Validate a text PKL bundle — supports both classification and generation."""
    meta = model_dict.get('metadata', {})
    task_type = meta.get('task_type', 'classification')

    info = {
        "framework":            "huggingface",
        "model_type":           meta.get('model_class', model_dict.get('model_type', 'unknown')),
        "data_types_supported": ["text"],
        "data_type":            "text",
        "task_type":            task_type,
    }

    # ── Classification bundle (shap_classify) ────────────────────────────────

    required_keys = ['model_name', 'metadata']
    required_meta = ['task_type', 'model_class', 'labels']

    missing  = [k for k in required_keys if k not in model_dict]
    missing += [f"metadata.{k}" for k in required_meta if k not in meta]

    info["missing_keys"] = missing
    info["model_name"]   = model_dict.get('model_name', 'unknown')
    info["labels"]       = meta.get('labels', [])

    if not missing:
        info["preprocessing"] = "included"
        info["class_labels"]  = str(meta.get('labels', []))

    return info

def determine_data_compatibility(model_info) -> list:
    """Determine what data types the model can handle based on its structure.

    Returns list of supported types: ['image', 'tabular', 'timeseries', 'text']
    """
    supported_types = []
    model_type = model_info.get("model_type", "").lower()
    n_features = model_info.get("n_features", 0)

    # Tabular data compatibility (most models support this)
    if model_info["framework"] in ["scikit-learn", "xgboost", "catboost"]:
        supported_types.append("tabular")

    # Image data compatibility (high dimensional input)
    if isinstance(n_features, int) and n_features > 1000:
        # High dimensional models might support flattened images
        supported_types.append("image")

    # Time series compatibility
    if any(name in model_type for name in ['lstm', 'rnn', 'arima', 'prophet']):
        supported_types.append("timeseries")
    elif model_info["framework"] == "scikit-learn":
        # Most sklearn models can handle time series as tabular data
        supported_types.append("timeseries")

    # Special cases
    if 'cnn' in model_type or 'convol' in model_type:
        supported_types.extend(["image"])
    elif 'forest' in model_type or 'tree' in model_type:
        supported_types.extend(["tabular", "timeseries"])

    return list(set(supported_types))  # Remove duplicates

def validate_model_filename_only(filename: str) -> dict:
    """Lightweight validation using filename patterns only.
    Perfect for MinIO scenarios where you don't want to download files.
    """
    filename_lower = filename.lower()
    detected_info = {
        "framework": "unknown",
        "preprocessing": "unknown",
        "class_labels": "unknown",
        "input_size": "unknown",
        "model_type": "unknown"
    }

    available_metadata = []
    missing_metadata = []
    explainability_requirements = []

    print(f"🔍 Filename-only validation: {filename}")

    # REQUIREMENT 1: Framework detection
    if filename_lower.endswith(('.h5', '.keras', '.pb')):
        detected_info["framework"] = "tensorflow"
        detected_info["model_type"] = "keras"
        available_metadata.append("framework")

    elif filename_lower.endswith(('.pth', '.pt')):
        detected_info["framework"] = "pytorch"
        detected_info["model_type"] = "pytorch"
        available_metadata.append("framework")

    elif filename_lower.endswith('.pkl'):
        detected_info["framework"] = "scikit-learn"
        detected_info["model_type"] = "pickle"
        available_metadata.append("framework")

    elif filename_lower.endswith('.zip'):
        detected_info["framework"] = "tensorflow"  # Assume TensorFlow SavedModel
        detected_info["model_type"] = "saved_model"
        available_metadata.append("framework")

    else:
        missing_metadata.append("framework")
        explainability_requirements.append({
            "requirement": "model_framework",
            "level": "BLOCKER",
            "description": "Cannot determine framework from filename",
            "impact": "🚫 Cannot load model - explainability impossible",
            "solutions": [
                "Rename file with proper extension: .h5 (TensorFlow), .pth (PyTorch), .pkl (Scikit-learn)",
                "Use supported model format"
            ]
        })

    # REQUIREMENT 2: Preprocessing detection
    imagenet_patterns = [
        'imagenet', 'resnet', 'vgg', 'inception', 'mobilenet', 'efficientnet',
        'densenet', 'alexnet', 'squeezenet', 'xception', 'nasnet'
    ]

    if any(pattern in filename_lower for pattern in imagenet_patterns):
        detected_info["preprocessing"] = "imagenet"
        detected_info["input_size"] = "224x224"
        available_metadata.extend(["preprocessing", "input_size"])
    else:
        missing_metadata.append("preprocessing")
        explainability_requirements.append({
            "requirement": "preprocessing_method",
            "level": "HIGH",
            "description": "Cannot determine preprocessing from filename",
            "impact": "⚠️ May produce incorrect explanations",
            "solutions": [
                "Include architecture in filename (e.g., 'resnet50_model.h5')",
                "Provide metadata.json with preprocessing details",
                "Configure manually in UI"
            ]
        })

    # REQUIREMENT 3: Class labels
    if any(pattern in filename_lower for pattern in imagenet_patterns):
        detected_info["class_labels"] = "imagenet"
        available_metadata.append("class_labels")
    else:
        missing_metadata.append("class_labels")
        explainability_requirements.append({
            "requirement": "class_labels",
            "level": "MEDIUM",
            "description": "Cannot determine class labels from filename",
            "impact": "📊 Explanations will show indices instead of class names",
            "solutions": [
                "Use ImageNet model (automatic labels)",
                "Provide labels.json file",
                "Configure class names manually"
            ]
        })

    # Calculate readiness
    has_blockers = any(req["level"] == "BLOCKER" for req in explainability_requirements)
    has_high_issues = any(req["level"] == "HIGH" for req in explainability_requirements)
    has_medium_issues = any(req["level"] == "MEDIUM" for req in explainability_requirements)

    if has_blockers:
        readiness_level = "not_ready"
        readiness_score = 0.1
    elif has_high_issues:
        readiness_level = "needs_configuration"
        readiness_score = 0.4
    elif has_medium_issues:
        readiness_level = "needs_configuration"
        readiness_score = 0.7
    else:
        readiness_level = "ready"
        readiness_score = 1.0

    return {
        "explainability_ready": readiness_level == "ready",
        "readiness_level": readiness_level,
        "readiness_score": readiness_score,
        "detected_info": detected_info,
        "available_metadata": available_metadata,
        "missing_metadata": missing_metadata,
        "requirements": explainability_requirements,
        "summary": generate_readiness_summary(readiness_level, available_metadata, missing_metadata, explainability_requirements)
    }

def analyze_zip_contents_lightweight(zip_path: str) -> dict:
    """Lightweight ZIP analysis - filename patterns only."""
    import zipfile

    result = {
        "framework": "unknown",
        "model_type": "zip_archive"
    }

    try:
        with zipfile.ZipFile(zip_path, 'r') as zip_ref:
            file_list = zip_ref.namelist()

            # Look for TensorFlow SavedModel
            if any('saved_model.pb' in f for f in file_list):
                result["framework"] = "tensorflow"
                result["model_type"] = "saved_model"

            # Look for PyTorch files
            elif any(f.endswith(('.pth', '.pt')) for f in file_list):
                result["framework"] = "pytorch"
                result["model_type"] = "pytorch"

            # Look for Keras files
            elif any(f.endswith('.h5') for f in file_list):
                result["framework"] = "tensorflow"
                result["model_type"] = "keras"

            # Look for TensorFlow Lite files
            elif any(f.endswith('.tflite') for f in file_list):
                result["framework"] = "tensorflow"
                result["model_type"] = "tflite"

            print(f"📦 ZIP analyzed: {result['framework']}/{result['model_type']}")
            print(f"   Files found: {len(file_list)} files")
            print(f"   Sample files: {file_list[:5]}")  # Show first 5 files for debugging

    except Exception as e:
        print(f"⚠️ ZIP analysis failed: {e}")

    return result

def generate_readiness_summary(readiness_level: str, available: list, missing: list, requirements: list) -> dict:
    """Generate user-friendly readiness summary."""
    # Count requirement levels
    blockers = len([r for r in requirements if r.get("level") == "BLOCKER"])
    high_issues = len([r for r in requirements if r.get("level") == "HIGH"])
    medium_issues = len([r for r in requirements if r.get("level") == "MEDIUM"])

    if readiness_level == "ready":
        return {
            "status": "✅ Ready for XAI Explanations",
            "message": "All required metadata detected. Model ready for explainability analysis.",
            "next_steps": [
                "Upload dataset/image for analysis",
                "Select XAI method (SHAP recommended)",
                "Configure explanation parameters",
                "Generate explanations"
            ]
        }

    elif readiness_level == "needs_configuration":
        issues_text = []
        if high_issues > 0:
            issues_text.append(f"{high_issues} high-impact issue(s)")
        if medium_issues > 0:
            issues_text.append(f"{medium_issues} usability issue(s)")

        return {
            "status": "⚙️ Configuration Required",
            "message": f"Model framework detected but {', '.join(issues_text)} need attention.",
            "next_steps": [
                "Review requirements below by priority level",
                "Option 1: Upload metadata.json with missing information",
                "Option 2: Configure missing items manually",
                "Test configuration before generating explanations"
            ]
        }

    else:  # not_ready
        return {
            "status": "❌ Cannot Proceed",
            "message": f"{blockers} blocking issue(s) prevent explainability. Manual intervention required.",
            "next_steps": [
                "Fix blocking requirements first (marked 🚫)",
                "Ensure model file uses supported format",
                "Consider using ImageNet model for quick setup",
                "Contact support if file format should be supported"
            ]
        }

# ============================================================================
# MODEL VALIDATION API ENDPOINTS
# ============================================================================

@app.route('/api/v1/detect-model-metadata', methods=['POST'])
def detect_model_metadata():
    """Validate model for explainability requirements using file upload.

    Content-Type: multipart/form-data
    Payload: model_file (file upload)

    Returns explainability validation results.
    """
    try:
        if 'model_file' not in request.files:
            return jsonify({
                "success": False,
                "error": "No model file provided",
                "explainability_ready": False,
                "readiness_level": "not_ready",
                "missing_metadata": ["model_file"],
                "requirements": [{
                    "requirement": "model_file_upload",
                    "level": "BLOCKER",
                    "description": "Model file must be uploaded",
                    "impact": "🚫 Cannot analyze without model file",
                    "solutions": ["Upload a model file (.h5, .pth, .pkl, or .zip)"]
                }]
            }), 400

        model_file = request.files['model_file']
        if model_file.filename == '':
            return jsonify({
                "success": False,
                "error": "No file selected",
                "explainability_ready": False,
                "readiness_level": "not_ready"
            }), 400

        # Save temporarily for analysis
        with tempfile.NamedTemporaryFile(delete=False, suffix=Path(model_file.filename).suffix) as tmp_file:
            model_file.save(tmp_file.name)
            temp_path = tmp_file.name

        try:
            # Validate for explainability requirements
            validation_result = validate_model_for_explainability(temp_path, model_file.filename)

            logger.info(f"✅ Model validation: {validation_result['readiness_level']} ({validation_result['readiness_score']:.1%})")

            return jsonify({
                "success": True,
                "validation_method": "file_upload",
                **validation_result
            })

        finally:
            if os.path.exists(temp_path):
                os.unlink(temp_path)

    except Exception as e:
        logger.error(f"❌ Model validation error: {e}")
        traceback.print_exc()

        return jsonify({
            "success": False,
            "error": str(e),
            "explainability_ready": False,
            "readiness_level": "not_ready",
            "missing_metadata": ["framework", "preprocessing", "class_labels"],
            "requirements": [{
                "requirement": "validation_failed",
                "level": "BLOCKER",
                "description": "Model validation failed due to system error",
                "impact": "🚫 Cannot proceed with analysis",
                "solutions": ["Check file format and try again", "Upload supported model type", "Contact support"]
            }]
        }), 500


@app.route('/api/v1/validate-model-metadata', methods=['POST'])
def validate_model_metadata():
    """Validate model for explainability requirements using MinIO URL.

    Content-Type: application/json
    Payload:
    {
        "model_path": "models/resnet50_imagenet.h5",  // MinIO object path
        "filename": "resnet50_imagenet.h5",          // Optional, extracted from path if not provided
        "deep_analysis": false                        // Optional, default: false (filename only)
    }

    Returns explainability validation results.
    """
    try:
        request_data = request.get_json()

        if not request_data:
            return jsonify({
                "success": False,
                "error": "No JSON payload provided",
                "explainability_ready": False,
                "readiness_level": "not_ready"
            }), 400

        # Extract MinIO path
        model_path = request_data.get('model_path')
        if not model_path:
            return jsonify({
                "success": False,
                "error": "model_path is required",
                "explainability_ready": False,
                "readiness_level": "not_ready",
                "missing_metadata": ["model_path"],
                "requirements": [{
                    "requirement": "model_path",
                    "level": "BLOCKER",
                    "description": "MinIO model path must be provided",
                    "impact": "🚫 Cannot analyze without model path",
                    "solutions": ["Provide valid MinIO model path (e.g., 'models/my_model.h5')"]
                }]
            }), 400

        # Get filename (use from request or extract from path)
        filename = request_data.get('filename')
        if not filename:
            # Extract filename from URL - decode if base64 encoded
            try:
                import base64
                import urllib.parse

                # Check if this looks like a base64-encoded URL
                if len(model_path) > 100 and not model_path.startswith('http'):
                    # It's likely base64 encoded
                    try:
                        decoded_url = base64.b64decode(model_path).decode('utf-8')
                        logger.info(f"🔗 Decoded base64 URL: {decoded_url}")

                        # Parse the URL to get the actual filename
                        parsed_url = urllib.parse.urlparse(decoded_url)
                        path_part = parsed_url.path.split('?')[0]  # Remove query params
                        filename = os.path.basename(path_part)
                        logger.info(f"📝 Extracted filename from decoded URL: {filename}")

                    except Exception as decode_error:
                        logger.warning(f"⚠️ Base64 decode failed: {decode_error}")
                        # Try to extract from the model_path directly
                        filename = model_path.split('/')[-1]

                elif model_path.startswith('http'):
                    # It's a direct URL, extract filename from path
                    parsed_url = urllib.parse.urlparse(model_path)
                    path_part = parsed_url.path.split('?')[0]  # Remove query params
                    filename = os.path.basename(path_part)
                    logger.info(f"📝 Extracted filename from URL: {filename}")

                else:
                    # Just a regular path
                    filename = model_path.split('/')[-1]

            except Exception as e:
                logger.warning(f"⚠️ Could not extract filename, using model_path: {e}")
                filename = model_path

        logger.info(f"🔍 Validating model from MinIO: {model_path}")
        logger.info(f"📝 Using filename: {filename}")

        # OPTION 1: Lightweight validation (filename only - RECOMMENDED)
        if not request_data.get('deep_analysis', False):
            validation_result = validate_model_filename_only(filename)

            logger.info(f"✅ Filename validation: {validation_result['readiness_level']} ({validation_result['readiness_score']:.1%})")

            return jsonify({
                "success": True,
                "validation_method": "filename_only",
                "model_path": model_path,
                "extracted_filename": filename,  # Show what filename was used
                **validation_result
            })

        # OPTION 2: Deep analysis (download and inspect file)
        else:
            # Download file from MinIO for analysis
            storage_handler = StorageHandler(STORAGE_MODE)
            if not storage_handler.minio_adapter:
                return jsonify({
                    "success": False,
                    "error": "MinIO not configured for deep analysis",
                    "explainability_ready": False,
                    "readiness_level": "not_ready"
                }), 500

            try:
                # Download file temporarily
                local_path = storage_handler.minio_adapter.download_file(model_path)
                logger.info(f"📥 Downloaded model to: {local_path}")

                # Validate using the full analysis with the LOCAL file path, not the filename
                validation_result = validate_model_for_explainability(local_path, filename)

                logger.info(f"✅ Deep validation: {validation_result['readiness_level']} ({validation_result['readiness_score']:.1%})")

                return jsonify({
                    "success": True,
                    "validation_method": "deep_analysis",
                    "model_path": model_path,
                    "extracted_filename": filename,  # Show what filename was used
                    "local_file_analyzed": os.path.basename(local_path),  # Show what file was actually analyzed
                    **validation_result
                })

            except Exception as e:
                logger.error(f"❌ Failed to download from MinIO: {e}")
                return jsonify({
                    "success": False,
                    "error": f"Failed to access model in MinIO: {e!s}",
                    "explainability_ready": False,
                    "readiness_level": "not_ready"
                }), 500

    except Exception as e:
        logger.error(f"❌ Model validation error: {e}")
        traceback.print_exc()

        return jsonify({
            "success": False,
            "error": str(e),
            "explainability_ready": False,
            "readiness_level": "not_ready",
            "requirements": [{
                "requirement": "validation_failed",
                "level": "BLOCKER",
                "description": "Model validation failed due to system error",
                "impact": "🚫 Cannot proceed with analysis",
                "solutions": ["Check MinIO path and try again", "Contact support"]
            }]
        }), 500

# ============================================================================
# MAIN API ENDPOINTS (UNCHANGED)
# ============================================================================

@app.route('/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'service': 'Unified XAI Service',
        'version': '2.1',
        'storage_mode': STORAGE_MODE,
        'minio_enabled': MINIO_ENABLED
    })

@app.route('/api/xai/methods', methods=['GET'])
def list_methods():
    """List available XAI methods"""
    return jsonify({
        'available_methods': registry.list_handlers(),
        'storage_mode': STORAGE_MODE
    })


@app.route('/api/xai/explain', methods=['POST'])
def explain():
    """Main XAI explanation endpoint with integrated model validation."""
    start_time = time.time()
    storage_handler = None

    try:
        request_data = request.get_json()

        if not request_data:
            return jsonify({'error': 'No JSON data provided'}), 400

        focus = request_data.get('focus', {})
        focus_type = focus.get('type', 'latest')

        callback_token = request_data.get('token')



        # Validate required fields
        required_fields = ['explanation_id', 'data_type', 'xai_method', 'data_path']
        for field in required_fields:
            if field not in request_data:
                return jsonify({'error': f'Missing required field: {field}'}), 400

        explanation_id = request_data['explanation_id']
        data_type = request_data['data_type']
        xai_method = request_data['xai_method']

        logger.info(f"\n{'=' * 80}")
        logger.info(f"  New XAI Request: {explanation_id}")
        logger.info(f"   Type: {data_type}/{xai_method}")
        logger.info(f"   Storage: {STORAGE_MODE}")

        if 'output_dir' in request_data:
            custom_dir = request_data['output_dir'].strip('/')
            logger.info(f"Custom output dir: {custom_dir}")
        else:
            logger.info(f"Output dir: outputs/{explanation_id}")

        logger.info(f"{'=' * 80}\n")

        # Initialize storage handler
        storage_handler = StorageHandler(STORAGE_MODE)

        # Prepare inputs
        processed_request = storage_handler.prepare_inputs(request_data)

        print('processed_request', processed_request)

        if 'output_dir' in request_data:
            processed_request['custom_output_dir'] = request_data['output_dir'].strip('/')

        # Set output directory
        if 'output_dir' not in processed_request:
            if STORAGE_MODE == 'filesystem':
                output_dir = Path(OUTPUTS_DIR) / explanation_id
                output_dir.mkdir(parents=True, exist_ok=True)
                processed_request['output_dir'] = str(output_dir)

        # ============================================================================
        # MODEL VALIDATION (NEW) - Validate model before processing
        # ============================================================================

        skip_validation = (
                data_type == 'text' and xai_method == 'shap_classify'
        )
        if 'model_path' in processed_request and processed_request['model_path'] is not None and not skip_validation:
            model_path = processed_request['model_path']
            logger.info(f"Validating model for explainability: {model_path}")

            try:
                # Extract filename from the downloaded model path
                filename = os.path.basename(model_path)

                # If we have a local downloaded file, use deep analysis
                validation_result = validate_model_for_explainability(model_path, filename)

                logger.info(f"Model validation result: {validation_result['readiness_level']} ({validation_result['readiness_score']:.1%})")

                # Check if model is ready for explainability
                if not validation_result['explainability_ready']:
                    # Send failure callback
                    send_status_callback(
                        explanation_id=explanation_id,
                        status='failed',
                        error_message=f"Model validation failed: {validation_result['summary']['status']}",
                        output_dir=None,
                        token=callback_token,
                        parent_id=request_data.get('parent_explanation_id')
                    )

                    # Return validation error with detailed requirements
                    return jsonify({
                        'explanation_id': explanation_id,
                        'status': 'failed',
                        'error_type': 'model_validation_failed',
                        'error': 'Model does not meet explainability requirements',
                        'validation_details': {
                            'readiness_level': validation_result['readiness_level'],
                            'readiness_score': validation_result['readiness_score'],
                            'missing_metadata': validation_result['missing_metadata'],
                            'requirements': validation_result['requirements'],
                            'summary': validation_result['summary']
                        },
                        'elapsed_time': time.time() - start_time
                    }), 400

                else:
                    logger.info("✅ Model validation passed - proceeding with XAI analysis")

            except Exception as validation_error:
                logger.error(f"❌ Model validation error: {validation_error}")

                # Send failure callback
                send_status_callback(
                    explanation_id=explanation_id,
                    status='failed',
                    error_message=f"Model validation failed: {validation_error!s}",
                    output_dir=None,
                    token=callback_token,
                    parent_id=request_data.get('parent_explanation_id')
                )

                return jsonify({
                    'explanation_id': explanation_id,
                    'status': 'failed',
                    'error_type': 'model_validation_error',
                    'error': f'Could not validate model: {validation_error!s}',
                    'elapsed_time': time.time() - start_time
                }), 400

        # ============================================================================
        # PROCEED WITH XAI PROCESSING (EXISTING LOGIC)
        # ============================================================================

        # Get handler and execute
        handler = registry.get_handler(data_type, xai_method)
        logger.info(f"▶️ Executing handler: {data_type}/{xai_method}")
        results = handler(processed_request)

        # Handle outputs
        results = storage_handler.handle_outputs(processed_request, results)

        logger.info(f"🔍 download_urls: {results.get('download_urls')}")
        logger.info(f"🔍 visualizations: {results.get('visualizations')}")

        elapsed_time = time.time() - start_time

        # Build callback_output_dir from presigned URLs already in results
        callback_output_dir = processed_request.get('custom_output_dir') or f"outputs/{explanation_id}"
        callback_output_dir = results.get('download_urls', callback_output_dir)

        # Send success callback
        # callback_output_dir = processed_request.get('custom_output_dir') or f"outputs/{explanation_id}"

        # Build callback_output_dir from presigned URLs already in results
        callback_output_dir = processed_request.get('custom_output_dir') or f"outputs/{explanation_id}"

        # Pass all presigned URLs to the callback instead of just the folder name
        callback_output_dir = results.get('download_urls', callback_output_dir)

        send_status_callback(
            explanation_id=explanation_id,
            status='success',
            error_message=None,
            output_dir=callback_output_dir,
            token=callback_token,
            parent_id=request_data.get('parent_explanation_id')
        )

        response = {
            'explanation_id': explanation_id,
            'status': 'completed',
            'data_type': data_type,
            'xai_method': xai_method,
            'storage_mode': STORAGE_MODE,
            'results': results,
            'elapsed_time': elapsed_time
        }
        logger.info(f"\n✅ Request completed in {elapsed_time:.2f}s\n")
        return jsonify(response), 200

    except Exception as e:
        logger.error(f"❌ Internal error: {e}")
        logger.error(traceback.format_exc())

        # Send failure callback
        if 'explanation_id' in locals():
            send_status_callback(
                explanation_id=explanation_id,
                status='failed',
                error_message=str(e),
                output_dir=None,
                token=callback_token if 'callback_token' in locals() else None,
                parent_id=request_data.get('parent_explanation_id') if 'request_data' in locals() else None
            )

        return jsonify({
            'error': str(e),
            'type': type(e).__name__,
            'traceback': traceback.format_exc()
        }), 500

    finally:
        if storage_handler and storage_handler.minio_adapter:
            storage_handler.minio_adapter.cleanup()

# ============================================================================
# STARTUP
# ============================================================================

if __name__ == '__main__':
    register_all_handlers()

    logger.info("\n" + "=" * 80)
    logger.info("🚀 UNIFIED XAI SERVICE")
    logger.info("=" * 80)
    logger.info(f"Storage Mode: {STORAGE_MODE}")
    if STORAGE_MODE == 'minio':
        logger.info(f"MinIO Endpoint: {os.getenv('MINIO_ENDPOINT')}")
        logger.info(f"MinIO Bucket: {os.getenv('MINIO_BUCKET', 'xai-data')}")
    else:
        logger.info(f"Shared Directory: {SHARED_DIR}")
    logger.info(f"Available Methods: {len(registry.list_handlers())}")
    logger.info("📋 Model Validation APIs:")
    logger.info("   • POST /api/v1/detect-model-metadata (file upload)")
    logger.info("   • POST /api/v1/validate-model-metadata (MinIO URL)")
    logger.info("=" * 80 + "\n")

    port = int(os.getenv('PORT', 5001))
    app.run(host='0.0.0.0', port=port, debug=True)