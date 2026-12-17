"""Universal Model Loader
======================

Load models from various formats:
- Pickle (.pkl) - scikit-learn, XGBoost models with preprocessing
- ZIP (.zip) - Compressed model directories (TensorFlow SavedModel, etc.)
- PyTorch (.pth, .pt) - PyTorch checkpoints
- Keras/TensorFlow (.h5, SavedModel) - TensorFlow models
- HuggingFace (local directory) - Transformer models
- ONNX (.onnx) - ONNX models

Supports the pickle bundle format from your tabular XAI script:
{
    'model': trained_model,
    'scaler': StandardScaler(),
    'label_encoders': {...},
    'feature_names': [...],
    ...
}
"""

import os
import pickle
import tempfile
import zipfile
from pathlib import Path
from typing import Any

# Optional imports - only loaded when needed
try:
    import torch
    TORCH_AVAILABLE = True
except ImportError:
    TORCH_AVAILABLE = False


TF_AVAILABLE = False
tf = None
try:
    import tensorflow as tf
    TF_AVAILABLE = True
except Exception:
    TF_AVAILABLE = False

TRANSFORMERS_AVAILABLE = False
try:
    from transformers import (
        AutoConfig,  # noqa: F401  (kept so existing imports of this name keep working)
        AutoImageProcessor,
        AutoModelForImageClassification,
        PretrainedConfig,
        ResNetConfig,
    )
    TRANSFORMERS_AVAILABLE = True
except Exception:
    TRANSFORMERS_AVAILABLE = False

try:
    import onnxruntime as ort
    ONNX_AVAILABLE = True
except ImportError:
    ONNX_AVAILABLE = False


class ModelBundle:
    """Container for model + preprocessing components.

    Universal bundle that works for all model types (image, timeseries, tabular).

    Attributes:
        model: The actual ML model
        data_type: 'image' | 'timeseries' | 'tabular'
        model_type: 'keras' | 'pytorch' | 'xgboost' | 'sklearn' | 'lstm' | etc.

        # Preprocessing components (all optional)
        scaler: StandardScaler/MinMaxScaler for input features
        scaler_y: Scaler for target variable (timeseries)
        label_encoders: Dict of LabelEncoders for categorical features
        target_encoder: LabelEncoder for target classes

        # Feature metadata
        feature_names: List of feature names (['age', 'income'] or ['lag_1', 'rolling_7'])
        categorical_columns: List of categorical column names
        numerical_columns: List of numerical column names

        # Image-specific metadata
        class_labels: Dict mapping class indices to names {0: 'pizza', 1: 'burger'}
        input_size: Tuple of input dimensions (224, 224)
        preprocessing: Dict with normalization params {'mean': [...], 'std': [...]}

        # Timeseries-specific metadata
        target_column: Name of target column
        date_column: Name of date column
        freq: Time frequency ('D', 'M', etc.)

        # General metadata
        metadata: Additional metadata dict

    """

    def __init__(self, model, **kwargs):
        # Core attributes
        self.model = model
        self.data_type = kwargs.get('data_type', 'unknown')  # NEW
        self.model_type = kwargs.get('model_type', 'unknown')  # NEW

        # Preprocessing (tabular & timeseries)
        self.scaler = kwargs.get('scaler')
        self.scaler_y = kwargs.get('scaler_y')  # NEW for timeseries
        self.label_encoders = kwargs.get('label_encoders', {})
        self.target_encoder = kwargs.get('target_encoder')

        # Feature metadata
        self.feature_names = kwargs.get('feature_names')
        self.categorical_columns = kwargs.get('categorical_columns', [])

        # taking encoder from model bundel
        self.encoder = kwargs.get('encoder')
        self.tokenizer = kwargs.get('tokenizer')

        self.numerical_columns = kwargs.get('numerical_columns', [])

        # Image-specific metadata
        self.class_labels = kwargs.get('class_labels', {})  # NEW
        self.input_size = kwargs.get('input_size')  # NEW
        self.preprocessing = kwargs.get('preprocessing', {})  # NEW

        # Timeseries-specific metadata
        self.target_column = kwargs.get('target_column')  # NEW
        self.date_column = kwargs.get('date_column')  # NEW
        self.freq = kwargs.get('freq')  # NEW

        # General metadata
        self.metadata = kwargs.get('metadata', {})

    def __call__(self, X):
        """Make the bundle callable (delegates to model)"""
        return self.model(X) if callable(self.model) else self.model.predict(X)

    def predict(self, X):
        """Predict method (delegates to model)"""
        return self.model.predict(X)

    def predict_proba(self, X):
        """Predict probabilities (if supported)"""
        if hasattr(self.model, 'predict_proba'):
            return self.model.predict_proba(X)
        raise AttributeError("Model doesn't support predict_proba")

    def get_class_name(self, class_index):
        """Get class name from index (for images)"""
        return self.class_labels.get(class_index, f"class_{class_index}")

    def has_class_labels(self):
        """Check if model has class labels"""
        return len(self.class_labels) > 0


