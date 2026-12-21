import copy

import numpy as np
import pytest
from fastapi import HTTPException
from sklearn.metrics import f1_score

import hybrid_models
from thresholds import model_threshold, select_f1_threshold


def test_selection_matches_exhaustive_validation_search():
    rng = np.random.default_rng(42)
    labels = np.array([0, 1] * 30)
    scores = np.round(rng.random(len(labels)), 2)
    expected = max(np.unique(scores), key=lambda t: (f1_score(labels, scores >= t), t))
    selection = select_f1_threshold(labels, scores)
    # Same validation predictions as the exhaustive best, threshold strictly inside its score gap.
    assert np.array_equal(scores >= selection['threshold'], scores >= expected)
    below = scores[scores < expected].max(initial=0.)
    assert selection['threshold'] == pytest.approx((below + expected) / 2)
    assert below < selection['threshold'] < expected
    assert selection['plateau'] == dict(low=below, high=expected, lowInclusive=False, highInclusive=True)
    assert (selection['objective'], selection['dataset'], selection['method'], selection['tieBreak']) == (
        'f1', 'validation', 'midpoint', 'plateau_midpoint')


def test_exact_f1_tie_keeps_fewer_alerts_then_takes_gap_midpoint():
    # Thresholds .1 and .4 both produce F1 = 2/3; .4 alerts less, its gap is (.3, .4].
    assert select_f1_threshold([1, 0, 0, 1], [.1, .2, .3, .4])['threshold'] == pytest.approx(.35)


def test_polarized_scores_do_not_put_threshold_next_to_a_fraud_score():
    # Old rule chose .944 (the lowest fraud score); a test fraud at .935 was then missed.
    labels = [0] * 50 + [1] * 5
    scores = [.01] * 45 + [.02, .03, .05, .2, .5] + [.944, .97, .99, .995, .999]
    selection = select_f1_threshold(labels, scores)
    assert selection['threshold'] == pytest.approx((.5 + .944) / 2)
    assert .935 >= selection['threshold']


def test_lowest_score_candidate_and_adjacent_floats_keep_predictions():
    assert select_f1_threshold([1, 1, 0], [.3, .3, .3])['threshold'] == pytest.approx(.15)
    tiny = np.nextafter(.5, 1)
    selection = select_f1_threshold([0, 1], [.5, tiny])
    assert np.array_equal(np.array([.5, tiny]) >= selection['threshold'], [False, True])


@pytest.mark.parametrize('labels,scores', [([0, 0], [.1, .2]), ([0, 1], [0, float('nan')]),
                                          ([0, 1], [.1, 1.1]), ([0, 1], [.1])])
def test_invalid_validation_rejected(labels, scores):
    with pytest.raises(ValueError):
        select_f1_threshold(labels, scores)


def test_metadata_records_new_selection_but_does_not_invent_legacy_provenance():
    selection = select_f1_threshold([0, 1], [.1, .8])
    metadata = dict(validationMetrics=dict(threshold=selection['threshold']), thresholdSelection=selection)
    assert model_threshold(metadata) == (pytest.approx(.45), 'validation_f1_midpoint')
    old = dict(validationMetrics=dict(threshold=.8), thresholdSelection=dict(
        threshold=.8, objective='f1', dataset='validation', method='unique_scores', tieBreak='highest_threshold', comparison='>='))
    assert model_threshold(old) == (.8, 'validation_f1_unique_scores')
    legacy = copy.deepcopy(metadata)
    del legacy['thresholdSelection']
    assert model_threshold(legacy) == (pytest.approx(.45), 'saved_validation_threshold_legacy')
    for change in (dict(threshold=.5), dict(method='unique_scores'), dict(tieBreak='highest_threshold'),
                   dict(method='other'), dict(comparison='>')):
        broken = copy.deepcopy(metadata)
        broken['thresholdSelection'].update(change)
        with pytest.raises(ValueError):
            model_threshold(broken)


@pytest.mark.parametrize('value', [None, True, '0.4', float('nan'), float('inf'), -.1, 1.1])
def test_invalid_artifact_threshold_rejected(value):
    with pytest.raises(ValueError):
        model_threshold(dict(validationMetrics=dict(threshold=value)))


def test_model_activation_rejects_missing_threshold():
    from features import NAMES, SCHEMA
    from test_hybrid_models import FixedModel
    bundle = dict(model=FixedModel(.8), metadata=dict(modelVersion='no-threshold',
                  featureNames=NAMES, featureSchemaVersion=SCHEMA))
    with pytest.raises(HTTPException) as error:
        hybrid_models.validate(bundle)
    assert error.value.status_code == 409
