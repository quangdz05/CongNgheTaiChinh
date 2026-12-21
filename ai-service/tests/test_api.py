import sys
from pathlib import Path
import pytest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient
import app as inference
from features import NAMES, SCHEMA

def request():
    f={k:0 for k in NAMES};f.update(amount=40,hourOfDay=12,merchantRisk=.1)
    return {'transactionId':'unit-test','featureSchemaVersion':SCHEMA,'features':f}
def test_auth_rejects_unknown_key():
    with TestClient(inference.app) as client:assert client.post('/v1/predict',json=request(),headers={'X-Service-Key':'fs_not_registered'}).status_code==401
def test_schema_is_enforced():
    with TestClient(inference.app) as client:
        req=request();req['featureSchemaVersion']='unknown'
        assert client.post('/v1/predict',json=req,headers={'X-Service-Key':'local-ai-service-key'}).status_code==422
def test_nonfinite_and_extra_features_rejected():
    with TestClient(inference.app) as client:
        req=request();req['features']['unexpected']=1
        assert client.post('/v1/predict',json=req,headers={'X-Service-Key':'local-ai-service-key'}).status_code==422

@pytest.fixture
def trained(tmp_path):
    """A real (tiny) offline-trained artifact in the isolated ROOT that conftest points the app at."""
    from train import train_and_save
    from simulation import synthetic
    return train_and_save(synthetic(1000,3),'synthetic',3,tmp_path/'artifacts',['unit test'],algorithm='rf')

def test_loaded_model_predicts_valid_score_without_training(trained):
    with TestClient(inference.app) as client:
        r=client.post('/v1/predict',json=request(),headers={'X-Service-Key':'local-ai-service-key'})
        assert r.status_code==200
        body=r.json()
        assert 0<=body['score']<=1 and body['featureSchemaVersion']==SCHEMA
        assert body['modelVersion']==trained['modelVersion'] and body['modelVersion'].startswith('rf-')
        assert body['decisionThreshold']==pytest.approx(trained['validationMetrics']['threshold'])
        assert body['thresholdMethod']=='validation_f1_midpoint'
        explanations=body['explanations']
        assert explanations is not None and len(explanations)<=5
        assert all(e['feature'] in NAMES and isinstance(e['contribution'],float) for e in explanations)
        assert [abs(e['contribution']) for e in explanations]==sorted((abs(e['contribution']) for e in explanations),reverse=True)
        metrics=client.get('/v1/metrics',headers={'X-Service-Key':'local-ai-service-key'}).json()
        assert metrics['algorithm']=='Random Forest' and set(metrics['featureMedians'])==set(NAMES)
        assert {'prAuc95','f195','rounds'}<=set(metrics['bootstrap']) and 'brier' in metrics
        assert {'precision','recall','f1','prAuc','reviewRate','threshold'}<=set(metrics['rulesBaseline'])

def test_old_artifact_without_medians_returns_null_explanations(trained):
    with TestClient(inference.app) as client:
        del inference.bundle['metadata']['featureMedians']
        r=client.post('/v1/predict',json=request(),headers={'X-Service-Key':'local-ai-service-key'})
        assert r.status_code==200 and r.json()['explanations'] is None