def load_pickle_model(model_path: str) -> ModelBundle:
    """Enhanced Pickle Loader.
    Handles 'model_state_dict' by reconstructing the architecture locally.
    """
    import joblib
    try:
        model_data = joblib.load(model_path)
    except Exception:
        with open(model_path, 'rb') as f:
            model_data = pickle.load(f)

    if isinstance(model_data, dict):
        model_obj = None

        # 1. Standard full-object check
        if 'model' in model_data:
            model_obj = model_data['model']

        # 2. Reconstruct from state_dict (Colab format)
        elif 'model_state_dict' in model_data and TRANSFORMERS_AVAILABLE:
            print("🔄 Reconstructing model from state_dict and local config...")
            config_dict = model_data.get('model_config')

            if config_dict:
                try:
                    # FIX: Use from_dict on the class to avoid Hub/Internet lookup
                    if config_dict.get("model_type") == "resnet":
                        config = ResNetConfig.from_dict(config_dict)
                    else:
                        config = PretrainedConfig.from_dict(config_dict)

                    model_obj = AutoModelForImageClassification.from_config(config)
                    model_obj.load_state_dict(model_data['model_state_dict'])
                    model_obj.eval()
                except Exception as e:
                    raise ValueError(f"Local reconstruction failed: {e!s}") from e
            else:
                raise ValueError("model_state_dict found but model_config is missing.")

        if model_obj is None:
            raise KeyError(f"No valid model found. Keys: {list(model_data.keys())}")

        meta = model_data.get('metadata', {})

        # Infer data_type from model object if not explicitly saved in bundle
        inferred_data_type = model_data.get('data_type') or _infer_data_type_from_model(model_obj)

        # New contract stores preprocessor under 'preprocessor' key.
        # Legacy bundles store it as separate 'scaler' + 'label_encoders'.
        # 'encoder' in ModelBundle always holds the ColumnTransformer (new contract).
        encoder = model_data.get('preprocessor') or model_data.get('encoder')

        tokenizer = model_data.get('tokenizer')

        # background_data is part of new contract — store it inside metadata
        # so shap_tabular / lime_tabular can find it in one place.
        if 'background_data' in model_data:
            meta['background_data'] = model_data['background_data']

        return ModelBundle(
            model=model_obj,
            data_type=inferred_data_type,
            model_type=model_data.get('model_type') or _infer_model_type_from_model(model_obj),
            class_labels=meta.get('labels') or model_data.get('class_labels') or {},
            feature_names=meta.get('feature_names') or model_data.get('feature_names'),
            scaler=model_data.get('scaler'),                           # legacy
            label_encoders=model_data.get('label_encoders', {}),       # legacy
            scaler_y=model_data.get('scaler_y'),
            target_column=meta.get('target_column') or model_data.get('target_column'),
            date_column=model_data.get('date_column'),
            freq=model_data.get('freq'),
            encoder=encoder,                                            # new contract
            categorical_columns=model_data.get('categorical_columns', []),
            tokenizer=tokenizer,
            metadata=meta
        )

    return ModelBundle(model=model_data)

