"""compare_card on tiny simulated datasets: contract structure, baselines and the stability rule."""
import json

import pytest

import compare_card

METRICS = {'accuracy', 'balancedAccuracy', 'precision', 'recall', 'f1', 'prAuc', 'rocAuc', 'brier', 'reviewRate',
           'fraudAmountRecall', 'threshold'}


@pytest.fixture(scope='module')
def report():
    return compare_card.compare('synthetic', [0, 1], 1500, 20)


def test_report_follows_contract(report, tmp_path):
    assert set(report) == {'source', 'protocol', 'generatedAt', 'dataSeeds', 'samplesPerSeed', 'primaryMetric', 'selection',
                           'results', 'limitations', 'runtime'}
    assert (report['source'], report['dataSeeds'], report['samplesPerSeed'], report['primaryMetric']) == ('synthetic', [0, 1], 1500, 'prAuc')
    names = [r['name'] for r in report['results']]
    assert set(names) == {'Naive Bayes', 'Logistic Regression', 'Decision Tree', 'Random Forest', 'Extra Trees',
                          'HistGradientBoosting', compare_card.ALWAYS_ALLOW, compare_card.RULES}
    for r in report['results']:
        assert set(r) == {'name', 'description', 'kind', 'rank', 'stabilityScore', 'summary', 'bootstrap', 'fitSeconds'}
        assert set(r['summary']) == METRICS
        assert all(set(v) == {'mean', 'std', 'min', 'max'} for v in r['summary'].values())
        assert r['bootstrap']['prAuc95'][0] <= r['bootstrap']['prAuc95'][1] and r['bootstrap']['rounds'] <= 20
        assert r['stabilityScore'] == pytest.approx(r['summary']['prAuc']['mean'] - r['summary']['prAuc']['std'])
    json.dumps(report, ensure_ascii=False)  # serialisable as written to artifacts/card-comparison.json


def test_baselines_are_present_and_unranked(report):
    baselines = {r['name']: r for r in report['results'] if r['kind'] == 'baseline'}
    assert set(baselines) == {compare_card.ALWAYS_ALLOW, compare_card.RULES}
    assert all(r['rank'] is None for r in baselines.values())
    allow = baselines[compare_card.ALWAYS_ALLOW]['summary']
    assert allow['recall']['max'] == allow['reviewRate']['max'] == allow['f1']['max'] == 0
    assert allow['accuracy']['mean'] > .9  # high accuracy with zero fraud caught: why accuracy is not the criterion


def test_recommendation_follows_stability_rule(report):
    models = [r for r in report['results'] if r['kind'] == 'model']
    assert sorted(r['rank'] for r in models) == list(range(1, len(models) + 1))
    best = next(r for r in models if r['rank'] == 1)
    assert report['selection']['recommended'] == best['name']
    top = max(r['stabilityScore'] for r in models)
    assert best['stabilityScore'] >= top - compare_card.NEAR_TIE
    assert 'accuracy' in report['selection']['reason'] and compare_card.ALWAYS_ALLOW in report['selection']['reason']


def test_near_tie_prefers_lower_f1_spread():
    def entry(name, score, f1_std, brier):
        return dict(name=name, kind='model', stabilityScore=score,
                    summary=dict(f1=dict(std=f1_std), brier=dict(mean=brier)))
    results = [entry('A', .700, .09, .02), entry('B', .697, .03, .05), entry('C', .60, .01, .01)]
    best, order = compare_card.select(results)
    assert best['name'] == 'B' and [r['name'] for r in order] == ['B', 'A', 'C']
