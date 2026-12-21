"""Compare classifiers for the card model (feature schema 2) and recommend the most stable one (offline only).

Protocol (same as production training): chronological 60/20/20 split with equal timestamps kept together,
each model fitted on train only, threshold chosen by validation F1 (gap midpoint, thresholds.py), test used
once. ``--source synthetic`` repeats this on several independently generated datasets (one per data seed), so
the spread measures how much a model's result depends on the data it happened to see. ``--source ieee`` has
one real dataset: the seeds only change model randomness and the bootstrap shows test uncertainty.
"""
import argparse
import json
import platform
import time
import warnings
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import sklearn
from sklearn.metrics import (accuracy_score, average_precision_score, balanced_accuracy_score, brier_score_loss,
                             f1_score, precision_score, recall_score, roc_auc_score)

import algorithms
from features import NAMES, engineer
from simulation import synthetic
from thresholds import select_f1_threshold
from train import bootstrap, chronological_bounds, rule_scores

ROOT = Path(__file__).resolve().parent
METRICS = ('accuracy', 'balancedAccuracy', 'precision', 'recall', 'f1', 'prAuc', 'rocAuc', 'brier', 'reviewRate',
           'fraudAmountRecall', 'threshold')
ALWAYS_ALLOW = 'Luôn hợp lệ (đoán ALLOW)'
RULES = 'Điểm luật mặc định'
NEAR_TIE = .005


def evaluate(y, scores, threshold, amount):
    pred = scores >= threshold
    fraud_amount = amount[y == 1].sum()
    return dict(accuracy=float(accuracy_score(y, pred)), balancedAccuracy=float(balanced_accuracy_score(y, pred)),
                precision=float(precision_score(y, pred, zero_division=0)), recall=float(recall_score(y, pred, zero_division=0)),
                f1=float(f1_score(y, pred, zero_division=0)), prAuc=float(average_precision_score(y, scores)),
                rocAuc=float(roc_auc_score(y, scores)), brier=float(brier_score_loss(y, np.clip(scores, 0, 1))),
                reviewRate=float(pred.mean()),
                fraudAmountRecall=float(amount[(y == 1) & pred].sum()/fraud_amount) if fraud_amount else 0.,
                threshold=float(threshold))


def synthetic_dataset(samples, seed):
    rows = synthetic(samples, seed)
    X = np.array([[f[k] for k in NAMES] for f in engineer(rows)], dtype=np.float64)
    return X, np.array([r['label'] for r in rows]), np.array([r['amount'] for r in rows]), [r['timestamp'] for r in rows]


def ieee_dataset(directory, group_split=False):
    import train_ieee
    X, y, times, _, _, uid = train_ieee.schema2_matrix(directory)
    a, b = chronological_bounds(times)
    if group_split:
        keep, a, b = train_ieee.group_mask(uid, a, b)
        X, y, times = X[keep], y[keep], times[keep]
    return X, y, X[:, NAMES.index('amount')], times, (a, b)


def run(X, y, amount, a, b, seed):
    """One protocol run for every entry on one dataset; returns {name: (test metrics, test scores, fit seconds)}."""
    out = {}
    for key in algorithms.ALGORITHMS:
        estimator = algorithms.build(key, seed)
        start = time.perf_counter()
        with warnings.catch_warnings():
            # sklearn 1.6 passes a solver option newer SciPy no longer knows; harmless for lbfgs.
            warnings.filterwarnings('ignore', message='Unknown solver options')
            estimator.fit(X[:a], y[:a])
        seconds = time.perf_counter()-start
        val = estimator.predict_proba(X[a:b])[:, 1]
        threshold = select_f1_threshold(y[a:b], val)['threshold']
        test = estimator.predict_proba(X[b:])[:, 1]
        out[algorithms.name(key)] = (evaluate(y[b:], test, threshold, amount[b:]), test, seconds)
    rules = rule_scores(X)
    threshold = select_f1_threshold(y[a:b], rules[a:b])['threshold']
    out[RULES] = (evaluate(y[b:], rules[b:], threshold, amount[b:]), rules[b:], 0.)
    # Predicting ALLOW for everything: constant score 0, nothing reaches the threshold 1.
    constant = np.zeros(len(y)-b)
    out[ALWAYS_ALLOW] = (evaluate(y[b:], constant, 1., amount[b:]), constant, 0.)
    return out


def say(text):
    """Console output that survives non-UTF-8 Windows consoles."""
    print(str(text).encode('ascii', 'replace').decode('ascii'))


def number(value, digits=3):
    return f'{value:.{digits}f}'.replace('.', ',')


def select(results):
    models = sorted((r for r in results if r['kind'] == 'model'), key=lambda r: -r['stabilityScore'])
    top = models[0]['stabilityScore']
    close = [r for r in models if r['stabilityScore'] >= top-NEAR_TIE]
    best = min(close, key=lambda r: (r['summary']['f1']['std'], r['summary']['brier']['mean']))
    order = [best]+[r for r in models if r is not best]
    for rank, r in enumerate(order, 1):
        r['rank'] = rank
    return best, order


