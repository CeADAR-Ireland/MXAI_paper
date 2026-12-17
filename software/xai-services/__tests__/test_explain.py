import json


def test_health_check(client):
    res = client.get('/health')
    assert res.status_code == 200
    assert res.get_json()['status'] == 'healthy'


def test_list_methods(client):
    res = client.get('/api/xai/methods')
    assert res.status_code == 200
    assert isinstance(res.get_json()['available_methods'], list)


def test_explain_rejects_empty_body(client):
    res = client.post('/api/xai/explain', data=json.dumps(None), content_type='application/json')
    assert res.status_code == 400


def test_explain_rejects_missing_required_field(client):
    payload = {
        'explanation_id': 'XAI-test-001',
        'data_type': 'tabular',
        # missing xai_method
        'data_path': 'http://example.com/data.csv',
    }
    res = client.post('/api/xai/explain', json=payload)
    assert res.status_code == 400
    assert 'Missing required field: xai_method' in res.get_json()['error']


def test_explain_unsupported_data_type_returns_400(client):
    payload = {
        'explanation_id': 'XAI-test-002',
        'data_type': 'image',
        'xai_method': 'shap',
        'data_path': 'http://example.com/image.png',
    }
    res = client.post('/api/xai/explain', json=payload)
    assert res.status_code == 400
    assert res.get_json()['error'] == 'unsupported_method'