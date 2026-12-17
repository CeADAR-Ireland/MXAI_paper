#!/usr/bin/env bash
# ============================================================
# MXAI XAI Service — Environment Setup Script
# Works on macOS (local dev) and Linux (server)
# ============================================================
# Usage:
#   chmod +x setup_env.sh
#   ./setup_env.sh
#
# Optional: PYTHON=python3.11 ./setup_env.sh
# ============================================================

set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

PYTHON="${PYTHON:-python3}"

echo ""
echo "=================================================="
echo " MXAI XAI Service — Environment Setup"
echo "=================================================="
echo ""

# ── Step 1: Check Python version (3.11+) ─────────────────────
if ! "$PYTHON" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)'; then
    echo "❌ Python 3.11 or newer is required (found: $("$PYTHON" --version 2>&1))."
    echo "   Install it, then run: PYTHON=python3.11 ./setup_env.sh"
    exit 1
fi
echo "🐍 Using $("$PYTHON" --version)"

# ── Step 2: Delete old venv if it exists ─────────────────────
if [ -d "venv" ]; then
    echo "🗑  Removing old venv..."
    rm -rf venv
fi

# ── Step 3: Create fresh venv ────────────────────────────────
echo "🔧 Creating fresh virtual environment..."
"$PYTHON" -m venv venv
# shellcheck disable=SC1091
source venv/bin/activate

# ── Step 4: Upgrade pip ──────────────────────────────────────
echo "⬆️  Upgrading pip..."
pip install --upgrade pip -q

# ── Step 5: Install dependencies ─────────────────────────────
# requirements.txt is the single source of truth. pip resolves a
# consistent numpy/pandas/scipy/shap set from it, so no manual
# install ordering is needed.
echo ""
echo "📦 Installing dependencies from requirements.txt..."
pip install -r requirements.txt

# ── Step 6: Verify key packages ──────────────────────────────
echo ""
echo "🔍 Verifying installation..."
python -c "
import numpy as np
import pandas as pd
import sklearn
import xgboost as xgb
import lightgbm
import shap
import lime
import matplotlib
import flask
import joblib

print('  numpy      :', np.__version__)
print('  pandas     :', pd.__version__)
print('  sklearn    :', sklearn.__version__)
print('  xgboost    :', xgb.__version__)
print('  lightgbm   :', lightgbm.__version__)
print('  shap       :', shap.__version__)
print('  matplotlib :', matplotlib.__version__)
print('  flask      :', flask.__version__)
print('  joblib     :', joblib.__version__)
"

echo ""
echo "=================================================="
echo " ✅ Setup complete"
echo "=================================================="
echo ""
echo "To start the service:"
echo "  ./start.sh"
echo ""
echo "Or manually:"
echo "  source venv/bin/activate"
echo "  python app.py"
echo ""