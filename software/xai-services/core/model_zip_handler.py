"""Tests for core.model_loader: format detection, error messages and bundle loading."""

import pickle
import sys
import zipfile
from pathlib import Path

import joblib
import numpy as np
import pytest
from sklearn.ensemble import RandomForestClassifier

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from core.model_loader import ModelBundle, load_model  # noqa: E402


@pytest.fixture(scope="module")
def bundle_dict():
    rng = np.random.RandomState(0)
    X = rng.rand(40, 3)
    y = (X[:, 0] > 0.5).astype(int)
    model = RandomForestClassifier(n_estimators=5, random_state=0).fit(X, y)
    return {
        "model": model,
        "feature_names": ["a", "b", "c"],
        "metadata": {"task_type": "classification", "target_column": "y"},
    }


def test_missing_file_raises(tmp_path):
    with pytest.raises(FileNotFoundError):
        load_model(str(tmp_path / "missing.pkl"))


def test_unsupported_extension_lists_supported_formats(tmp_path):
    path = tmp_path / "model.unknown"
    path.write_text("x")
    with pytest.raises(ValueError, match=r"\.zip"):
        load_model(str(path))


def test_joblib_bundle_loads(tmp_path, bundle_dict):
    path = tmp_path / "bundle.joblib"
    joblib.dump(bundle_dict, path)
    bundle = load_model(str(path))
    assert isinstance(bundle, ModelBundle)
    assert bundle.data_type == "tabular"
    assert bundle.feature_names is None or isinstance(bundle.feature_names, list)
    assert bundle.predict(np.zeros((1, 3))).shape == (1,)


def test_pickle_bundle_loads(tmp_path, bundle_dict):
    path = tmp_path / "bundle.pkl"
    with open(path, "wb") as f:
        pickle.dump(bundle_dict, f)
    bundle = load_model(str(path))
    assert isinstance(bundle, ModelBundle)
    assert bundle.feature_names == ["a", "b", "c"]
    assert bundle.metadata["task_type"] == "classification"


def test_zip_containing_pickle_bundle_loads(tmp_path, bundle_dict):
    inner = tmp_path / "model.pkl"
    with open(inner, "wb") as f:
        pickle.dump(bundle_dict, f)
    archive = tmp_path / "model.zip"
    with zipfile.ZipFile(archive, "w") as z:
        z.write(inner, "inner/model.pkl")
    bundle = load_model(str(archive))
    assert isinstance(bundle, ModelBundle)


def test_invalid_zip_raises_value_error(tmp_path):
    archive = tmp_path / "broken.zip"
    archive.write_bytes(b"not a zip")
    with pytest.raises(ValueError, match="Invalid ZIP"):
        load_model(str(archive))


def test_zip_without_supported_model_raises(tmp_path):
    archive = tmp_path / "empty.zip"
    with zipfile.ZipFile(archive, "w") as z:
        z.writestr("readme.txt", "nothing")
    with pytest.raises(ValueError, match="No supported model format"):
        load_model(str(archive))
