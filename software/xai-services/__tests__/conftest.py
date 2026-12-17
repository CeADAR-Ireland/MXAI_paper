import os
import tempfile

import pytest

os.environ.setdefault('KEYCLOAK_BASE_URL', 'https://keycloak.test')
os.environ.setdefault('KEYCLOAK_REALM', 'test-realm')
os.environ.setdefault('ALLOWED_SERVICE_CLIENT_IDS', 'cyclops-backend')
os.environ.setdefault('FORM_WEBHOOK_SECRET', 'test-webhook-secret')
os.environ.setdefault('ENABLE_CALLBACK', 'false')
os.environ.setdefault('STORAGE_MODE', 'filesystem')
os.environ.setdefault('SHARED_DIR', tempfile.mkdtemp(prefix='xai-test-shared-'))

from app import app as flask_app


@pytest.fixture
def client():
    flask_app.config['TESTING'] = True
    with flask_app.test_client() as client:
        yield client