def load_joblib_model(model_path: str) -> ModelBundle:
    """Load a joblib-serialized bundle.
    Joblib handles numpy version differences better than pickle.
    """
    import joblib
    model_data = joblib.load(model_path)

    if not isinstance(model_data, dict):
        return ModelBundle(model=model_data)

    model_obj = model_data.get('model')
    if model_obj is None:
        raise KeyError(f"No 'model' key found in joblib bundle. Keys: {list(model_data.keys())}")

    meta = model_data.get('metadata', {})
    inferred_data_type = model_data.get('data_type') or _infer_data_type_from_model(model_obj)

    # New contract stores preprocessor under 'preprocessor' key.
    # Legacy bundles store it as separate 'scaler' + 'label_encoders'.
    # 'encoder' in ModelBundle always holds the ColumnTransformer (new contract).
    encoder = model_data.get('preprocessor') or model_data.get('encoder')

    tokenizer = model_data.get('tokenizer')

    # background_data is part of new contract — store it inside metadata
    # so shap_tabular / lime_tabular can find it in one place.
    if 'background_data' in model_data:
        meta['background_data'] = model_data['background_data']

    return ModelBundle(
        model=model_obj,
        data_type=inferred_data_type,
        model_type=model_data.get('model_type') or _infer_model_type_from_model(model_obj),
        class_labels=meta.get('labels') or model_data.get('class_labels') or {},
        feature_names=model_data.get('feature_names'),
        scaler=model_data.get('scaler'),
        label_encoders=model_data.get('label_encoders', {}),
        scaler_y=model_data.get('scaler_y'),
        target_column=model_data.get('target_column'),
        date_column=model_data.get('date_column'),
        freq=model_data.get('freq'),
        encoder=encoder,
        categorical_columns=model_data.get('categorical_columns', []),
        tokenizer=tokenizer,
        metadata=meta
    )

def load_pytorch_model(model_path: str) -> ModelBundle:
    """Load PyTorch model from checkpoint.

    Args:
        model_path: Path to .pth or .pt file

    Returns:
        ModelBundle with PyTorch model

    """
    if not TORCH_AVAILABLE:
        raise ImportError("PyTorch not installed. Run: pip install torch")

    # Load checkpoint
    checkpoint = torch.load(model_path, map_location='cpu')

    # Extract model (handle different checkpoint formats)
    if isinstance(checkpoint, dict):
        if 'model' in checkpoint:
            model = checkpoint['model']

            # Check if it's a bundle format
            if 'data_type' in checkpoint:
                # It's a PyTorch bundle!
                return ModelBundle(
                    model=model,
                    data_type=checkpoint.get('data_type', 'image'),
                    model_type='pytorch',
                    class_labels=checkpoint.get('class_labels', {}),
                    input_size=checkpoint.get('input_size'),
                    preprocessing=checkpoint.get('preprocessing', {}),
                    feature_names=checkpoint.get('feature_names'),
                    metadata=checkpoint.get('metadata', {})
                )

        elif 'state_dict' in checkpoint:
            # This requires knowing the model architecture
            raise ValueError(
                "Checkpoint contains state_dict only. "
                "Please save full model or provide model architecture."
            )
        else:
            # Assume the dict is the model itself
            model = checkpoint
    else:
        # Assume it's the model directly
        model = checkpoint

    # Set to eval mode
    model.eval()

    return ModelBundle(
        model=model,
        data_type=_infer_data_type_from_model(model),
        model_type='pytorch'
    )


