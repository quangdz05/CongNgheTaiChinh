"""Classifier factory shared by train.py and compare_card.py (feature schema 2, offline only).

Class imbalance is handled by class weights fitted on the training partition, never by test data.
Linear and Bayes models get a signed log1p transform plus standardization because amounts and counts
are heavy-tailed; tree models use the raw features.
"""
import numpy as np
from sklearn.ensemble import ExtraTreesClassifier, HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.naive_bayes import GaussianNB
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import FunctionTransformer, StandardScaler
from sklearn.tree import DecisionTreeClassifier

DEFAULT = 'hgb'  # recommended by compare_card.py (artifacts/card-comparison.json, 18/12/2026)


def signed_log1p(x):
    return np.sign(x)*np.log1p(np.abs(x))


def _log_scale():
    return [FunctionTransformer(signed_log1p), StandardScaler()]


# key -> (display name, description, stochastic, factory(seed))
ALGORITHMS = {
    'nb': ('Naive Bayes', 'GaussianNB; signed log1p + standardized inputs', False,
           lambda seed: make_pipeline(*_log_scale(), GaussianNB())),
    'lr': ('Logistic Regression', 'L2, C=1, class_weight=balanced; signed log1p + standardized inputs', False,
           lambda seed: make_pipeline(*_log_scale(), LogisticRegression(C=1., class_weight='balanced', max_iter=5000))),
    'dt': ('Decision Tree', 'max_depth=8, min_samples_leaf=20, class_weight=balanced', True,
           lambda seed: DecisionTreeClassifier(max_depth=8, min_samples_leaf=20, class_weight='balanced', random_state=seed)),
    'rf': ('Random Forest', '300 trees, min_samples_leaf=3, max_features=sqrt, class_weight=balanced_subsample', True,
           lambda seed: RandomForestClassifier(n_estimators=300, min_samples_leaf=3, max_features='sqrt',
                                               class_weight='balanced_subsample', n_jobs=-1, random_state=seed)),
    'et': ('Extra Trees', '300 trees, min_samples_leaf=3, max_features=sqrt, class_weight=balanced_subsample', True,
           lambda seed: ExtraTreesClassifier(n_estimators=300, min_samples_leaf=3, max_features='sqrt',
                                             class_weight='balanced_subsample', n_jobs=-1, random_state=seed)),
    'hgb': ('HistGradientBoosting', '160 iterations, 15 leaves, lr=0.08, l2=2, class_weight=balanced (system model)', True,
            lambda seed: HistGradientBoostingClassifier(max_iter=160, max_leaf_nodes=15, learning_rate=.08, l2_regularization=2.,
                                                        early_stopping=False, random_state=seed, class_weight='balanced')),
}


def build(key, seed):
    return ALGORITHMS[key][3](seed)


def name(key):
    return ALGORITHMS[key][0]


def for_inference(model):
    """Single-row scoring is faster without a thread pool; training parallelism is not needed afterwards."""
    if 'n_jobs' in model.get_params():
        model.set_params(n_jobs=1)
    return model
