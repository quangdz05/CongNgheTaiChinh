"""Explicit, administrator-controlled snapshots for native Hybrid inference."""
import os
import threading
from pathlib import Path

import joblib
from fastapi import HTTPException

from features import NAMES, SCHEMA
from thresholds import model_threshold

SELECTION = Path(__file__).resolve().parent/'artifacts'/'hybrid-selection.joblib'
# Điều kiện tối thiểu để một mô hình được áp dụng cho Hybrid toàn hệ thống. Đây là cổng chặn mô hình không đủ bằng chứng,
# không phải chứng nhận mô hình tốt: số gian lận trong test quá ít thì mọi chỉ số đều không ổn định.
MIN_TEST_FRAUD = 20
MAX_REVIEW_RATE = 0.15
lock = threading.RLock()
_cache = None
_stamp = None


def validate(bundle):
    metadata = bundle['metadata']
    if (metadata.get('featureSchemaVersion') != SCHEMA or metadata.get('featureNames') != NAMES
            or not metadata.get('modelVersion') or not hasattr(bundle.get('model'), 'predict_proba')):
        raise HTTPException(409, 'Mô hình không tương thích với đặc trưng giao dịch thẻ (schema 2).')
    try:
        model_threshold(metadata)
    except (ValueError, TypeError, AttributeError) as exc:
        raise HTTPException(409, 'Mô hình thiếu ngưỡng validation hợp lệ. Cần chọn mô hình khác hoặc huấn luyện lại offline.') from exc
    return bundle


def _number(value):
    return value if isinstance(value, (int, float)) and not isinstance(value, bool) and value == value else None


def promotion_checks(metadata):
    """Ba điều kiện đo trên chính tập test của mô hình: đủ gian lận, hơn mốc luật trên cùng tập test, tỷ lệ cần kiểm tra vừa sức xử lý."""
    test = metadata.get('testMetrics') or {}
    rules = metadata.get('rulesBaseline') or {}
    matrix = test.get('confusionMatrix')
    try:
        frauds = int(matrix[1][0]) + int(matrix[1][1])
    except (TypeError, ValueError, IndexError, KeyError):
        frauds = None
    pr_auc, rules_pr_auc, review_rate = _number(test.get('prAuc')), _number(rules.get('prAuc')), _number(test.get('reviewRate'))
    return [
        dict(code='TEST_FRAUD', label=f'Tập test có ít nhất {MIN_TEST_FRAUD} giao dịch gian lận',
             passed=frauds is not None and frauds >= MIN_TEST_FRAUD,
             detail='Thiếu ma trận nhầm lẫn của tập test.' if frauds is None else f'{frauds} giao dịch gian lận trong test.'),
        dict(code='BEATS_RULES', label='PR-AUC test cao hơn mốc điểm luật trên cùng tập test',
             passed=pr_auc is not None and rules_pr_auc is not None and pr_auc > rules_pr_auc,
             detail='Thiếu PR-AUC của mô hình hoặc của mốc luật.' if pr_auc is None or rules_pr_auc is None
             else f'Mô hình {pr_auc:.3f} so với luật {rules_pr_auc:.3f}.'),
        dict(code='REVIEW_CAPACITY', label=f'Tỷ lệ cần kiểm tra trên test không quá {MAX_REVIEW_RATE:.0%}',
             passed=review_rate is not None and review_rate <= MAX_REVIEW_RATE,
             detail='Thiếu tỷ lệ cần kiểm tra.' if review_rate is None else f'{review_rate:.1%} giao dịch test vượt ngưỡng.'),
    ]


def selection():
    global _cache, _stamp
    with lock:
        if not SELECTION.exists():
            return dict(bundle=None, active=dict(datasetId=None, name='Mô hình thẻ mặc định', modelVersion=None))
        stamp = (str(SELECTION), SELECTION.stat().st_mtime_ns)
        try:
            if _stamp != stamp:
                candidate = joblib.load(SELECTION)
                if candidate['bundle'] is not None:
                    validate(candidate['bundle'])
                _cache, _stamp = candidate, stamp
            return _cache
        except Exception as exc:
            raise HTTPException(503, 'Không thể nạp mô hình Hybrid đã chọn. Admin cần chọn lại mô hình.') from exc


def apply(bundle, active):
    global _cache, _stamp
    if bundle is not None:
        validate(bundle)
    with lock:
        SELECTION.parent.mkdir(parents=True, exist_ok=True)
        temporary = SELECTION.with_suffix('.tmp')
        joblib.dump(dict(bundle=bundle, active=active), temporary)
        os.replace(temporary, SELECTION)
        _cache = _stamp = None
        return selection()['active']


def current(default):
    chosen = selection()['bundle']
    return chosen if chosen is not None else default