def load_tensorflow_model(model_path: str) -> ModelBundle:
    """Load Keras/TensorFlow model.

    Args:
        model_path: Path to .h5 file or SavedModel directory

    Returns:
        ModelBundle with Keras/TensorFlow model

    """
    if not TF_AVAILABLE:
        raise ImportError("TensorFlow not installed. Run: pip install tensorflow")

    def create_bundle(model):
        """Helper to create ModelBundle from loaded model"""
        # Try to extract input shape for image models
        input_size = None
        try:
            if hasattr(model, 'input_shape') and model.input_shape:
                shape = model.input_shape
                if len(shape) == 4:  # (batch, height, width, channels)
                    input_size = (shape[1], shape[2])
        except Exception:
            pass

        return ModelBundle(
            model=model,
            data_type=_infer_data_type_from_model(model),
            model_type='keras',
            input_size=input_size
        )

    try:
        model = tf.keras.models.load_model(model_path, compile=False)
        return create_bundle(model)

    except Exception as e:
        error_msg = str(e)

        # Handle batch_shape compatibility issue
        if 'batch_shape' in error_msg or 'Unrecognized keyword arguments' in error_msg:
            print("⚠️  Keras version compatibility issue detected")
            print("   Attempting to load with safe_mode=False...")

            try:
                # Try with safe_mode=False (Keras 3.x)
                model = tf.keras.models.load_model(
                    model_path,
                    compile=False,
                    safe_mode=False
                )
                print("✅ Loaded with safe_mode=False")
                return create_bundle(model)

            except Exception as e2:
                print(f"⚠️  safe_mode=False failed: {e2}")

        # Try with custom objects if needed
        print(f"⚠️  Standard load failed: {e}")
        print("   Trying with compile=False and custom_objects...")

        try:
            model = tf.keras.models.load_model(
                model_path,
                compile=False,
                custom_objects={'TFOpLambda': tf.keras.layers.Lambda}
            )
            return create_bundle(model)

        except Exception as e3:
            # Last resort: try loading weights only
            print(f"⚠️  Custom objects failed: {e3}")
            print("   Attempting to load architecture separately...")

            # Try to load as SavedModel format
            try:
                model = tf.saved_model.load(model_path)
                print("✅ Loaded as SavedModel")

                return ModelBundle(
                    model=model,
                    data_type='image',
                    model_type='tensorflow',
                    metadata={'format': 'saved_model'}
                )

            except Exception as e4:
                raise RuntimeError(
                    f"Failed to load TensorFlow model with multiple methods:\n"
                    f"1. Standard load: {e}\n"
                    f"2. Safe mode: {error_msg if 'batch_shape' in error_msg else 'skipped'}\n"
                    f"3. Custom objects: {e3}\n"
                    f"4. SavedModel: {e4}"
                ) from e4


def load_huggingface_model(model_path: str) -> tuple[Any, Any]:
    """Load HuggingFace model from local directory.

    Args:
        model_path: Path to directory containing model and processor

    Returns:
        (model, processor) tuple

    """
    if not TRANSFORMERS_AVAILABLE:
        raise ImportError("Transformers not installed. Run: pip install transformers")

    processor = AutoImageProcessor.from_pretrained(model_path)
    model = AutoModelForImageClassification.from_pretrained(model_path)
    model.eval()

    return model, processor


def load_onnx_model(model_path: str) -> Any:
    """Load ONNX model.

    Args:
        model_path: Path to .onnx file

    Returns:
        ONNX inference session

    """
    if not ONNX_AVAILABLE:
        raise ImportError("ONNX Runtime not installed. Run: pip install onnxruntime")

    session = ort.InferenceSession(model_path)
    return session


def handle_zip_model(model_path: str) -> ModelBundle:
    """Handle ZIP files containing TensorFlow SavedModel or other model formats.

    Args:
        model_path: Path to .zip file containing model

    Returns:
        ModelBundle with loaded model

    """
    print(f"📦 Extracting ZIP file: {model_path}")

    with tempfile.TemporaryDirectory() as temp_dir:
        try:
            # Extract ZIP
            with zipfile.ZipFile(model_path, 'r') as zip_ref:
                zip_ref.extractall(temp_dir)
                extracted_files = zip_ref.namelist()
                print(f"   Extracted {len(extracted_files)} files")

            # Look for TensorFlow SavedModel (most common for Kaggle models)
            saved_model_files = list(Path(temp_dir).rglob('saved_model.pb'))
            if saved_model_files:
                model_dir = saved_model_files[0].parent
                print(f"✅ Found TensorFlow SavedModel: {model_dir.name}")
                return load_tensorflow_model(str(model_dir))

            # Look for other model formats in order of preference
            for ext, loader_func in [
                ('.h5', load_tensorflow_model),
                ('.pkl', load_pickle_model),
                ('.pth', load_pytorch_model),
                ('.pt', load_pytorch_model)
            ]:
                model_files = list(Path(temp_dir).rglob(f'*{ext}'))
                if model_files:
                    print(f"✅ Found {ext} model in ZIP: {model_files[0].name}")
                    return loader_func(str(model_files[0]))

            # If no recognized model format found
            raise ValueError(
                f"No supported model format found in ZIP file.\n"
                f"Looking for: saved_model.pb, .h5, .pkl, .pth, .pt\n"
                f"Found files: {extracted_files[:10]}..."  # Show first 10 files
            )

        except zipfile.BadZipFile as e:
            raise ValueError(f"Invalid ZIP file: {model_path}") from e
        except Exception as e:
            raise ValueError(f"Error processing ZIP file: {e!s}") from e



