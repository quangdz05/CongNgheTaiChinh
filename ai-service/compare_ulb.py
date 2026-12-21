"""Compare classifiers on the real ULB credit-card data with one shared protocol (offline only).

Same chronological 60/20/20 split as train_ulb.py (exact duplicates removed, equal times kept together),
each model fitted on train only, its threshold chosen by F1 on validation, then measured once on test.
Stochastic models run over several seeds; test uncertainty is shown with a bootstrap. Output: JSON report.
"""
import argparse
import json
import platform
import time
from pathlib import Path

import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, precision_recall_curve
from sklearn.naive_bayes import GaussianNB
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier

from thresholds import select_f1_threshold
from train import metrics
from train_ulb import ULB_NAMES, chronological_split

ROOT = Path(__file__).resolve().parent


def models(seed):
    """Name -> (description, estimator, stochastic). Class imbalance handled by class weights, never by test data."""
    return {
        'Naive Bayes': ('GaussianNB, standardized inputs', make_pipeline(StandardScaler(), GaussianNB()), False),
        'Logistic Regression': ('L2, C=1, class_weight=balanced, standardized inputs',
                                make_pipeline(StandardScaler(), LogisticRegression(C=1., class_weight='balanced', max_iter=5000)), False),
        'Decision Tree': ('max_depth=8, min_samples_leaf=20, class_weight=balanced',
                          DecisionTreeClassifier(max_depth=8, min_samples_leaf=20, class_weight='balanced', random_state=seed), True),
        'Random Forest': ('300 trees, min_samples_leaf=2, max_features=sqrt, class_weight=balanced_subsample',
                          RandomForestClassifier(n_estimators=300, min_samples_leaf=2, max_features='sqrt',
                                                 class_weight='balanced_subsample', n_jobs=-1, random_state=seed), True),
        'HistGradientBoosting': ('160 iterations, 15 leaves, lr=0.08, l2=2, class_weight=balanced (system model)',
                                 HistGradientBoostingClassifier(max_iter=160, max_leaf_nodes=15, learning_rate=.08, l2_regularization=2.,
                                                                early_stopping=False, class_weight='balanced', random_state=seed), True),
    }


def money(y, pred, amount):
    """Share of fraudulent money caught, and money held up on legitimate payments."""
    fraud = amount[y == 1].sum()
    return dict(fraudAmountTotal=float(fraud), fraudAmountCaught=float(amount[(y == 1) & pred].sum()),
                fraudAmountRecall=float(amount[(y == 1) & pred].sum() / fraud) if fraud else 0.,
                legitimateAmountFlagged=float(amount[(y == 0) & pred].sum()))


def bootstrap(y, scores, threshold, rounds, seed):
    rng = np.random.default_rng(seed)
    ap, f1 = [], []
    for _ in range(rounds):
        i = rng.integers(0, len(y), len(y))
        if y[i].sum() == 0:
            continue
        ap.append(average_precision_score(y[i], scores[i]))
        p = scores[i] >= threshold
        tp = (p & (y[i] == 1)).sum()
        f1.append(2 * tp / (p.sum() + y[i].sum()))
    q = lambda v: [float(np.percentile(v, 2.5)), float(np.percentile(v, 97.5))]
    return dict(prAuc95=q(ap), f195=q(f1), rounds=len(ap))


def curve(y, scores, points=60):
    precision, recall, _ = precision_recall_curve(y, scores)
    keep = np.unique(np.linspace(0, len(recall) - 1, points).astype(int))
    return [dict(recall=float(recall[k]), precision=float(precision[k])) for k in keep]


