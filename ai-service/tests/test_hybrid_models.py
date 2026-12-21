import json

import joblib
import numpy as np
import pytest
from fastapi.testclient import TestClient

import app
import hybrid_models
import workspace
from features import NAMES, SCHEMA


class FixedModel:
    def __init__(self, score):
        self.score = score

    def predict_proba(self, rows):
        return np.array([[1-self.score, self.score] for _ in rows])


def bundle(version, score, threshold=.6):
    return dict(model=FixedModel(score), metadata=dict(modelVersion=version,
                featureSchemaVersion=SCHEMA, featureNames=NAMES, validationMetrics=dict(threshold=threshold)))


REASON = 'Kiểm thử áp dụng mô hình cho Hybrid.'


def evidence(frauds=40, pr_auc=.7, rules_pr_auc=.2, review_rate=.05):
    return dict(testMetrics=dict(prAuc=pr_auc, reviewRate=review_rate, confusionMatrix=[[900, 10], [frauds // 2, frauds - frauds // 2]]),
                rulesBaseline=dict(prAuc=rules_pr_auc))


def select(client, dataset_id, reason=REASON, role='Admin', owner='admin'):
    body = {'datasetId': dataset_id} if reason is None else {'datasetId': dataset_id, 'reason': reason}
    return client.post('/v1/workspace/hybrid-model', headers=headers(role, owner), json=body)


def headers(role='Admin', owner='admin'):
    return {'X-Service-Key': 'local-ai-service-key', 'X-Actor': owner, 'X-Actor-Role': role}


@pytest.fixture
def client(monkeypatch):
    with TestClient(app.app) as client:
        monkeypatch.setattr(app, 'bundle', bundle('default-v1', .1))
        yield client


def ready_dataset(client, **quality):
    dataset_id = client.post('/v1/workspace/datasets', headers=headers(), json={'name': 'Trained VND'}).json()['id']
    path = workspace.folder(dataset_id)
    data = json.loads((path/'dataset.json').read_text(encoding='utf-8'))
    model = bundle('personal-v2', .9, .85)
    model['metadata'].update(evidence(**quality))
    data.update(status='ready', metrics=model['metadata'])
    workspace.save(path/'dataset.json', data)
    (path/'model').mkdir()
    joblib.dump(model, path/'model'/'model.joblib')
    return dataset_id


def predict(client):
    features = {k: 0 for k in NAMES}
    features['amount'] = 40
    return client.post('/v1/predict', headers=headers(), json=dict(
        transactionId='hybrid-test', featureSchemaVersion=SCHEMA, features=features))


def test_activation_changes_actual_inference_metrics_and_survives_reload(client, monkeypatch):
    dataset_id = ready_dataset(client)
    assert predict(client).json()['score'] == .1
    assert predict(client).json()['decisionThreshold'] == .6
    result = select(client, dataset_id)
    assert result.status_code == 200
    version = result.json()['active']['modelVersion']
    assert version.startswith('personal-v2-ds-' + dataset_id)
    assert predict(client).json()['score'] == .9
    assert predict(client).json()['decisionThreshold'] == .85
    assert client.get('/health').json()['modelVersion'] == version
    assert client.get('/v1/metrics', headers=headers()).json()['modelVersion'] == version
    monkeypatch.setattr(hybrid_models, '_stamp', None)
    monkeypatch.setattr(hybrid_models, '_cache', None)
    monkeypatch.setattr(app, 'bundle', None)
    assert predict(client).json()['modelVersion'] == version
    assert predict(client).json()['decisionThreshold'] == .85
    # Retraining changes the source artifact, never the applied snapshot.
    joblib.dump(bundle('retrained-v3', .3), workspace.folder(dataset_id)/'model'/'model.joblib')
    assert predict(client).json()['score'] == .9
    # Dataset deletion likewise cannot invalidate a promoted snapshot.
    assert client.delete(f'/v1/workspace/datasets/{dataset_id}', headers=headers()).status_code == 200
    assert predict(client).json()['score'] == .9
    monkeypatch.setattr(app, 'bundle', bundle('default-v1', .1))
    assert select(client, None).status_code == 200
    assert predict(client).json()['modelVersion'] == 'default-v1'


def test_only_admin_can_activate_own_ready_native_model(client):
    dataset_id = ready_dataset(client)
    endpoint = '/v1/workspace/hybrid-model'
    assert select(client, dataset_id, role='Analyst').status_code == 403
    assert select(client, dataset_id, owner='other-admin').status_code == 404
    assert select(client, '../ulb').status_code == 404
    assert client.get(endpoint, headers=headers('Analyst')).json()['canManage'] is False
    path = workspace.folder(dataset_id)/'dataset.json'
    data = json.loads(path.read_text(encoding='utf-8'))
    data['status'] = 'draft'
    workspace.save(path, data)
    assert client.get(endpoint, headers=headers()).json()['options'] == []
    assert select(client, dataset_id).status_code == 409
    data['status'] = 'ready'
    workspace.save(path, data)
    wrong = bundle('personal-v2', .9)
    wrong['metadata']['featureSchemaVersion'] = 'ulb-pca-v1'
    joblib.dump(wrong, path.parent/'model'/'model.joblib')
    assert select(client, dataset_id).status_code == 409
    assert predict(client).json()['modelVersion'] == 'default-v1'


def test_corrupt_selection_fails_closed_and_admin_can_restore_default(client):
    hybrid_models.SELECTION.write_bytes(b'invalid model')
    assert predict(client).status_code == 503
    assert client.get('/health').status_code == 503
    assert client.get('/v1/workspace/hybrid-model', headers=headers()).json()['canManage'] is True
    assert select(client, None).status_code == 200
    assert predict(client).json()['modelVersion'] == 'default-v1'


@pytest.mark.parametrize('threshold', [None, True, -.1, 1.1, float('nan'), float('inf')])
def test_default_model_missing_or_invalid_threshold_is_unavailable(client, monkeypatch, threshold):
    monkeypatch.setattr(app, 'bundle', bundle('invalid', .1, threshold))
    assert predict(client).status_code == 503
    assert client.get('/health').status_code == 503


def test_prediction_uses_same_bundle_threshold_and_new_provenance(client, monkeypatch):
    from thresholds import select_f1_threshold
    selection = select_f1_threshold([0, 1], [.1, .8])
    model = bundle('selected', .75, selection['threshold'])
    model['metadata']['thresholdSelection'] = selection
    monkeypatch.setattr(app, 'bundle', model)
    result = predict(client).json()
    assert (result['score'], result['decisionThreshold'], result['modelVersion']) == (.75, selection['threshold'], 'selected')
    assert result['thresholdMethod'] == 'validation_f1_midpoint'


def test_activation_rejects_missing_threshold_and_keeps_current_model(client):
    dataset_id = ready_dataset(client)
    invalid = bundle('personal-v2', .9)
    del invalid['metadata']['validationMetrics']
    joblib.dump(invalid, workspace.folder(dataset_id)/'model'/'model.joblib')
    response = select(client, dataset_id)
    assert response.status_code == 409
    assert predict(client).json()['modelVersion'] == 'default-v1'


@pytest.mark.parametrize('quality,code', [
    (dict(frauds=5), 'TEST_FRAUD'),
    (dict(pr_auc=.15, rules_pr_auc=.2), 'BEATS_RULES'),
    (dict(review_rate=.3), 'REVIEW_CAPACITY'),
])
def test_promotion_gate_rejects_weak_evidence_and_keeps_current_model(client, quality, code):
    dataset_id = ready_dataset(client, **quality)
    option = client.get('/v1/workspace/hybrid-model', headers=headers()).json()['options'][0]
    assert option['eligible'] is False
    assert [c['code'] for c in option['checks'] if not c['passed']] == [code]
    response = select(client, dataset_id)
    assert response.status_code == 409 and 'chưa đủ điều kiện' in response.json()['detail']
    assert predict(client).json()['modelVersion'] == 'default-v1'


def test_promotion_requires_reason_and_records_it(client):
    dataset_id = ready_dataset(client)
    assert select(client, dataset_id, reason=None).status_code == 422
    assert select(client, dataset_id, reason='ngắn').status_code == 422
    assert select(client, None, reason=None).status_code == 422
    active = select(client, dataset_id).json()['active']
    assert active['reason'] == REASON and active['selectedBy'] == 'admin'
    assert all(c['passed'] for c in active['checks'])