def _infer_data_type_from_model(model) -> str:
    """Infer data_type from the model object itself.
    Used when data_type is not explicitly saved in the bundle.

    Returns: 'timeseries' | 'tabular' | 'image' (fallback)

    Note: if data_type IS explicitly set in the bundle (which the encoder
    always does), this function is never called.
    """
    module = type(model).__module__ or ''
    class_name = type(model).__name__.lower()

    # ── Text / HuggingFace models ─────────────────────────────────────────────
    if any(x in module for x in ('transformers',)):
        # Seq2Seq / generative (T5, Flan-T5, BART, GPT-2)
        if any(x in class_name for x in ('seq2seq', 't5', 'bart', 'gpt', 'causal', 'conditional')):
            return 'text'
        # Sequence classification (DistilBERT, RoBERTa classifiers)
        if any(x in class_name for x in ('sequenceclassification', 'forsequence')):
            return 'text'
        # Generic HuggingFace — default to text
        return 'text'

    # XGBoost / LightGBM / sklearn -> tabular
    # (can't distinguish timeseries vs tabular from model alone)
    if any(x in module for x in ('xgboost', 'lightgbm', 'sklearn')):
        return 'tabular'

    # Prophet
    if 'prophet' in module or class_name == 'prophet':
        return 'timeseries'

    # Keras — check layer names for LSTM/GRU
    if hasattr(model, 'layers'):
        layer_names = [type(layer).__name__.lower() for layer in model.layers]
        if any('lstm' in n or 'gru' in n or 'rnn' in n for n in layer_names):
            return 'timeseries'
        if any('conv' in n for n in layer_names):
            return 'image'

    # PyTorch — check module names
    if hasattr(model, 'named_modules'):
        module_names = [n.lower() for n, _ in model.named_modules()]
        if any('lstm' in n or 'gru' in n or 'rnn' in n for n in module_names):
            return 'timeseries'
        if any('conv' in n for n in module_names):
            return 'image'

    # Default: image — preserves existing behaviour for image XAI
    return 'image'


def _infer_model_type_from_model(model) -> str:
    """Infer model_type string from the object's module path."""
    module = type(model).__module__ or ''

    if 'xgboost' in module:
        return 'xgboost'
    if 'lightgbm' in module:
        return 'lightgbm'
    if 'prophet' in module:
        return 'prophet'
    if 'sklearn' in module:
        return 'sklearn'
    if 'keras' in module or 'tensorflow' in module:
        return 'keras'
    if 'torch' in module:
        return 'pytorch'

    return type(model).__name__.lower()


def load_model(model_path: str) -> Any:
    """Universal model loader - auto-detects format based on file extension.

    Args:
        model_path: Path to model file or directory

    Returns:
        Loaded model (format depends on model type)

    Raises:
        ValueError: If file format is unsupported
        FileNotFoundError: If model file doesn't exist

    """
    if not os.path.exists(model_path):
        raise FileNotFoundError(f"Model not found: {model_path}")

    path = Path(model_path)

    print('model_path', model_path)

    print('path.suffix', path.suffix)

    if 'zip' in model_path.lower() or 'saved_model' in model_path.lower():
        print("🔧 OVERRIDE: Detected ZIP/SavedModel, forcing ZIP handler")
        return handle_zip_model(model_path)

    # Determine loader based on extension
    if path.suffix == '.pkl':
        print(f"📦 Loading pickle model: {model_path}")
        return load_pickle_model(model_path)

    elif path.suffix == '.zip':
        print(f"📦 Loading ZIP model: {model_path}")
        return handle_zip_model(model_path)

    elif path.suffix in ['.pth', '.pt']:
        print(f"📦 Loading PyTorch model: {model_path}")
        return load_pytorch_model(model_path)

    elif path.suffix == '.h5':
        print(f"📦 Loading Keras/TensorFlow model: {model_path}")
        return load_tensorflow_model(model_path)

    elif path.suffix == '.onnx':
        print(f"📦 Loading ONNX model: {model_path}")
        return load_onnx_model(model_path)

    elif path.suffix == '.joblib':
        print(f"📦 Loading joblib model: {model_path}")
        return load_joblib_model(model_path)


    elif path.is_dir():
        # Check if it's a HuggingFace model directory
        if (path / 'config.json').exists():
            print(f"📦 Loading HuggingFace model: {model_path}")
            return load_huggingface_model(model_path)

        # Check if it's a TensorFlow SavedModel
        elif (path / 'saved_model.pb').exists():
            print(f"📦 Loading TensorFlow SavedModel: {model_path}")
            return load_tensorflow_model(model_path)

        else:
            raise ValueError(
                f"Directory {model_path} doesn't appear to be a supported model format"
            )

    else:
        raise ValueError(
            f"Unsupported model format: {path.suffix}\n"
            f"Supported: .pkl, .zip, .pth, .pt, .h5, .onnx, or HuggingFace/TF directories"
        )


