import json,sys
from pathlib import Path
import pytest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from features import vector,engineer,NAMES,default_rule_score
ROOT=Path(__file__).resolve().parents[2]
def test_shared_contract():
    f=json.loads((ROOT/'contracts/feature-v2-fixture.json').read_text())
    result=vector(f['transaction'],f['history'])
    assert list(result)==NAMES
    for key,value in f['expected'].items():assert result[key]==pytest.approx(value,abs=1e-9)
def test_equal_timestamps_do_not_leak():
    f=json.loads((ROOT/'contracts/feature-v2-fixture.json').read_text())
    tx=f['transaction'];rows=[tx,{**tx,'amount':500}]
    result=engineer(rows)
    assert result[0]['transactionCount24h']==result[1]['transactionCount24h']==0
def test_rules_baseline_respects_critical_boundary():
    f={k:0. for k in NAMES};f.update(amount=10_000,hourOfDay=12)
    assert default_rule_score(f)==1.
def test_card_features_follow_card_and_device():
    base=dict(userId='u',amount=2,deviceId='d',ipAddress='192.0.2.1',country='US',merchant='m',category='digital_goods',channel='CARD_NOT_PRESENT',threeDsVerified=False,merchantCountry='US')
    history=[{**base,'cardId':'c1','timestamp':'2026-01-02T11:10:00+00:00'},{**base,'cardId':'c1','timestamp':'2026-01-02T11:20:00+00:00','amount':6},{**base,'cardId':'c2','timestamp':'2026-01-02T10:00:00+00:00'}]
    tx={**base,'cardId':'c1','amount':400,'merchant':'other','timestamp':'2026-01-02T12:00:00+00:00','threeDsVerified':'true'}
    f=vector(tx,history)
    assert (f['cardTxCount1h'],f['cardSmallTxCount1h'],f['deviceDistinctCards'])==(2,1,2)
    assert (f['isCardNotPresent'],f['threeDsMissing'],f['isNewMerchantForCard'],f['isCrossBorder'])==(1,0,1,0)
def test_synthetic_card_stream_is_valid_and_contains_fraud():
    from train import synthetic
    rows=synthetic(2000,7)
    assert len(rows)==2000 and 0.03<sum(r['label'] for r in rows)/len(rows)<0.08
    assert {r['channel'] for r in rows}=={'CARD_PRESENT','CARD_NOT_PRESENT'}
    assert not any(r['threeDsVerified'] and r['channel']=='CARD_PRESENT' for r in rows)
    assert len(engineer(rows))==2000
def test_synthetic_stream_avoids_generator_shortcuts():
    from datetime import datetime,timezone
    from collections import defaultdict
    from features import parse_time
    from train import synthetic
    rows=synthetic(6000,11)
    times=[parse_time(r['timestamp']) for r in rows]
    assert (max(times)-min(times)).days>=21
    legit=[r for r in rows if not r['label']];fraud=[r for r in rows if r['label']]
    cnp=[r for r in legit if r['channel']=='CARD_NOT_PRESENT']
    assert .35<sum(r['threeDsVerified'] for r in cnp)/len(cnp)<.65
    assert len({r['category'] for r in legit if r['merchantCountry']!='US'})>=3
    assert any(r['country']!='US' for r in legit)
    assert any(r['channel']=='CARD_PRESENT' for r in fraud)
    cards=defaultdict(set)
    for r in rows:cards[r['userId']].add(r['cardId'])
    assert sum(len(c)>1 for c in cards.values())>=len(cards)//5
    devices=defaultdict(int)
    for r in fraud:devices[r['deviceId']]+=1
    assert len(devices)>=len(fraud)//4  # no handful of fraud-only devices carrying every incident
    late=datetime(2026,2,1,tzinfo=timezone.utc)
    shifted=synthetic(1000,11,start=late)
    assert min(parse_time(r['timestamp']) for r in shifted)>=late
    assert synthetic(1000,11)==synthetic(1000,11)