def compare(csv_path, seeds, rounds):
    frame = pd.read_csv(csv_path)
    if set(frame.columns) != set(ULB_NAMES + ['Class']):
        raise ValueError('ULB CSV must contain Time, V1..V28, Amount, Class')
    original = len(frame)
    frame, a, b = chronological_split(frame.drop_duplicates())
    X, y, amount = frame[ULB_NAMES].to_numpy(), frame.Class.to_numpy(dtype=int), frame.Amount.to_numpy()
    parts = dict(train=(0, a), validation=(a, b), test=(b, len(y)))
    dataset = dict(originalRows=original, rows=int(len(y)), duplicatesRemoved=original - int(len(y)),
                   fraud=int(y.sum()), fraudRate=float(y.mean()), timeSpanHours=float(frame.Time.max() / 3600),
                   amount={k: dict(median=float(np.median(amount[y == c])), mean=float(amount[y == c].mean()),
                                   p95=float(np.percentile(amount[y == c], 95)), max=float(amount[y == c].max()))
                           for k, c in (('legitimate', 0), ('fraud', 1))},
                   split={k: dict(rows=e - s, fraud=int(y[s:e].sum()), fromHour=float(frame.Time.iloc[s] / 3600),
                                  toHour=float(frame.Time.iloc[e - 1] / 3600)) for k, (s, e) in parts.items()})
    results, best = [], None
    for name in models(0):
        description, _, stochastic = models(0)[name]
        runs = []
        for seed in (seeds if stochastic else seeds[:1]):
            estimator = models(seed)[name][1]
            start = time.perf_counter()
            estimator.fit(X[:a], y[:a])
            fit_seconds = time.perf_counter() - start
            val = estimator.predict_proba(X[a:b])[:, 1]
            selection = select_f1_threshold(y[a:b], val)
            test = estimator.predict_proba(X[b:])[:, 1]
            pred = test >= selection['threshold']
            runs.append(dict(seed=seed, fitSeconds=fit_seconds, threshold=selection['threshold'],
                             validation=metrics(y[a:b], val, selection['threshold']),
                             test=metrics(y[b:], test, selection['threshold']) | money(y[b:], pred, amount[b:]),
                             _scores=test, _estimator=estimator))
        first = runs[0]
        summary = {k: dict(mean=float(np.mean([r['test'][k] for r in runs])), std=float(np.std([r['test'][k] for r in runs])))
                   for k in ('precision', 'recall', 'f1', 'prAuc', 'rocAuc', 'reviewRate', 'fraudAmountRecall')}
        entry = dict(name=name, description=description, seeds=[r['seed'] for r in runs], summary=summary,
                     validationSeed0=first['validation'], testSeed0=first['test'], fitSeconds=float(np.mean([r['fitSeconds'] for r in runs])),
                     bootstrapSeed0=bootstrap(y[b:], first['_scores'], first['threshold'], rounds, 0),
                     prCurveSeed0=curve(y[b:], first['_scores']))
        results.append(entry)
        if best is None or summary['prAuc']['mean'] > best[0]['summary']['prAuc']['mean']:
            best = (entry, first['_estimator'])
        print(f"{name:22s} PR-AUC {summary['prAuc']['mean']:.4f}±{summary['prAuc']['std']:.4f} F1 {summary['f1']['mean']:.4f} ({entry['fitSeconds']:.1f}s)")
    importance = permutation_importance(best[1], X[b:], y[b:], scoring='average_precision', n_repeats=5, random_state=0, n_jobs=1)
    order = np.argsort(-importance.importances_mean)
    return dict(
        source='ULB Credit Card Fraud Detection (real European card transactions, September 2013)',
        protocol='chronological 60/20/20 on Time, exact duplicates removed, equal times kept together; threshold = max F1 on validation; test used once',
        dataset=dataset, seeds=seeds, results=results,
        best=dict(name=best[0]['name'], by='mean test PR-AUC'),
        permutationImportance=dict(model=best[0]['name'], scoring='average_precision on test', repeats=5,
                                   features=[dict(name=ULB_NAMES[i], drop=float(importance.importances_mean[i]),
                                                  std=float(importance.importances_std[i])) for i in order]),
        runtime=dict(python=platform.python_version(), sklearn=sklearn.__version__, numpy=np.__version__, pandas=pd.__version__),
        limitations=['V1..V28 are PCA components: features cannot be interpreted or rebuilt from the transaction form.',
                     'Two days of 2013 European data; results do not transfer to other markets or years as they stand.',
                     'Scores are not calibrated probabilities; F1 threshold does not weigh business cost.',
                     'Test holds few frauds, so differences inside the bootstrap intervals are not meaningful.'])


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--csv', type=Path, default=ROOT/'data'/'creditcard.csv')
    parser.add_argument('--output', type=Path, default=ROOT/'artifacts'/'ulb'/'comparison.json')
    parser.add_argument('--seeds', type=int, nargs='+', default=[0, 1, 2, 3, 4])
    parser.add_argument('--bootstrap', type=int, default=1000)
    args = parser.parse_args()
    report = compare(args.csv, args.seeds, args.bootstrap)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'Best by mean test PR-AUC: {report["best"]["name"]} -> {args.output}')


if __name__ == '__main__':
    main()
