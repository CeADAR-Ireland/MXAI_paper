# Unified XAI Service 🚀

Production-ready XAI (Explainable AI) service that provides SHAP, LIME, and GradCAM explanations for image, time series, and tabular data.

## 📁 Project Structure

```
xai-service/
├── app.py                          # Main Flask API (Entry Point)
├── requirements.txt                # Python dependencies
├── Dockerfile                      # Docker configuration
├── docker-compose.yml              # Docker Compose setup
├── README.md                       # This file
├── config/
│   └── default_config.yaml         # Default configurations
├── core/
│   ├── __init__.py
│   ├── model_loader.py             # Universal model loading
│   ├── file_handler.py             # File I/O utilities
│   └── response_builder.py         # Standardize API responses
├── xai_methods/
│   ├── __init__.py
│   └── tabular/
│       ├── __init__.py
│       ├── shap_tabular.py        # SHAP for tabular
│       └── lime_tabular.py        # LIME for tabular
└── utils/
    ├── __init__.py
    ├── cuda_detector.py            # CUDA detection
    ├── classification_detector.py  # Auto-detect classification type
    └── visualization.py            # Common plotting functions
```

## 🎯 Features

- **Modality Support**: Tabular data
- **Multiple XAI Methods**: SHAP, LIME, GradCAM
- **Universal Model Support**: PyTorch, TensorFlow, Scikit-learn, HuggingFace, ONNX
- **Shared Storage Pattern**: Efficient model loading without transfers
- **Production Ready**: Docker containerized, health checks, logging
- **Extensible**: Easy to add new XAI methods

## 🔌 API Endpoints

### Health Check
```bash
GET /health
```

**Response:**
```json
{
  "status": "healthy",
  "service": "xai-service",
  "version": "1.0",
  "available_handlers": [...]
}
```

### XAI Explanation
```bash
POST /api/xai/explain
```

**Request Body:**
```json
{
  "job_id": "unique_job_123",
  "data_type": "image|timeseries|tabular",
  "xai_method": "shap|lime|gradcam",
  "data_path": "/shared/uploads/job_123/data.csv",
  "model_path": "/shared/models/abc123.pkl",
  "config": {
    "instance_index": 0,
    "class_index": 1,
    "explainer": "partition",
    "top_k": 5
  }
}
```

**Response:**
```json
{
  "job_id": "unique_job_123",
  "status": "completed",
  "data_type": "image",
  "xai_method": "shap",
  "results": {
    "visualizations": ["/shared/outputs/job_123/shap_plot.png"],
    "feature_importance": [...],
    "metadata": {...},
    "predictions": {...}
  },
  "error": null,
  "elapsed_time": 12.5
}
```

### List Available Methods
```bash
GET /api/xai/methods
```

## 🚀 Quick Start

### Local Development

1. **Install dependencies:**
```bash
pip install -r requirements.txt
```

2. **Run the service:**
```bash
python app.py
```

The service will start on `http://localhost:5001`

### Docker Deployment

1. **Build and run:**
```bash
docker-compose up --build
```

2. **Test the service:**
```bash
curl http://localhost:5001/health
```

## 📊 Usage Examples

### Example 1: SHAP for Image

```bash
curl -X POST http://localhost:5001/api/xai/explain \
  -H "Content-Type: application/json" \
  -d '{
    "job_id": "job_001",
    "data_type": "image",
    "xai_method": "shap",
    "data_path": "/shared/uploads/job_001/cat.jpg",
    "model_path": "/shared/models/resnet50.pkl",
    "config": {
      "explainer": "partition",
      "top_k": 3
    }
  }'
```

### Example 2: GradCAM for Medical Image

```bash
curl -X POST http://localhost:5001/api/xai/explain \
  -H "Content-Type: application/json" \
  -d '{
    "job_id": "job_002",
    "data_type": "image",
    "xai_method": "gradcam",
    "data_path": "/shared/uploads/job_002/xray.jpg",
    "model_path": "/shared/models/pneumonia_model.pth",
    "config": {
      "target_layer": "layer4",
      "colormap": "hot"
    }
  }'
```

### Example 3: SHAP for Time Series