def reason(best, order, results, runs):
    s = best['summary']
    allow = next(r for r in results if r['name'] == ALWAYS_ALLOW)['summary']
    rules = next(r for r in results if r['name'] == RULES)['summary']
    runner = order[1] if len(order) > 1 else None
    text = (f"{best['name']} có PR-AUC test trung bình {number(s['prAuc']['mean'])} ± {number(s['prAuc']['std'])} qua {runs} "
            f"(thấp nhất {number(s['prAuc']['min'])}), cận dưới thận trọng = {number(best['stabilityScore'])}, "
            f"F1 {number(s['f1']['mean'])} ± {number(s['f1']['std'])}, Brier {number(s['brier']['mean'])}.")
    if runner:
        gap = best['stabilityScore']-runner['stabilityScore']
        r = runner['summary']
        text += (f" Xếp sau là {runner['name']}: PR-AUC {number(r['prAuc']['mean'])} ± {number(r['prAuc']['std'])}, cận dưới {number(runner['stabilityScore'])}, "
                 f"F1 {number(r['f1']['mean'])} ± {number(r['f1']['std'])}"
                 + (f"; chênh lệch {number(abs(gap))} nằm trong ngưỡng gần hòa {number(NEAR_TIE)} nên ưu tiên độ lệch F1 thấp hơn rồi Brier thấp hơn." if abs(gap) <= NEAR_TIE
                    else f"; {best['name']} được chọn vì kết quả ít dao động hơn giữa các lần chạy, không phải vì trung bình cao nhất."
                    if r['prAuc']['mean'] > s['prAuc']['mean'] else '.'))
        lo, hi = best['bootstrap']['prAuc95'], runner['bootstrap']['prAuc95']
        if lo[0] <= hi[1] and hi[0] <= lo[1]:
            text += (f" Khoảng tin cậy bootstrap 95% của PR-AUC ({number(lo[0])}–{number(lo[1])} và {number(hi[0])}–{number(hi[1])}) chồng lấn, "
                     "nên hai mô hình chưa khác nhau có ý nghĩa thống kê; tiêu chí ổn định dùng để chọn một cách nhất quán.")
    text += (f" Điểm luật mặc định đạt PR-AUC {number(rules['prAuc']['mean'])}, F1 {number(rules['f1']['mean'])}. "
             f"Không dùng accuracy làm tiêu chí chính: baseline '{ALWAYS_ALLOW}' đạt accuracy {number(allow['accuracy']['mean'])} "
             f"nhưng recall {number(allow['recall']['mean'])} — không bắt được giao dịch gian lận nào, vì gian lận chỉ chiếm vài phần trăm. "
             "PR-AUC đo khả năng xếp hạng gian lận lên trước, không phụ thuộc ngưỡng và phản ánh đúng dữ liệu mất cân bằng.")
    return text


