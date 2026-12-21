"""compare_ulb on a small generated file with the ULB column layout (not real data)."""
import numpy as np
import pandas as pd

import compare_ulb
from train_ulb import ULB_NAMES


def test_every_model_shares_split_threshold_and_reports_money(tmp_path):
    rng = np.random.default_rng(1)
    n = 2400
    y = (rng.random(n) < .05).astype(int)
    frame = pd.DataFrame(rng.normal(size=(n, 28)), columns=[f'V{i}' for i in range(1, 29)])
    frame['V14'] -= 3 * y
    frame['Time'] = np.sort(rng.integers(0, 172800, n)).astype(float)
    frame['Amount'] = np.round(rng.lognormal(3, 1, n), 2)
    frame['Class'] = y
    path = tmp_path/'ulb.csv'
    frame[ULB_NAMES + ['Class']].to_csv(path, index=False)
    report = compare_ulb.compare(path, [0, 1], 20)
    names = [r['name'] for r in report['results']]
    assert names == ['Naive Bayes', 'Logistic Regression', 'Decision Tree', 'Random Forest', 'HistGradientBoosting']
    split = report['dataset']['split']
    assert sum(split[k]['rows'] for k in ('train', 'validation', 'test')) == report['dataset']['rows']
    for r in report['results']:
        assert r['seeds'] == ([0] if r['name'] in ('Naive Bayes', 'Logistic Regression') else [0, 1])
        assert 0 <= r['testSeed0']['fraudAmountRecall'] <= 1
        assert r['testSeed0']['threshold'] == r['validationSeed0']['threshold']
        assert r['bootstrapSeed0']['prAuc95'][0] <= r['bootstrapSeed0']['prAuc95'][1]
    assert report['best']['name'] in names
    assert report['permutationImportance']['features'][0]['name'] == 'V14'
