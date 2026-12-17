"""MinIO Storage Adapter for XAI Service - Enhanced with Base64 URL Fix
====================================================================

Handles:
- MinIO object paths (e.g., "uploads/job_001/image.jpg")
- Pre-signed URLs from MinIO/S3
- Direct HTTP URLs (including base64-encoded Node.js URLs)
- Local file paths

Author: Vicky Kumar
Date: 2025-02-11
Version: 2.2 - Base64 URL Fix
"""

import base64
import logging
import os
import tempfile
import urllib.parse
from pathlib import Path
from urllib.parse import urlparse

import requests

logger = logging.getLogger(__name__)

try:
    from minio import Minio
    from minio.error import S3Error

    MINIO_AVAILABLE = True
except ImportError:
    MINIO_AVAILABLE = False
    print("⚠️ MinIO not available. Install with: pip install minio")

logger = logging.getLogger(__name__)


class MinIOStorageAdapter:
    """Enhanced adapter for MinIO object storage with URL support.

    Handles:
    - MinIO paths: "uploads/job_001/image.jpg"
    - Pre-signed URLs: "http://minio:9000/xai-data/uploads/...?X-Amz-..."
    - HTTP URLs: "http://127.0.0.1:8001/api/v1/download-shared-object/..."
    - Local paths: "/path/to/file.jpg"
    """

    def __init__(self):
        """Initialize MinIO client.

        Args:
            endpoint: MinIO server endpoint (e.g., "localhost:9000")
            access_key: MinIO access key
            secret_key: MinIO secret key
            secure: Use HTTPS (default: False for local development)
            bucket_name: Default bucket name

        """
        # Get credentials from environment if not provided
        self.access_key = os.getenv('MINIO_ACCESS_KEY', 'minioadmin')
        self.secret_key = os.getenv('MINIO_SECRET_KEY', 'minioadmin')
        self.endpoint = os.getenv('MINIO_ENDPOINT', 'localhost:8000')

        self.secure = os.getenv('MINIO_SECURE', 'false').lower() == 'true'
        # Strip http:// or https:// prefix if present
        if self.endpoint.startswith('http://'):
            self.endpoint = self.endpoint[7:]
            self.secure = False
        elif self.endpoint.startswith('https://'):
            self.endpoint = self.endpoint[8:]
            self.secure = True


        self.bucket_name = os.getenv('MINIO_BUCKET', 'xai-data')

        # Initialize MinIO client only if available
        self.client = None
        if MINIO_AVAILABLE:
            try:
                self.client = Minio(
                    self.endpoint,
                    access_key=self.access_key,
                    secret_key=self.secret_key,
                    secure=self.secure
                )

                # Ensure bucket exists
                self._ensure_bucket_exists()

                logger.info(f"✅ MinIO adapter initialized: {self.endpoint}/{self.bucket_name}")
            except Exception as e:
                logger.warning(f"⚠️ MinIO client initialization failed: {e}")
                logger.warning("Will fall back to URL downloading for file access")
                self.client = None
        else:
            logger.warning("⚠️ MinIO library not available, using URL download mode")

        # Temporary directory for downloads
        self.temp_dir = Path(tempfile.mkdtemp(prefix='xai_'))

    def _ensure_bucket_exists(self):
        """Create bucket if it doesn't exist"""
        if not self.client:
            return

        try:
            if not self.client.bucket_exists(self.bucket_name):
                self.client.make_bucket(self.bucket_name)
                logger.info(f"📦 Created bucket: {self.bucket_name}")
            else:
                logger.info(f"📦 Bucket exists: {self.bucket_name}")
        except S3Error as e:
            logger.warning(f"⚠️ Error checking/creating bucket: {e}")

    # def download_file(self, path_or_url: str, local_path: Optional[str] = None) -> str:
    #     """
    #     Download file from MinIO, URL, or copy from local path.
    #
    #     Handles multiple input formats:
    #     - MinIO path: "uploads/job_001/image.jpg"
    #     - Pre-signed URL: "http://minio:9000/xai-data/uploads/...?X-Amz-..."
    #     - HTTP URL: "http://127.0.0.1:8001/api/v1/download/..."
    #     - Local path: "/path/to/file.jpg"
    #
    #     Args:
    #         path_or_url: MinIO path, URL, or local file path
    #         local_path: Optional local path (if None, uses temp directory)
    #
    #     Returns:
    #         Local file path where file was downloaded
    #     """
    #     try:
    #         # Determine input type
    #         if self._is_url(path_or_url):
    #             return self._download_from_url(path_or_url, local_path)
    #         elif self._is_local_path(path_or_url):
    #             return path_or_url  # Already local, return as-is
    #         else:
    #             return self._download_from_minio(path_or_url, local_path)
    #
    #     except Exception as e:
    #         logger.error(f"❌ Error downloading {path_or_url}: {e}")
    #         raise FileNotFoundError(f"Failed to download {path_or_url}: {e}")

    # def download_file(self, path_or_url: str) -> str:
    #     """
    #     Universal file downloader. Handles:
    #     - Node.js proxy URL  (http://host/api/v1/download-shared-object/<base64>)
    #     - Direct presigned URL  (http://miniohost/bucket/key?X-Amz-...)
    #     - Plain MinIO object path  (bucket/key  or  just key using self.bucket_name)
    #
    #     Returns local temp file path.
    #     """
    #     # Build a safe local filename from the path
    #     filename = self._safe_filename(path_or_url)
    #     local_path = Path(tempfile.mkdtemp()) / filename
    #
    #     if path_or_url.startswith(('http://', 'https://')):
    #         # Detect Node.js proxy URL and unwrap it
    #         actual_url = self._unwrap_proxy_url(path_or_url)
    #         return self._http_download(actual_url, local_path)
    #
    #     # Plain MinIO object path — use existing SDK behaviour
    #     return self._sdk_download(path_or_url, local_path)
    #
    #

    def download_file(self, path_or_url: str) -> str:
        """Universal file downloader. Handles:
        - Plain MinIO URLs (http://host/bucket/key) - uses MinIO client
        - Presigned URLs (http://host/bucket/key?X-Amz-...) - uses HTTP
        - Node.js proxy URLs - unwraps and downloads
        - Plain MinIO object path (bucket/key) - uses SDK
        """
        filename = self._safe_filename(path_or_url)
        local_path = Path(tempfile.mkdtemp()) / filename

        if path_or_url.startswith(('http://', 'https://')):
            # Use MinIO client for plain URLs (no presigned signature)
            if self.client and 'X-Amz-Signature' not in path_or_url:
                parsed = urlparse(path_or_url)
                path_parts = parsed.path.lstrip('/').split('/', 1)
                if len(path_parts) == 2:
                    bucket, key = path_parts
                    try:
                        local_path.parent.mkdir(parents=True, exist_ok=True)
                        logger.info(f"⬇️ Downloading from MinIO client: {bucket}/{key}")
                        self.client.fget_object(bucket, key, str(local_path))
                        logger.info(f"✅ Downloaded: {local_path}")
                        return str(local_path)
                    except Exception as e:
                        logger.error(f"❌ MinIO client download failed: {e}, falling back to HTTP")

            # Fall back to HTTP for presigned URLs or if MinIO client failed
            actual_url = self._unwrap_proxy_url(path_or_url)
            return self._http_download(actual_url, local_path)

        # Plain MinIO object path — use existing SDK behaviour
        return self._sdk_download(path_or_url, local_path)

    def _unwrap_proxy_url(self, url: str) -> str:
        PROXY_MARKER = '/download-shared-object/'

        if PROXY_MARKER in url:
            b64_part = url.split(PROXY_MARKER, 1)[1]
            b64_part = b64_part.split('?')[0]
            try:
                padded = b64_part + '=' * (4 - len(b64_part) % 4)
                decoded = base64.urlsafe_b64decode(padded).decode('utf-8')
                actual_url = urllib.parse.unquote(decoded)
                logger.info(f"🔓 Proxy URL unwrapped → {actual_url[:80]}...")

                # ── ADD THIS ──────────────────────────────────────────────────
                # Inside Docker, 127.0.0.1 resolves to the container itself.
                # Rewrite to the MinIO container name so Flask can reach it.
                actual_url = actual_url.replace(
                    'http://127.0.0.1:8000',
                    f'http://{self.endpoint}'  # xai-minio:8000 from MINIO_ENDPOINT env
                )
                # ─────────────────────────────────────────────────────────────

                return actual_url
            except Exception as e:
                logger.warning(f"⚠️ Could not decode proxy URL ({e}), using as-is")
                return url

        return url

    def _http_download(self, url: str, local_path: Path) -> str:
        """Download a file via plain HTTP GET (for presigned URLs)."""
        local_path.parent.mkdir(parents=True, exist_ok=True)
        logger.info(f"📥 HTTP download: {url[:80]}...")
        try:
            response = requests.get(url, stream=True, timeout=120)
            response.raise_for_status()
            with open(local_path, 'wb') as f:
                for chunk in response.iter_content(chunk_size=8192):
                    if chunk:
                        f.write(chunk)
            logger.info(f"✅ Downloaded to: {local_path}")
            return str(local_path)
        except requests.HTTPError as e:
            raise FileNotFoundError(
                f"HTTP download failed for {url[:80]}...: {e}. "
                f"The presigned URL may have expired — regenerate it and retry."
            ) from e
        except Exception as e:
            raise FileNotFoundError(f"Failed to download {url[:80]}...: {e}") from e

    def _sdk_download(self, path_or_url: str, local_path: Path) -> str:
        """Download using the MinIO SDK (for plain object paths)."""
        local_path.parent.mkdir(parents=True, exist_ok=True)

        # Parse  "bucket/path/to/key"  or just  "path/to/key"
        clean = path_or_url.lstrip('/')
        parts = clean.split('/', 1)
        if len(parts) == 2:
            bucket, key = parts
        else:
            bucket = self.bucket_name
            key = parts[0]

        logger.info(f"📥 MinIO SDK download: bucket={bucket}, key={key}")
        if not self.client:
            raise RuntimeError("MinIO client not available. Cannot download from MinIO path.")
        self.client.fget_object(bucket, key, str(local_path))
        logger.info(f"✅ Downloaded to: {local_path}")
        return str(local_path)

    def _safe_filename(self,path_or_url: str) -> str:
        """Extract a safe filename from any URL or path format."""
        # For proxy URLs: decode first, then extract filename
        if '/download-shared-object/' in path_or_url:
            try:
                b64_part = path_or_url.split('/download-shared-object/', 1)[1].split('?')[0]
                padded = b64_part + '=' * (4 - len(b64_part) % 4)
                decoded = base64.urlsafe_b64decode(padded).decode('utf-8')
                path_or_url = urllib.parse.unquote(decoded)
            except Exception:
                pass

        # Extract path component from URL
        parsed = urllib.parse.urlparse(path_or_url)
        path_part = parsed.path if parsed.scheme else path_or_url

        # Get filename, strip percent-encoding
        filename = urllib.parse.unquote(Path(path_part).name)

        # Sanitise — remove characters that break filesystems
        safe = "".join(c if c.isalnum() or c in ('_', '-', '.') else '_' for c in filename)
        return safe or 'download'

    def _is_url(self, path: str) -> bool:
        """Check if string is a URL"""
        return path.startswith(('http://', 'https://'))

    def _is_local_path(self, path: str) -> bool:
        """Check if string is a local file path"""
        return os.path.exists(path)

    def _download_from_url(self, url: str, local_path: str | None = None) -> str:
        """Download file from HTTP/HTTPS URL.

        Handles:
        - Pre-signed MinIO URLs
        - Your Node.js backend URLs (including base64-encoded paths)
        - Any HTTP URL
        """
        # Extract filename from URL - Enhanced for base64-encoded URLs
        parsed = urlparse(url)
        filename = os.path.basename(parsed.path)

        if self.client and 'X-Amz-Signature' not in url:
            parsed = urlparse(url)
            path_parts = parsed.path.lstrip('/').split('/', 1)
            if len(path_parts) == 2:
                bucket, key = path_parts
                filename = os.path.basename(key)
                if local_path is None:
                    local_path = self.temp_dir / filename
                local_path = Path(local_path)
                local_path.parent.mkdir(parents=True, exist_ok=True)
                try:
                    logger.info(f"⬇️ Downloading from MinIO client: {bucket}/{key}")
                    self.client.fget_object(bucket, key, str(local_path))
                    logger.info(f"✅ Downloaded: {local_path}")
                    return str(local_path)
                except Exception as e:
                    logger.error(f"❌ MinIO client download failed: {e}, falling back to HTTP")

        # Handle base64-encoded URLs from your Node.js backend
        if 'download-shared-object' in url and len(filename) > 50:  # Likely base64
            try:
                import base64
                print("🔍 DEBUG: Detected base64-encoded URL")
                print(f"🔍 DEBUG: Encoded part: {filename[:50]}...")

                # Extract base64 part (remove query parameters)
                encoded_part = filename.split('?')[0]

                # Add padding if needed and decode
                padding = 4 - (len(encoded_part) % 4)
                if padding != 4:
                    encoded_part += '=' * padding

                decoded_url = base64.b64decode(encoded_part).decode('utf-8')
                print(f"🔍 DEBUG: Decoded URL: {decoded_url}")

                # Extract actual filename from decoded URL
                actual_filename = os.path.basename(decoded_url.split('?')[0])
                print(f"🔍 DEBUG: Extracted filename: {actual_filename}")

                if actual_filename and len(actual_filename) < 200:
                    filename = actual_filename
                    print(f"✅ Using decoded filename: {filename}")
                else:
                    print("⚠️ Decoded filename invalid, using fallback")

            except Exception as e:
                print(f"⚠️ Could not decode base64 URL: {e}")
                # Continue with original filename extraction logic

        # Clean up filename (remove query params if still present)
        if '?' in filename:
            filename = filename.split('?')[0]

        # If filename is too long or empty, use a safe default
        if not filename or len(filename) > 200:
            # Try to get extension from Content-Type header
            import hashlib
            url_hash = hashlib.md5(url.encode()).hexdigest()[:8]
            filename = f"download_{url_hash}"

        # Create local path if not provided
        if local_path is None:
            local_path = self.temp_dir / filename

        local_path = Path(local_path)
        local_path.parent.mkdir(parents=True, exist_ok=True)

        print(f"🔍 DEBUG: Final download path: {local_path}")
        print(f"🔍 DEBUG: Final extension: {local_path.suffix}")

        # Download using requests
        logger.info(f"⬇️ Downloading from URL: {url[:80]}...")

        response = requests.get(url, stream=True, timeout=60)
        response.raise_for_status()

        # Try to get extension from Content-Type if we used default filename
        if 'download_' in str(local_path.name) and '.' not in str(local_path.name):
            content_type = response.headers.get('Content-Type', '')
            ext = self._get_extension_from_content_type(content_type)
            if ext:
                local_path = local_path.parent / f"{local_path.name}{ext}"

        # Download the file
        with open(local_path, 'wb') as f:
            f.writelines(response.iter_content(chunk_size=8192))

        # If still no extension, detect from file content (magic bytes)
        if '.' not in local_path.suffix or local_path.suffix == '.bin':
            detected_ext = self._detect_extension_from_content(local_path)
            if detected_ext:
                new_path = local_path.parent / f"{local_path.stem}{detected_ext}"
                local_path.rename(new_path)
                local_path = new_path
                logger.info(f"📝 Detected file type: {detected_ext}")

        logger.info(f"✅ Downloaded: {local_path}")
        return str(local_path)

    def _download_from_minio(self, minio_path: str, local_path: str | None = None) -> str:
        """Download file from MinIO using MinIO client"""
        if not self.client:
            raise RuntimeError("MinIO client not available. Cannot download from MinIO path.")

        # Create local path if not provided
        if local_path is None:
            local_path = self.temp_dir / Path(minio_path).name

        local_path = Path(local_path)
        local_path.parent.mkdir(parents=True, exist_ok=True)

        # Download from MinIO
        logger.info(f"⬇️ Downloading from MinIO: {minio_path} -> {local_path}")
        self.client.fget_object(
            self.bucket_name,
            minio_path,
            str(local_path)
        )

        logger.info(f"✅ Downloaded: {local_path}")
        return str(local_path)

    def upload_file(self, local_path: str, minio_path: str) -> str:
        """Upload file from local storage to MinIO.

        Args:
            local_path: Local file path
            minio_path: Destination path in MinIO

        Returns:
            MinIO path where file was uploaded

        """
        if not self.client:
            logger.warning(f"⚠️ MinIO client not available. Cannot upload {local_path}")
            return local_path  # Return local path as fallback

        try:
            local_path = Path(local_path)

            if not local_path.exists():
                raise FileNotFoundError(f"Local file not found: {local_path}")

            # Determine content type
            content_type = self._get_content_type(local_path)

            # Upload to MinIO
            logger.info(f"⬆️ Uploading: {local_path} -> {minio_path}")
            self.client.fput_object(
                self.bucket_name,
                minio_path,
                str(local_path),
                content_type=content_type
            )

            logger.info(f"✅ Uploaded: {minio_path}")
            return minio_path

        except S3Error as e:
            logger.error(f"❌ Error uploading {local_path}: {e}")
            raise

    def upload_directory(self, local_dir: str, minio_prefix: str) -> list[str]:
        """Upload entire directory to MinIO.

        Args:
            local_dir: Local directory path
            minio_prefix: Prefix for MinIO paths (e.g., "outputs/job_001/")

        Returns:
            List of uploaded MinIO paths

        """
        if not self.client:
            logger.warning(f"⚠️ MinIO client not available. Cannot upload directory {local_dir}")
            return []

        local_dir = Path(local_dir)
        uploaded_paths = []

        for local_file in local_dir.rglob('*'):
            if local_file.is_file():
                # Create relative path
                rel_path = local_file.relative_to(local_dir)
                minio_path = f"{minio_prefix}/{rel_path}".replace('\\', '/')

                # Upload
                self.upload_file(str(local_file), minio_path)
                uploaded_paths.append(minio_path)

        logger.info(f"✅ Uploaded {len(uploaded_paths)} files to {minio_prefix}")
        return uploaded_paths


    def get_presigned_url(self, minio_path: str, expires_hours: int = 24) -> str:
        """Generate URL for file access.
        Uses backend proxy URL if BACKEND_PUBLIC_URL is set (avoids signature issues).
        Falls back to presigned URL for local development.
        """
        # Use backend proxy URL (recommended for production)
        backend_url = os.getenv('BACKEND_PUBLIC_URL', '')
        if backend_url:
            import urllib.parse
            encoded_key = urllib.parse.quote(minio_path, safe='/')
            proxy_url = f"{backend_url}/v0/upload/file/{encoded_key}"
            logger.info(f"🔗 Generated proxy URL for: {minio_path}")
            return proxy_url

        # Fall back to presigned URL (local development)
        if not self.client:
            logger.warning(f"⚠️ MinIO client not available. Cannot generate URL for {minio_path}")
            return minio_path

        try:
            from datetime import timedelta
            url = self.client.presigned_get_object(
                self.bucket_name,
                minio_path,
                expires=timedelta(hours=expires_hours)
            )
            logger.info(f"🔗 Generated presigned URL for: {minio_path}")
            return url

        except S3Error as e:
            logger.error(f"❌ Error generating URL for {minio_path}: {e}")
            raise


    def get_presigned_urls(self, minio_paths: list[str], expires_hours: int = 24) -> dict[str, str]:
        """Generate pre-signed URLs for multiple files.

        Args:
            minio_paths: List of MinIO paths
            expires_hours: URL validity in hours

        Returns:
            Dict mapping MinIO paths to pre-signed URLs

        """
        return {
            path: self.get_presigned_url(path, expires_hours)
            for path in minio_paths
        }

    def cleanup(self):
        """Remove temporary directory"""
        import shutil
        if self.temp_dir.exists():
            shutil.rmtree(self.temp_dir)
            logger.info(f"🧹 Cleaned up temp directory: {self.temp_dir}")

    def _get_content_type(self, file_path: Path) -> str:
        """Determine content type from file extension"""
        import mimetypes
        content_type, _ = mimetypes.guess_type(str(file_path))
        return content_type or 'application/octet-stream'

    def _get_extension_from_content_type(self, content_type: str) -> str:
        """Get file extension from Content-Type header"""
        import mimetypes

        # Common mappings
        type_to_ext = {
            'image/jpeg': '.jpg',
            'image/png': '.png',
            'image/gif': '.gif',
            'image/webp': '.webp',
            'application/pdf': '.pdf',
            'text/csv': '.csv',
            'application/json': '.json',
            # Model file types
            'application/x-hdf': '.h5',
            'application/x-hdf5': '.h5',
            # ZIP files
            'application/zip': '.zip',
            'application/x-zip-compressed': '.zip',
            # Don't default to .bin for octet-stream - keep empty to detect later
        }

        # Try direct mapping first
        if content_type in type_to_ext:
            return type_to_ext[content_type]

        # Try mimetypes guess
        ext = mimetypes.guess_extension(content_type.split(';')[0].strip())
        return ext or ''

    def _detect_extension_from_content(self, file_path: Path) -> str:
        """Detect file extension from file content (magic bytes).

        Detects:
        - ZIP files (.zip) - including TensorFlow SavedModel ZIP files
        - HDF5 (.h5) files
        - PyTorch (.pth, .pt) files
        - Pickle (.pkl) files
        - ONNX (.onnx) files
        - Image files
        """
        try:
            with open(file_path, 'rb') as f:
                header = f.read(16)

            # ZIP files (including your TensorFlow SavedModel ZIP)
            if header.startswith(b'PK\x03\x04') or header.startswith(b'PK\x05\x06'):
                # Check if it contains saved_model.pb (TensorFlow SavedModel)
                try:
                    import zipfile
                    with zipfile.ZipFile(file_path, 'r') as zip_ref:
                        file_list = zip_ref.namelist()
                        if any('saved_model.pb' in f for f in file_list):
                            print("🎯 Detected TensorFlow SavedModel ZIP")
                            return '.zip'
                        else:
                            print("🎯 Detected generic ZIP or PyTorch file")
                            return '.zip'  # Could be PyTorch .pth, but ZIP is safer
                except Exception:
                    return '.zip'  # Default to ZIP for PK headers

            # HDF5 files (.h5 models)
            if header.startswith(b'\x89HDF'):
                return '.h5'

            # Pickle files
            if header.startswith(b'\x80\x03') or header.startswith(b'\x80\x04') or header.startswith(b'\x80\x05'):
                return '.pkl'

            # PNG
            if header.startswith(b'\x89PNG'):
                return '.png'

            # JPEG
            if header.startswith(b'\xff\xd8\xff'):
                return '.jpg'

            # GIF
            if header.startswith(b'GIF87a') or header.startswith(b'GIF89a'):
                return '.gif'

            # PDF
            if header.startswith(b'%PDF'):
                return '.pdf'

            # ONNX (protobuf format, starts with specific bytes)
            if b'ONNX' in header or header.startswith(b'\x08'):
                return '.onnx'

            logger.warning(f"⚠️ Could not detect file type from magic bytes: {header[:8].hex()}")
            return ''

        except Exception as e:
            logger.warning(f"⚠️ Error detecting file type: {e}")
            return ''

    def __enter__(self):
        """Context manager entry"""
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        """Context manager exit - cleanup"""
        self.cleanup()
