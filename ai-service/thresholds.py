"""Validation-only F1 selection and reading thresholds from model metadata."""
import math

import numpy as np
from sklearn.metrics import precision_recall_curve

LEGACY = ('unique_scores', 'highest_threshold')
MIDPOINT = ('midpoint', 'plateau_midpoint')


def select_f1_threshold(labels, scores):
    """Max validation F1, placed in the middle of its score gap.

    Every threshold in (s_below, s_best] yields the same validation confusion matrix, where s_best is the
    max-F1 candidate (exact F1 ties resolved towards fewer alerts) and s_below the next lower distinct
    validation score. The old rule put the threshold at s_best, right next to a validation score, so a
    slightly lower test score flipped the decision. The midpoint keeps the validation result identical
    and leaves the same margin on both sides of the gap.
    """
    labels, scores = np.asarray(labels), np.asarray(scores)
    if (labels.ndim != 1 or scores.shape != labels.shape or set(labels.tolist()) != {0, 1}
            or not np.isfinite(scores).all() or ((scores < 0) | (scores > 1)).any()):
        raise ValueError('Validation requires both classes and finite scores in [0, 1].')
    precision, recall, candidates = precision_recall_curve(labels, scores)
    denominator = precision[:-1] + recall[:-1]
    f1 = np.divide(2 * precision[:-1] * recall[:-1], denominator,
                   out=np.zeros_like(denominator), where=denominator != 0)
    # Candidates are ascending. Resolve exact ties towards fewer alerts.
    best = float(candidates[np.flatnonzero(f1 == f1.max())[-1]])
    below = scores[scores < best]
    low = float(below.max()) if below.size else 0.
    threshold = (low + best) / 2
    # Floating point safety: the midpoint must reproduce the max-F1 validation predictions exactly.
    if not (low < threshold <= best) or not np.array_equal(scores >= threshold, scores >= best):
        threshold = best
    return dict(threshold=float(threshold), objective='f1', dataset='validation',
                method=MIDPOINT[0], tieBreak=MIDPOINT[1], comparison='>=',
                plateau=dict(low=low, high=best, lowInclusive=False, highInclusive=True))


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
                or selection.get('dataset') != 'validation' or selection.get('comparison') != '>='):
            raise ValueError('Inconsistent threshold selection metadata.')
        rule = (selection.get('method'), selection.get('tieBreak'))
        if rule == LEGACY:
            method = 'validation_f1_unique_scores'
        elif rule == MIDPOINT:
            method = 'validation_f1_midpoint'
        else:
            raise ValueError('Inconsistent threshold selection metadata.')
    else:
        # Do not invent selection provenance for artifacts that did not record it.
        method = 'saved_validation_threshold_legacy'
    return float(threshold), method
