import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import app
import workspace
from train_ulb import chronological_split


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(workspace, 'DATASETS', tmp_path/'datasets')
    monkeypatch.setenv('APP_ENV', 'development')
    monkeypatch.delenv('AI_SERVICE_KEY', raising=False)
    with TestClient(app.app) as client:
        yield client


def headers(actor='analyst'):
    return {'X-Service-Key': 'local-ai-service-key', 'X-Actor': actor}


def create(client):
    response = client.post('/v1/workspace/datasets', headers=headers(), json={'name': 'My data'})
    assert response.status_code == 200
    return response.json()['id']


def test_dataset_ownership_and_internal_auth(client):
    assert client.get('/v1/workspace/datasets').status_code == 401
    id = create(client)
    assert client.get('/v1/workspace/datasets', headers=headers('admin')).json() == []
    assert client.get(f'/v1/workspace/datasets/{id}', headers=headers('admin')).status_code == 404
    assert client.post(f'/v1/workspace/datasets/{id}/generate', headers=headers('admin'), json={'samples': 1000, 'seed': 42}).status_code == 404


def test_generate_provenance_and_duplicate_generation_rejected(client):
    id = create(client)
    path = f'/v1/workspace/datasets/{id}'
    assert client.post(path+'/generate', headers=headers(), json={'samples': 1000, 'seed': 42}).status_code == 200
    d = client.get(path, headers=headers()).json()
    assert d['rowCount'] == d['labelledCount'] == 1000
    assert d['containsSynthetic'] is True
    assert all(r['origin'] == 'synthetic' for r in d['preview'])
    assert client.post(path+'/generate', headers=headers(), json={'samples': 1000}).status_code == 409
    assert client.post(path+'/generate', headers=headers(), json={'samples': 10001}).status_code == 422


def test_manual_unknown_not_used_and_export_sanitizes_formula(client):
    id = create(client)
    path = f'/v1/workspace/datasets/{id}'
    row = dict(userId='=HYPERLINK("x")', amount=100, currency='USD', merchant='Shop', category='other',
        country='US', deviceId='dev', ipAddress='192.0.2.1', cardId='card-dev', channel='CARD_PRESENT', timestamp='2026-01-01T00:00:00Z', label=None)
    assert client.post(path+'/rows', json=row, headers=headers()).status_code == 200
    d = client.get(path, headers=headers()).json()
    assert d['rowCount'] == 1 and d['labelledCount'] == 0 and not d['containsSynthetic']
    assert client.post(path+'/train', json={}, headers=headers()).status_code == 422
    assert "'=HYPERLINK" in client.get(path+'/csv', headers=headers()).text
    row['timestamp'] = '2026-01-01'
    assert client.post(path+'/rows', json=row, headers=headers()).status_code == 422


def test_training_locks_edits_and_recovers_interrupted_job(client):
    id = create(client)
    p = workspace.folder(id)/'dataset.json'
    data = json.loads(p.read_text()); data['status'] = 'training'; workspace.save(p, data)
    assert client.post(f'/v1/workspace/datasets/{id}/generate', json={'samples': 1000}, headers=headers()).status_code == 409
    workspace.recover_jobs()
    assert client.get(f'/v1/workspace/datasets/{id}', headers=headers()).json()['status'] == 'failed'


def test_ulb_rejects_native_schema_and_label_leakage(client):
    assert client.post('/v1/workspace/ulb/predict', headers=headers(), json={'features': {'amount': 1}}).status_code == 422
    features = {k: 0. for k in workspace.ULB_NAMES}
    features['Class'] = 1
    assert client.post('/v1/workspace/ulb/predict', headers=headers(), json={'features': features}).status_code == 422


def test_ulb_split_keeps_equal_timestamps_together():
    data = pd.DataFrame({'Time': np.repeat(np.arange(10), 3), 'Class': [0, 1, 0]*10})
    sorted_data, a, b = chronological_split(data)
    assert sorted_data.Time.iloc[a-1] < sorted_data.Time.iloc[a]
    assert sorted_data.Time.iloc[b-1] < sorted_data.Time.iloc[b]


