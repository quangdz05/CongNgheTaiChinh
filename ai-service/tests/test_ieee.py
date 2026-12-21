"""IEEE-CIS loaders on a tiny generated file pair with the real column layout (not real data)."""
import json

import numpy as np
import pandas as pd

import train_ieee
from features import NAMES, SCHEMA, vector


def fake_ieee(directory, n=3000, seed=0):
    rng = np.random.default_rng(seed)
    fraud = (rng.random(n) < .08).astype(int)
    tx = pd.DataFrame({
        'TransactionID': np.arange(3000000, 3000000 + n), 'isFraud': fraud,
        'TransactionDT': np.sort(rng.integers(86400, 86400 * 20, n)),
        'TransactionAmt': np.round(rng.lognormal(4, 1, n) * (1 + 2 * fraud), 3),
        'ProductCD': rng.choice(list('WCRHS'), n), 'card1': rng.integers(1000, 1100, n), 'card2': rng.choice([111., np.nan], n),
        'card3': 150., 'card4': rng.choice(['visa', 'mastercard'], n), 'card5': 226., 'card6': rng.choice(['debit', 'credit'], n),
        'addr1': rng.choice([299., 325., np.nan], n), 'addr2': rng.choice([87., 60., np.nan], n, p=[.9, .05, .05]),
        'P_emaildomain': rng.choice(['gmail.com', 'yahoo.com', None], n), 'C1': rng.integers(0, 5, n) + 3 * fraud, 'V1': rng.random(n),
    })
    has_id = rng.random(n) < .3
    identity = pd.DataFrame({'TransactionID': tx.TransactionID[has_id], 'id_30': 'Windows 10', 'id_31': 'chrome 63.0',
                             'id_33': '1920x1080', 'DeviceType': 'desktop',
                             'DeviceInfo': rng.choice(['Windows', 'iOS Device'], has_id.sum())})
    directory.mkdir(parents=True, exist_ok=True)
    tx.to_csv(directory/'train_transaction.csv', index=False)
    identity.to_csv(directory/'train_identity.csv', index=False)


def test_schema2_mapping_matches_vector_and_trains(tmp_path):
    fake_ieee(tmp_path/'data')
    frame, _ = train_ieee.read(tmp_path/'data', ['TransactionAmt', 'ProductCD', 'addr2', *train_ieee.UID, *train_ieee.DEVICE])
    rows = list(train_ieee.schema2_rows(frame))
    assert rows[0]['currency'] == 'USD' and rows[0]['channel'] == 'CARD_NOT_PRESENT'
    assert [r['timestamp'] for r in rows] == sorted(r['timestamp'] for r in rows)
    from features import engineer
    feats = engineer(rows)
    for i in range(0, len(rows), 97):
        expected = vector(rows[i], [r for r in rows if r['timestamp'] < rows[i]['timestamp']])
        assert all(abs(expected[k] - feats[i][k]) < 1e-9 for k in NAMES)
    report = train_ieee.train_schema2(tmp_path/'data', tmp_path/'art')
    assert report['featureSchemaVersion'] == SCHEMA and report['datasetSource'] == 'ieee-cis'
    assert {'merchantRisk', 'isCardNotPresent', 'threeDsMissing', 'isCrossBorder'} <= set(report['constantFeatures'])
    assert sum(report['split'][k] for k in ('train', 'validation', 'test')) == 3000
    assert json.loads((tmp_path/'art'/'metrics.json').read_text(encoding='utf-8'))['currency'] == 'USD'
    assert {'prAuc95', 'f195', 'rounds'} <= set(report['bootstrap']) and 'prAuc' in report['rulesBaseline']
    assert report['groupSplit'] is False and 0 <= report['proxyOverlap']['testRowsWithTrainProxy'] <= 1
    assert any('--group-split' in note for note in report['limitations'])


def test_group_split_keeps_each_card_proxy_in_one_partition(tmp_path):
    fake_ieee(tmp_path/'data', n=4000, seed=3)
    X, y, times, _, _, uid = train_ieee.schema2_matrix(tmp_path/'data')
    from train import chronological_bounds
    a, b = chronological_bounds(times)
    keep, a2, b2 = train_ieee.group_mask(uid, a, b)
    kept = uid[keep]
    parts = [set(kept[:a2]), set(kept[a2:b2]), set(kept[b2:])]
    assert not (parts[0] & parts[1]) and not (parts[0] & parts[2]) and not (parts[1] & parts[2])
    assert keep[:a].all()  # train rows are never dropped
    report = train_ieee.train_schema2(tmp_path/'data', tmp_path/'art', group_split=True)
    assert report['groupSplit'] is True and 'first appearance' in report['split']['method']
    assert report['split']['train'] + report['split']['validation'] + report['split']['test'] == int(keep.sum())


def test_compare_card_reuses_ieee_mapping(tmp_path):
    import compare_card
    fake_ieee(tmp_path/'data', n=4000, seed=5)
    report = compare_card.compare('ieee', [0, 1], rounds=10, data_dir=tmp_path/'data')
    assert report['source'] == 'ieee-cis-schema2' and report['samplesPerSeed'] == 4000 and report['dataSeeds'] == []
    assert {r['kind'] for r in report['results']} == {'model', 'baseline'}


def test_raw_benchmark_uses_own_schema_and_train_only_vocabulary(tmp_path):
    fake_ieee(tmp_path/'data')
    report = train_ieee.train_raw(tmp_path/'data', tmp_path/'raw')
    assert report['featureSchemaVersion'] == 'ieee-cis-raw-v1'
    assert {'ProductCD', 'card4', 'P_emaildomain', 'DeviceInfo'} <= set(report['categoricalFeatures'])
    assert 'TransactionDT' not in report['featureNames'] and 'isFraud' not in report['featureNames']
    assert report['thresholdSelection']['dataset'] == 'validation'
    assert report['thresholdSelection']['method'] == 'midpoint' and report['bootstrap']['rounds'] > 0


def test_missing_files_explain_where_to_download(tmp_path):
    try:
        train_ieee.read(tmp_path)
    except FileNotFoundError as error:
        assert 'kaggle.com' in str(error)
    else:
        raise AssertionError('expected FileNotFoundError')
