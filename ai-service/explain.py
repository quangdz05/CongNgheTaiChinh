"""Per-prediction explanations shared by /v1/predict and the personal workspace (inference only)."""
import numpy as np

from features import NAMES


def score_and_explain(model, f, top=5):
    """Score plus top features by |score(x) - score(x with that feature set to its training median)|.

    One batched predict_proba of 1+17 rows. Old artifacts without featureMedians get explanations=None.
    Contribution > 0 means the actual value pushes the score up compared with a typical training value.
    These describe the model's sensitivity, not causes of fraud.
    """
    x = np.array([f[k] for k in NAMES], dtype=np.float64)
    medians = model['metadata'].get('featureMedians')
    if not isinstance(medians, dict) or set(medians) != set(NAMES):
        return float(model['model'].predict_proba(x[None, :])[0, 1]), None
    batch = np.repeat(x[None, :], len(NAMES)+1, axis=0)
    for i, k in enumerate(NAMES):
        batch[i+1, i] = float(medians[k])
    scores = model['model'].predict_proba(batch)[:, 1]
    contributions = scores[0]-scores[1:]
    order = [i for i in sorted(range(len(NAMES)), key=lambda i: (-abs(contributions[i]), i)) if contributions[i] != 0][:top]
    return float(scores[0]), [dict(feature=NAMES[i], value=float(x[i]), contribution=float(contributions[i])) for i in order]