def load_model_debug(model_path: str):
    """Debug version to identify extension detection issue"""
    import os
    from pathlib import Path

    if not os.path.exists(model_path):
        raise FileNotFoundError(f"Model not found: {model_path}")

    path = Path(model_path)

    # DEBUG OUTPUT
    print("=" * 50)
    print("🔍 EXTENSION DEBUG INFO")
    print("=" * 50)
    print(f"Full path: {model_path}")
    print(f"File name: {path.name}")
    print(f"Detected extension: '{path.suffix}'")
    print(f"File exists: {path.exists()}")
    print(f"File size: {path.stat().st_size if path.exists() else 'N/A'} bytes")
    print(f"Is directory: {path.is_dir()}")

    # Show which handler would be chosen
    if path.suffix == '.pkl':
        print("🎯 WOULD CHOOSE: load_pickle_model()")
    elif path.suffix == '.zip':
        print("🎯 WOULD CHOOSE: handle_zip_model() ← THIS IS WHAT WE WANT!")
    elif path.suffix in ['.pth', '.pt']:
        print("🎯 WOULD CHOOSE: load_pytorch_model() ← THIS IS THE PROBLEM!")
    elif path.suffix == '.h5':
        print("🎯 WOULD CHOOSE: load_tensorflow_model()")
    elif path.is_dir():
        print("🎯 WOULD CHOOSE: Directory handler")
    else:
        print(f"🎯 WOULD CHOOSE: UNSUPPORTED - {path.suffix}")

    print("=" * 50)

    # Show what to do next
    if path.suffix in ['.pth', '.pt'] and 'zip' in str(path.name).lower():
        print("🚨 PROBLEM DETECTED!")
        print("   Your ZIP file has wrong extension!")
        print(f"   Current: {path.name}")
        print(f"   Should be: {path.stem}.zip")
        print("   Solution: Rename the file to have .zip extension")
    elif path.suffix == '.zip':
        print("✅ Extension is correct - should work!")



# ============================================================================
# TESTING
# ============================================================================

if __name__ == '__main__':
    """Test model loading"""

    import sys

    if len(sys.argv) < 2:
        print("Usage: python model_loader.py <model_path>")
        sys.exit(1)

    model_path = sys.argv[1]

    print('sys.argv',sys.argv)

    print(f"\n{'='*80}")
    print("Testing Model Loader")
    print(f"{'='*80}\n")

    try:
        model = load_model(model_path)

        print("✅ Model loaded successfully!")
        print(f"   Type: {type(model)}")

        # If it's a ModelBundle, show metadata
        if isinstance(model, ModelBundle):
            print("\n📦 ModelBundle contents:")
            print(f"   • Model: {type(model.model)}")
            print(f"   • Scaler: {type(model.scaler) if model.scaler else None}")
            print(f"   • Label Encoders: {len(model.label_encoders)} encoders")
            print(f"   • Feature Names: {len(model.feature_names) if model.feature_names else 0}")
            print(f"   • Categorical Columns: {len(model.categorical_columns)}")
            print(f"   • Numerical Columns: {len(model.numerical_columns)}")

        # Show methods
        print("\n🔧 Available methods:")
        if hasattr(model, 'predict'):
            print("   ✅ predict()")
        if hasattr(model, 'predict_proba'):
            print("   ✅ predict_proba()")
        if callable(model):
            print("   ✅ __call__()")

    except Exception as e:
        print(f"❌ Error loading model: {e}")
        import traceback
        traceback.print_exc()
