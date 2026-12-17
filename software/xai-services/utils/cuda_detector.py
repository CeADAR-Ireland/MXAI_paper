"""CUDA Detection Utility
======================
Detect CUDA availability across different frameworks.
"""

from typing import Any

# Optional imports
try:
    import torch
    TORCH_AVAILABLE = True
except ImportError:
    TORCH_AVAILABLE = False

try:
    import tensorflow as tf
    TF_AVAILABLE = True
except ImportError:
    TF_AVAILABLE = False


class CUDADetector:
    """Detect CUDA availability and device information"""

    @staticmethod
    def get_device_info() -> dict[str, Any]:
        """Get device information for available frameworks.

        Returns:
            Dictionary with CUDA info:
            {
                'cuda_available': bool,
                'framework': str,
                'device_name': str,
                'device_count': int,
                'details': dict
            }

        """
        info = {
            'cuda_available': False,
            'framework': None,
            'device_name': 'CPU',
            'device_count': 0,
            'details': {}
        }

        # Check PyTorch
        if TORCH_AVAILABLE:
            try:
                if torch.cuda.is_available():
                    info['cuda_available'] = True
                    info['framework'] = 'pytorch'
                    info['device_count'] = torch.cuda.device_count()
                    info['device_name'] = torch.cuda.get_device_name(0)
                    info['details']['pytorch'] = {
                        'version': torch.__version__,
                        'cuda_version': torch.version.cuda
                    }
                    return info  # Return early if CUDA found
            except Exception as e:
                info['details']['pytorch_error'] = str(e)

        # Check TensorFlow
        if TF_AVAILABLE:
            try:
                gpus = tf.config.list_physical_devices('GPU')
                if gpus:
                    info['cuda_available'] = True
                    info['framework'] = 'tensorflow'
                    info['device_count'] = len(gpus)
                    info['device_name'] = gpus[0].name
                    info['details']['tensorflow'] = {
                        'version': tf.__version__,
                        'gpu_devices': [gpu.name for gpu in gpus]
                    }
                    return info
            except Exception as e:
                info['details']['tensorflow_error'] = str(e)

        return info

    @staticmethod
    def print_device_info(info: dict[str, Any]) -> None:
        """Print device information in a formatted way"""
        print("\n" + "=" * 60)
        print("🖥️  CUDA DEVICE INFORMATION")
        print("=" * 60)
        print(f"CUDA Available: {'✅ Yes' if info['cuda_available'] else '❌ No'}")
        print(f"Framework: {info['framework'] or 'N/A'}")
        print(f"Device: {info['device_name']}")
        print(f"Device Count: {info['device_count']}")

        if info['details']:
            print("\nDetails:")
            for key, value in info['details'].items():
                print(f"  • {key}: {value}")

        print("=" * 60 + "\n")


if __name__ == '__main__':
    """Test CUDA detection"""
    detector = CUDADetector()
    info = detector.get_device_info()
    detector.print_device_info(info)