def compare(source='synthetic', seeds=(0, 1, 2, 3, 4), samples=8000, rounds=1000, data_dir=None, group_split=False):
    seeds = list(seeds)
    per_seed, keep_first, total = [], None, samples
    if source == 'synthetic':
        for seed in seeds:
            X, y, amount, times = synthetic_dataset(samples, seed)
            a, b = chronological_bounds(times)
            for part in (y[:a], y[a:b], y[b:]):
                if len(set(part.tolist())) != 2:
                    raise ValueError('Each chronological partition must contain both classes; increase --samples')
            result = run(X, y, amount, a, b, seed)
            per_seed.append(result)
            if keep_first is None:
                keep_first = y[b:]
            say(f'data seed {seed}: ' + ', '.join(f"{k} {v[0]['prAuc']:.3f}" for k, v in result.items()))
    else:
        X, y, amount, _, (a, b) = ieee_dataset(data_dir or ROOT/'data'/'ieee-cis', group_split)
        keep_first, total = y[b:], int(len(y))
        for seed in seeds:
            per_seed.append(run(X, y, amount, a, b, seed))
            say(f'model seed {seed} done')
    results = []
    for name in per_seed[0]:
        kind = 'baseline' if name in (RULES, ALWAYS_ALLOW) else 'model'
        values = [run_[name][0] for run_ in per_seed]
        summary = {k: dict(mean=float(np.mean([v[k] for v in values])), std=float(np.std([v[k] for v in values])),
                           min=float(np.min([v[k] for v in values])), max=float(np.max([v[k] for v in values]))) for k in METRICS}
        first = per_seed[0][name]
        key = next((k for k, v in algorithms.ALGORITHMS.items() if v[0] == name), None)
        description = (algorithms.ALGORITHMS[key][1] if key else
                       'Điểm cao nhất của các luật mặc định (features.default_rule_score); ngưỡng chọn trên validation như mô hình'
                       if name == RULES else 'Điểm hằng 0, ngưỡng 1: mọi giao dịch đều ALLOW, không cần huấn luyện')
        results.append(dict(name=name, description=description, kind=kind, rank=None,
                            stabilityScore=summary['prAuc']['mean']-summary['prAuc']['std'], summary=summary,
                            bootstrap=bootstrap(keep_first, first[1], first[0]['threshold'], rounds, 0),
                            fitSeconds=float(np.mean([run_[name][2] for run_ in per_seed]))))
    best, order = select(results)
    results = order+[r for r in results if r['kind'] == 'baseline']
    if source == 'synthetic':
        protocol = (f'Dữ liệu mô phỏng: {len(seeds)} bộ dữ liệu độc lập (data seed {seeds}), mỗi bộ {samples} giao dịch. Với mỗi bộ: '
                    'chia theo thời gian 60/20/20 (giữ cùng timestamp trong một tập), huấn luyện trên train, chọn ngưỡng F1 trên validation '
                    '(điểm giữa khoảng điểm, như mô hình hệ thống), đo một lần trên test. Tóm tắt = trung bình/độ lệch chuẩn/min/max qua các bộ; '
                    'bootstrap trên test của bộ đầu tiên.')
    else:
        protocol = ('IEEE-CIS ánh xạ sang feature schema 2, một bộ dữ liệu thật, chia theo thời gian 60/20/20'
                    + (' và giữ mỗi mã thẻ đại diện trong một tập' if group_split else '') +
                    f'; seed {seeds} chỉ thay đổi tính ngẫu nhiên của mô hình; bootstrap trên test cho độ bất định.')
    return dict(
        source='synthetic' if source == 'synthetic' else 'ieee-cis-schema2', protocol=protocol,
        generatedAt=datetime.now(timezone.utc).isoformat(), dataSeeds=seeds if source == 'synthetic' else [],
        samplesPerSeed=total, primaryMetric='prAuc',
        selection=dict(
            rule=('Xếp hạng các mô hình (không tính baseline) theo điểm ổn định = PR-AUC trung bình − độ lệch chuẩn PR-AUC '
                  'qua các lần chạy (ước lượng cận dưới thận trọng). Nếu chênh lệch với mô hình đứng đầu ≤ 0,005 thì coi như hòa '
                  'và chọn mô hình có độ lệch chuẩn F1 thấp hơn, rồi Brier trung bình thấp hơn.'),
            recommended=best['name'], reason=reason(best, order, results, f'{len(seeds)} bộ dữ liệu mô phỏng độc lập' if source == 'synthetic' else f'{len(seeds)} seed mô hình')),
        results=results,
        limitations=[
            'Dữ liệu mô phỏng có kịch bản do nhóm tự thiết kế; xếp hạng thuật toán trên dữ liệu này không chứng minh hiệu quả trên giao dịch thật.'
            if source == 'synthetic' else 'Chỉ có một bộ dữ liệu IEEE-CIS: độ lệch chuẩn chỉ phản ánh tính ngẫu nhiên của mô hình, không phản ánh biến động dữ liệu.',
            'Naive Bayes và Logistic Regression là mô hình tất định: với cùng dữ liệu, độ lệch giữa các lần chạy chỉ đến từ dữ liệu.',
            'Brier tính trên predict_proba thô; trọng số lớp cân bằng làm điểm cao hơn xác suất thật nên Brier chỉ dùng để so sánh tương đối.',
            'Ngưỡng tối đa F1 trên validation không tính chi phí nghiệp vụ (chi phí bỏ sót gian lận và chi phí kiểm tra thủ công).',
            'Mỗi tập test chỉ có vài chục đến vài trăm giao dịch gian lận; khác biệt nằm trong khoảng tin cậy bootstrap không có ý nghĩa thống kê.'],
        runtime=dict(python=platform.python_version(), sklearn=sklearn.__version__, numpy=np.__version__))


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--source', choices=['synthetic', 'ieee'], default='synthetic')
    parser.add_argument('--seeds', type=int, nargs='+', default=[0, 1, 2, 3, 4])
    parser.add_argument('--samples', type=int, default=8000)
    parser.add_argument('--bootstrap', type=int, default=1000)
    parser.add_argument('--data-dir', type=Path, default=ROOT/'data'/'ieee-cis')
    parser.add_argument('--group-split', action='store_true', help='IEEE only: keep each card proxy in one partition')
    parser.add_argument('--output', type=Path, default=ROOT/'artifacts'/'card-comparison.json')
    args = parser.parse_args()
    if args.source == 'synthetic' and args.samples < 1000:
        parser.error('Use at least 1000 synthetic samples')
    report = compare(args.source, args.seeds, args.samples, args.bootstrap, args.data_dir, args.group_split)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    tmp = args.output.with_suffix('.tmp')
    tmp.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    tmp.replace(args.output)
    for r in report['results']:
        s = r['summary']
        say(f"{r['name']:26s} PR-AUC {s['prAuc']['mean']:.3f}±{s['prAuc']['std']:.3f} F1 {s['f1']['mean']:.3f}±{s['f1']['std']:.3f} "
              f"acc {s['accuracy']['mean']:.4f} brier {s['brier']['mean']:.3f} stab {r['stabilityScore']:.3f} rank {r['rank']}")
    say(f"Recommended: {report['selection']['recommended']} -> {args.output}")


if __name__ == '__main__':
    main()
