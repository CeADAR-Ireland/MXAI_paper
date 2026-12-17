"""Stand-in for a deployed MXAI explain endpoint, used only to verify
concurrency_test.py actually detects saturation correctly before pointing
it at the real service. Simulates ~30ms of "explanation compute" per
request. Run under gunicorn with a small, fixed worker count so
concurrency beyond that count has to queue -- the same shape a real
Flask/gunicorn deployment has.
"""
import time

from flask import Flask, jsonify, request

app = Flask(__name__)


@app.route("/api/xai/explain", methods=["POST"])
def explain():
    """Mock explain endpoint that sleeps 30 ms to stand in for real SHAP/LIME compute."""
    _ = request.get_json(silent=True)
    time.sleep(0.03)  # stand-in for real SHAP/LIME compute cost
    return jsonify({"status": "ok", "explanation": {"feature_1": 0.42}})

@app.route("/health")
def health():
    return jsonify({"status": "ok"})

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5001)
