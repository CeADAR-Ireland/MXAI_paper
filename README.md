# MXAI

MXAI is an open-source platform that serves SHAP and LIME explanations for tabular machine-learning models as a web service. Users upload a model and a dataset, and the platform returns explanations, including for multiclass models.

This repository accompanies the paper:

> **MXAI: A deployable explainable-AI service for tabular models**

It contains two parts: the software itself and the experiments reported in the paper.

## Repository layout

```
.
├── software/       The platform: backend, frontend, explanation service, Docker Compose
├── experiments/    Benchmark and concurrency scripts, datasets and models used in the paper
├── LICENSE
└── README.md       This file
```

| Folder | What it contains | Start here |
|---|---|---|
| [`software/`](software/) | Source code and deployment files for the platform. Runs locally with Docker Compose. | [`software/README.md`](software/README.md) |
| [`experiments/`](experiments/) | Scripts to reproduce the latency, memory, concurrency and scalability results, with the datasets and trained models. | [`experiments/README.md`](experiments/README.md) |

You can use either part on its own. The experiments do not need the platform running, except for the concurrency test, which sends requests to a running service (or to the bundled mock server).

## Which folder do I need?

- **I want to try or deploy the platform.** Go to `software/`.
- **I want to reproduce the paper's results.** Go to `experiments/`.
- **I want to compare against dalex, alibi or interpret.** Go to `experiments/`. The benchmark pins `dalex==1.8.0`, `alibi==0.9.6` and `interpret==0.7.8`.

## Quick start

Platform (needs Docker with Compose v2):

```bash
cd software
cp .env.example .env
cp backend/.env.example backend/.env.production
docker compose up -d --build
```

Open <http://localhost:5173> and sign in with `demo` / `demo`. See [`software/README.md`](software/README.md) for details.

Experiments (see `experiments/README.md` for the full steps and expected run times):

```bash
cd experiments/src/benchmark
docker build -t mxai-benchmark .
```

See [`experiments/README.md`](experiments/README.md) for how to run the benchmark and the expected run times.

## Requirements

| Part | Needs |
|---|---|
| `software/` | Docker with Compose v2. Keycloak, MinIO and MongoDB are bundled; you can swap in your own. |
| `experiments/` | Python 3.12+ and the pinned packages in `experiments/src/benchmark/requirements.txt`, or the provided Dockerfile. |

## License

Copyright 2026 CeADAR, University College Dublin.

```
Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
```

The full text is in [LICENSE](LICENSE).

## Citation

If you use this software or the benchmark, please cite the paper above.

```bibtex
@article{mxai2026,
  title   = {MXAI: A deployable explainable-AI service for tabular models},
  author = {Ceadar Ireland},
  year    = {2026}
}
```

## Contact

CeADAR, University College Dublin: [ceadar@ucd.ie](mailto:ceadar@ucd.ie)