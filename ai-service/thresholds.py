"""Validation-only F1 selection and reading thresholds from model metadata."""
import math

import numpy as np
from sklearn.metrics import precision_recall_curve


def select_f1_threshold(labels, scores):
    labels, scores = np.asarray(labels), np.asarray(scores)
    if (labels.ndim != 1 or scores.shape != labels.shape or set(labels.tolist()) != {0, 1}
            or not np.isfinite(scores).all() or ((scores < 0) | (scores > 1)).any()):
        raise ValueError('Validation requires both classes and finite scores in [0, 1].')
    precision, recall, candidates = precision_recall_curve(labels, scores)
    denominator = precision[:-1] + recall[:-1]
    f1 = np.divide(2 * precision[:-1] * recall[:-1], denominator,
                   out=np.zeros_like(denominator), where=denominator != 0)
    # Candidates are ascending. Resolve exact ties towards fewer alerts.
    threshold = float(candidates[np.flatnonzero(f1 == f1.max())[-1]])
    return dict(threshold=threshold, objective='f1', dataset='validation',
                method='unique_scores', tieBreak='highest_threshold', comparison='>=')


def model_threshold(metadata):
    """Older artifacts retain their saved validation threshold, never a policy default."""
    threshold = metadata.get('validationMetrics', {}).get('threshold')
    if isinstance(threshold, bool) or not isinstance(threshold, (int, float)):
        raise ValueError('Model has no numeric validation threshold.')
    if not math.isfinite(threshold) or not 0 <= threshold <= 1:
        raise ValueError('Model validation threshold must be finite and in [0, 1].')
    selection = metadata.get('thresholdSelection')
    if selection is not None:
        if (selection.get('threshold') != threshold or selection.get('objective') != 'f1'
                or selection.get('dataset') != 'validation' or selection.get('comparison') != '>='
                or selection.get('method') != 'unique_scores'
                or selection.get('tieBreak') != 'highest_threshold'):
            raise ValueError('Inconsistent threshold selection metadata.')
        method = 'validation_f1_unique_scores'
    else:
        # Do not invent selection provenance for artifacts that did not record it.
        method = 'saved_validation_threshold_legacy'
    return float(threshold), method