```bash
curl -X POST http://localhost:5001/api/xai/explain \
  -H "Content-Type: application/json" \
  -d '{
    "job_id": "job_003",
    "data_type": "timeseries",
    "xai_method": "shap",
    "data_path": "/shared/uploads/job_003/tourism_data.csv",
    "model_path": "/shared/models/xgboost_tourism.pkl",
    "config": {
      "target_column": "visitors",
      "date_column": "date"
    }
  }'
```

## 🛠️ Model Format Support

### Pickle Models (.pkl)
```python
# Recommended format
model_bundle = {
    'model': trained_model,
    'scaler': StandardScaler(),
    'label_encoders': {...},
    'feature_names': [...],
    'categorical_columns': [...],
    'numerical_columns': [...],
    'target_encoder': LabelEncoder()
}

with open('model.pkl', 'wb') as f:
    pickle.dump(model_bundle, f)
```

### PyTorch Models (.pth, .pt)
```python
# Save full model
torch.save(model, 'model.pth')

# Or save with state dict
torch.save({
    'model': model,
    'state_dict': model.state_dict()
}, 'model.pth')
```

### TensorFlow Models (.h5, SavedModel)
```python
# Keras
model.save('model.h5')

# SavedModel
model.save('model_dir/')
```

### HuggingFace Models
```python
# Save locally
model.save_pretrained('./model_dir')
processor.save_pretrained('./model_dir')
```

## 🔧 Configuration

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `FLASK_HOST` | `0.0.0.0` | Flask host |
| `FLASK_PORT` | `5001` | Flask port |
| `FLASK_DEBUG` | `False` | Debug mode |
| `SHARED_DIR` | `/shared` | Shared storage directory |

### Shared Storage Structure

```
/shared/
├── models/          # Uploaded models (referenced by ID)
│   ├── abc123.pkl
│   └── def456.pth
├── uploads/         # Temporary user uploads
│   └── job_xyz/
│       └── data.csv
└── outputs/         # XAI results
    └── job_xyz/
        ├── shap_plot.png
        ├── metadata.json
        └── feature_importance.json
```

## 📝 Adding New XAI Methods

1. **Create handler file:**
```bash
touch xai_methods/image/new_method.py
```

2. **Implement handler function:**
```python
def run_new_method(request_data):
    # Load model
    model = load_model(request_data['model_path'])
    
    # Load data
    data = load_data(request_data['data_path'])
    
    # Run XAI
    results = compute_xai(model, data)
    
    # Save results
    save_results(results, request_data['output_dir'])
    
    return {
        'visualizations': [...],
        'feature_importance': [...],
        'metadata': {...}
    }
```

3. **Register in app.py:**
```python
from xai_methods.image.new_method import run_new_method
registry.register('image', 'new_method', run_new_method)
```

## 🧪 Testing

```bash
# Test model loader
python core/model_loader.py /path/to/model.pkl

# Test handler directly
python xai_methods/image/shap_image.py

# Run full service
python app.py
```

## 🐛 Troubleshooting

### Model Loading Issues
- Ensure model file exists at the specified path
- Check file format matches extension (.pkl, .pth, .h5)
- For pickle models, verify the bundle format

### CUDA Errors
- Check if CUDA is available: `nvidia-smi`
- Verify PyTorch CUDA: `python -c "import torch; print(torch.cuda.is_available())"`
- Models automatically fall back to CPU if CUDA unavailable

### Memory Issues
- Reduce batch size in config
- Use smaller sample size for SHAP
- Increase Docker memory limit

## 📦 Dependencies

Core requirements:
- Flask 3.0+
- NumPy 1.24+
- Scikit-learn 1.3+
- SHAP 0.44+
- LIME 0.2+

Optional (install as needed):
- PyTorch 2.1+ (for PyTorch models)
- TensorFlow 2.15+ (for Keras models)
- Transformers 4.35+ (for HuggingFace models)

## 📄 License

Apache 2 License - See LICENSE file

## 👥 Contributors

- Vicky Mondal (vicky@ceadar.ie)

## 🙏 Acknowledgments

- SHAP library by Scott Lundberg
- LIME library by Marco Tulio Ribeiro
- GradCAM implementations from PyTorch community
