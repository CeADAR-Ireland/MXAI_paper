# syntax=docker/dockerfile:1
# MXAI benchmark harness (SHAP/LIME vs dalex, alibi-explain, interpret.ml).
# A tool image, not a service: no server process, no exposed port.
# Run it with an explicit command; data and output directories are bind-mounted.
FROM python:3.12-slim

RUN apt-get update && apt-get install -y --no-install-recommends build-essential \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install --upgrade pip \
 && pip install --default-timeout=120 --retries 10 --resume-retries 10 \
      --only-binary=thinc,spacy,blis,preshed,cymem,murmurhash,srsly \
      -r requirements.txt

RUN --mount=type=cache,target=/root/.cache/pip \
    pip install --default-timeout=120 --retries 10 --resume-retries 10 --no-deps xgboost==3.4.1

COPY . .
RUN mkdir -p /app/data /app/output
