#!/usr/bin/env bash
# ============================================================
# MXAI XAI Service — Start Script
# ============================================================
# Usage: ./start.sh
# ============================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR" || exit 1

if [ ! -d "venv" ]; then
    echo "❌ No venv found. Run ./setup_env.sh first."
    exit 1
fi

# shellcheck disable=SC1091
source venv/bin/activate
echo "✅ venv activated"
echo "   numpy: $(python -c 'import numpy; print(numpy.__version__)')"

# macOS only — fix for an XGBoost segfault: multiple libomp.dylib copies get
# loaded into this process (one bundled inside numpy/scikit-learn's wheels,
# another from Homebrew that XGBoost links against). Two independent OpenMP
# runtimes managing separate thread pools in the same process corrupts memory
# when XGBoost spawns worker threads during model loading — crashes with
# EXC_BAD_ACCESS / SIGSEGV inside libomp.dylib, not a catchable Python error.
#
# This forces the whole process onto ONE libomp.dylib (Homebrew's) before
# anything else can load a competing copy. Not needed on Linux.
if [ "$(uname -s)" = "Darwin" ]; then
    LIBOMP=""
    if command -v brew >/dev/null 2>&1; then
        LIBOMP="$(brew --prefix libomp 2>/dev/null)/lib/libomp.dylib"
    fi
    if [ -n "$LIBOMP" ] && [ -f "$LIBOMP" ]; then
        export DYLD_INSERT_LIBRARIES="$LIBOMP"
    else
        echo "⚠️  libomp not found. XGBoost may crash on macOS. Fix: brew install libomp"
    fi
fi

echo "Starting Flask XAI service..."
echo ""
python app.py