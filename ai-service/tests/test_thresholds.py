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
    assert selection['threshold'] == expected
    assert selection['objective'] == 'f1'
    assert selection['dataset'] == 'validation'


def test_exact_f1_tie_chooses_highest_threshold():
    # Thresholds .1 and .4 both produce F1 = 2/3.
    assert select_f1_threshold([1, 0, 0, 1], [.1, .2, .3, .4])['threshold'] == .4


@pytest.mark.parametrize('labels,scores', [([0, 0], [.1, .2]), ([0, 1], [0, float('nan')]),
                                          ([0, 1], [.1, 1.1]), ([0, 1], [.1])])
def test_invalid_validation_rejected(labels, scores):
    with pytest.raises(ValueError):
        select_f1_threshold(labels, scores)


def test_metadata_records_new_selection_but_does_not_invent_legacy_provenance():
    selection = select_f1_threshold([0, 1], [.1, .8])
    metadata = dict(validationMetrics=dict(threshold=selection['threshold']), thresholdSelection=selection)
    assert model_threshold(metadata) == (.8, 'validation_f1_unique_scores')
    legacy = copy.deepcopy(metadata)
    del legacy['thresholdSelection']
    assert model_threshold(legacy) == (.8, 'saved_validation_threshold_legacy')
    metadata['thresholdSelection']['threshold'] = .5
    with pytest.raises(ValueError):
        model_threshold(metadata)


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