def test_personal_dataset_training_and_prediction_are_isolated(client):
    import time
    from datetime import datetime, timedelta, timezone
    id = create(client)
    path = f'/v1/workspace/datasets/{id}'
    assert client.post(path+'/generate', headers=headers(), json={'samples': 1000, 'seed': 42}).status_code == 200
    rows = json.loads((workspace.folder(id)/'dataset.json').read_text(encoding='utf-8'))['rows']
    last = max(datetime.fromisoformat(r['timestamp']) for r in rows)
    # Generated history ends now, so rows entered with today's date follow it in time.
    assert abs(last - datetime.now(timezone.utc)) < timedelta(days=1)
    stamp = (datetime.now(timezone.utc) - timedelta(minutes=10)).isoformat()
    unlabelled = dict(userId='USER-NEW', amount=3, currency='USD', merchant='Shop', category='grocery', country='US',
                      deviceId='new-device', ipAddress='192.0.2.9', cardId='tok_demo_01', channel='CARD_NOT_PRESENT', timestamp=stamp)
    assert client.post(path+'/rows', headers=headers(), json=unlabelled).status_code == 200
    assert client.post(path+'/train', headers=headers(), json={}).status_code == 200
    deadline = time.monotonic() + 120
    while time.monotonic() < deadline:
        data = client.get(path, headers=headers()).json()
        if data['status'] != 'training':
            break
        time.sleep(.25)
    assert data['status'] == 'ready', data.get('error')
    assert 'synthetic' in data['metrics']['datasetSource']
    row = dict(unlabelled, amount=40, timestamp=datetime.now(timezone.utc).isoformat())
    result = client.post(path+'/predict', headers=headers(), json=row)
    assert result.status_code == 200
    body = result.json()
    assert 0 <= body['score'] <= 1
    assert body['thresholdMethod'] == 'validation_f1_midpoint' and body['threshold'] == data['metrics']['validationMetrics']['threshold']
    assert body['explanations'] is None or len(body['explanations']) <= 5
    # Same history as training: the unlabelled row never entered training, so it is not history either.
    assert body['features']['transactionCount1h'] == 0 and body['features']['isNewDevice'] == 1
    assert client.get(path, headers=headers()).json()['rowCount'] == 1001
    assert client.post(path+'/predict', headers=headers('admin'), json=row).status_code == 404


def test_real_card_numbers_rejected(client):
    id = create(client)
    row = dict(userId='u1', amount=10, currency='USD', merchant='Shop', category='grocery', country='US', deviceId='d',
               ipAddress='192.0.2.1', cardId='4111 1111 1111 1111', channel='CARD_PRESENT', timestamp='2026-01-01T00:00:00Z')
    response = client.post(f'/v1/workspace/datasets/{id}/rows', headers=headers(), json=row)
    assert response.status_code == 422 and 'Không nhập số thẻ thật' in response.json()['detail']
    row['cardId'] = '4111-1111-1111-1112'  # fails Luhn: a test token, accepted
    assert client.post(f'/v1/workspace/datasets/{id}/rows', headers=headers(), json=row).status_code == 200


def test_csv_loader_rejects_real_card_numbers(tmp_path):
    import train
    from train import load_csv
    path = tmp_path/'rows.csv'
    rows = train.synthetic(1000, 1)[:3]
    rows[1]['cardId'] = '378282246310005'
    import csv
    with path.open('w', encoding='utf-8', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0])); writer.writeheader(); writer.writerows(rows)
    with pytest.raises(ValueError, match='Không nhập số thẻ thật'):
        load_csv(path)


def test_training_failure_messages_come_from_real_stderr(tmp_path, monkeypatch):
    import subprocess
    trace = 'Traceback (most recent call last):\n  File "train.py", line 1\nValueError: Each chronological partition must contain both classes; supply more\n'
    assert 'cả giao dịch hợp lệ và gian lận' in workspace.failure_message(trace)
    assert workspace.failure_message('Traceback\nKeyError: something odd\n') == 'Huấn luyện thất bại: something odd'
    assert 'không có thông báo' in workspace.failure_message('')
    id = uuid = '0' * 32
    folder = tmp_path/'datasets'/uuid
    monkeypatch.setattr(workspace, 'DATASETS', tmp_path/'datasets')
    workspace.save(folder/'dataset.json', dict(id=id, owner='a', status='training'))

    def slow(*args, **kwargs):
        raise subprocess.TimeoutExpired(args[0], 180)
    monkeypatch.setattr(workspace.subprocess, 'run', slow)
    assert workspace.training_slot.acquire(blocking=False)
    workspace.train_job(uuid, folder/'snapshot.csv', 'test')
    data = json.loads((folder/'dataset.json').read_text(encoding='utf-8'))
    assert data['status'] == 'failed' and 'vượt quá 180 giây' in data['error']


def test_comparison_endpoint_returns_card_and_ulb_reports(client):
    assert client.get('/v1/workspace/comparison', headers=headers()).json() == {'card': None, 'ulb': None}
    workspace.CARD_COMPARISON.write_text(json.dumps({'source': 'synthetic', 'results': []}), encoding='utf-8')
    body = client.get('/v1/workspace/comparison', headers=headers()).json()
    assert body['card']['source'] == 'synthetic' and body['ulb'] is None
    assert client.get('/v1/workspace/comparison').status_code == 401
