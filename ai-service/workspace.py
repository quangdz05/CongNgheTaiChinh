"""Owned datasets and explicit administrator promotion of native model snapshots."""
import csv
import hashlib
import json
import logging
import os
import re
import subprocess
import sys
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4

import joblib
import numpy as np
import hybrid_models
from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator

from explain import score_and_explain
from simulation import DAYS
from thresholds import model_threshold
from train import REAL_CARD_MESSAGE, load_csv, real_card_number, synthetic
from train_ulb import ULB_NAMES

ROOT = Path(__file__).resolve().parent
DATASETS = ROOT/'artifacts'/'datasets'
ULB = ROOT/'artifacts'/'ulb'
CARD_COMPARISON = ROOT/'artifacts'/'card-comparison.json'
router = APIRouter(prefix='/v1/workspace')
lock = threading.RLock()
training_slot = threading.BoundedSemaphore(1)
executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix='dataset-training')
logger = logging.getLogger(__name__)
ulb_cache = None
ulb_stamp = None
model_cache = {}
TRAIN_TIMEOUT = 180


def now():
    return datetime.now(timezone.utc).isoformat()


def actor(value):
    if not value or len(value) > 80:
        raise HTTPException(401, 'Missing trusted actor')
    return value


def folder(dataset_id):
    if not re.fullmatch(r'[0-9a-f]{32}', dataset_id):
        raise HTTPException(404, 'Không tìm thấy bộ dữ liệu.')
    return DATASETS/dataset_id


def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')
    os.replace(tmp, path)


def read_owned(dataset_id, owner):
    path = folder(dataset_id)/'dataset.json'
    if not path.exists():
        raise HTTPException(404, 'Không tìm thấy bộ dữ liệu.')
    data = json.loads(path.read_text(encoding='utf-8'))
    if data['owner'] != actor(owner):
        raise HTTPException(404, 'Không tìm thấy bộ dữ liệu.')
    return data


def describe(data):
    labelled = [r for r in data['rows'] if r['label'] is not None]
    result = {k: v for k, v in data.items() if k != 'rows'}
    result.update(rowCount=len(data['rows']), labelledCount=len(labelled),
                  fraudCount=sum(r['label'] == 1 for r in labelled),
                  containsSynthetic=any(r['origin'] == 'synthetic' for r in data['rows']))
    return result


def editable(data):
    if data['status'] == 'training':
        raise HTTPException(409, 'Bộ dữ liệu đang huấn luyện. Hãy chờ hoàn tất.')


class CreateDataset(BaseModel):
    model_config = ConfigDict(extra='forbid')
    name: str = Field(min_length=1, max_length=100)

    @field_validator('name')
    @classmethod
    def not_blank(cls, value):
        if not value.strip():
            raise ValueError('Tên không được để trống')
        return value.strip()


class GenerateRows(BaseModel):
    model_config = ConfigDict(extra='forbid')
    samples: int = Field(default=1000, ge=1000, le=10000)
    seed: int = Field(default=42, ge=0, le=2147483647)


class ManualRow(BaseModel):
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    userId: str = Field(min_length=1, max_length=80)
    amount: float = Field(gt=0, le=1e7)
    currency: str = 'USD'
    merchant: str = Field(min_length=1, max_length=120)
    category: str
    country: str
    deviceId: str = Field(min_length=1, max_length=120)
    ipAddress: str = Field(min_length=1, max_length=60)
    cardId: str = Field(min_length=4, max_length=64)
    channel: str
    threeDsVerified: bool = False
    merchantCountry: str = 'US'
    timestamp: str
    label: int | None = Field(default=None, ge=0, le=1)


def validate_row(row):
    # Reuse native CSV validation, including IP, USD, card channel and timezone rules.
    import ipaddress
    from features import parse_time, CATEGORIES, CHANNELS, CARD_PRESENT, CURRENCY
    if row['currency'] != CURRENCY or row['category'] not in CATEGORIES:
        raise HTTPException(422, 'Chỉ hỗ trợ USD và nhóm merchant hợp lệ.')
    if not re.fullmatch('[A-Z]{2}', row['country']) or not re.fullmatch('[A-Z]{2}', row['merchantCountry']):
        raise HTTPException(422, 'Quốc gia cần hai chữ hoa, ví dụ US.')
    if row['channel'] not in CHANNELS or (row['channel'] == CARD_PRESENT and row['threeDsVerified']):
        raise HTTPException(422, 'Kênh phải là CARD_PRESENT hoặc CARD_NOT_PRESENT; 3-D Secure chỉ áp dụng cho giao dịch không có thẻ.')
    row['cardId'] = row['cardId'].strip()
    if len(row['cardId']) < 4:
        raise HTTPException(422, 'Mã thẻ thử nghiệm cần 4–64 ký tự; không nhập số thẻ thật.')
    if real_card_number(row['cardId']):
        raise HTTPException(422, REAL_CARD_MESSAGE)
    try:
        row['ipAddress'] = str(ipaddress.ip_address(row['ipAddress']))
        row['timestamp'] = parse_time(row['timestamp']).isoformat()
    except (ValueError, TypeError):
        raise HTTPException(422, 'IP hoặc thời gian không hợp lệ; thời gian cần múi giờ.')
    for key in ('userId', 'merchant', 'deviceId'):
        row[key] = row[key].strip()
        if not row[key]:
            raise HTTPException(422, 'Các trường định danh không được để trống.')
    return row


class HybridSelection(BaseModel):
    model_config = ConfigDict(extra='forbid')
    datasetId: str | None = None
    reason: str | None = Field(default=None, max_length=500)


@router.get('/hybrid-model')
def hybrid_model(x_actor: str = Header(default=''), x_actor_role: str = Header(default='')):
    actor(x_actor)
    try:
        active = hybrid_models.selection()['active']
    except HTTPException as exc:
        if exc.status_code != 503:
            raise
        active = dict(datasetId=None, name='Mô hình đã chọn không thể nạp; cần chọn lại', modelVersion=None)
    def option(d):
        checks = hybrid_models.promotion_checks(d['metrics'])
        return dict(datasetId=d['id'], name=d['name'], modelVersion=d['metrics']['modelVersion'],
                    checks=checks, eligible=all(c['passed'] for c in checks))
    return dict(active=active, canManage=x_actor_role == 'Admin',
                requirements=dict(minTestFraud=hybrid_models.MIN_TEST_FRAUD, maxReviewRate=hybrid_models.MAX_REVIEW_RATE),
                options=[option(d) for d in list_datasets(x_actor) if d['status'] == 'ready' and d['metrics']])


@router.post('/hybrid-model')
def select_hybrid_model(req: HybridSelection, x_actor: str = Header(default=''), x_actor_role: str = Header(default='')):
    actor(x_actor)
    if x_actor_role != 'Admin':
        raise HTTPException(403, 'Chỉ Admin được đổi mô hình Hybrid toàn hệ thống.')
    reason = (req.reason or '').strip()
    if not 10 <= len(reason) <= 500:
        raise HTTPException(422, 'Cần ghi lý do đổi mô hình Hybrid (10–500 ký tự) để lưu nhật ký.')
    with lock:
        if req.datasetId is None:
            active = dict(datasetId=None, name='Mô hình thẻ mặc định', modelVersion=None, selectedAt=now(),
                          selectedBy=x_actor, reason=reason)
            hybrid_models.apply(None, active)
        else:
            data = read_owned(req.datasetId, x_actor)
            if data['status'] != 'ready' or not data['metrics']:
                raise HTTPException(409, 'Cần huấn luyện xong phiên bản dữ liệu hiện tại trước khi áp dụng.')
            try:
                bundle = hybrid_models.validate(joblib.load(folder(req.datasetId)/'model'/'model.joblib'))
            except HTTPException:
                raise
            except Exception as exc:
                raise HTTPException(409, 'Không thể nạp mô hình của bộ dữ liệu. Hãy huấn luyện lại.') from exc
            if bundle['metadata']['modelVersion'] != data['metrics']['modelVersion']:
                raise HTTPException(409, 'Phiên bản mô hình không khớp với bộ dữ liệu.')
            # Đọc số liệu từ chính artifact sẽ được áp dụng, không từ bản mô tả bộ dữ liệu.
            checks = hybrid_models.promotion_checks(bundle['metadata'])
            failed = [c for c in checks if not c['passed']]
            if failed:
                raise HTTPException(409, 'Mô hình chưa đủ điều kiện áp dụng cho Hybrid: '
                                    + '; '.join(f"{c['label']} ({c['detail']})" for c in failed))
            fingerprint = hashlib.sha256((folder(req.datasetId)/'model'/'model.joblib').read_bytes()).hexdigest()[:12]
            bundle['metadata'] = {**bundle['metadata'], 'sourceModelVersion': bundle['metadata']['modelVersion'],
                                  'modelVersion': f"{bundle['metadata']['modelVersion']}-ds-{req.datasetId}-{fingerprint}"}
            # Persist a copy, independent from future dataset edits, retraining or deletion.
            active = dict(datasetId=req.datasetId, name=data['name'],
                          modelVersion=bundle['metadata']['modelVersion'], selectedAt=now(),
                          selectedBy=x_actor, reason=reason, checks=checks)
            hybrid_models.apply(bundle, active)
        return hybrid_model(x_actor, x_actor_role)


@router.get('/datasets')
def list_datasets(x_actor: str = Header(default='')):
    owner = actor(x_actor)
    with lock:
        return sorted([describe(d) for path in DATASETS.glob('*/dataset.json')
                       if (d := json.loads(path.read_text(encoding='utf-8')))['owner'] == owner],
                      key=lambda d: d['createdAt'], reverse=True)


@router.post('/datasets')
def create_dataset(req: CreateDataset, x_actor: str = Header(default='')):
    with lock:
        if len(list_datasets(x_actor)) >= 10:
            raise HTTPException(409, 'Mỗi tài khoản được tạo tối đa 10 bộ dữ liệu demo.')
        data = dict(id=uuid4().hex, owner=actor(x_actor), name=req.name, createdAt=now(),
                    status='draft', revision=0, rows=[], metrics=None, error=None)
        save(folder(data['id'])/'dataset.json', data)
        return describe(data)


@router.get('/datasets/{dataset_id}')
def detail(dataset_id: str, x_actor: str = Header(default='')):
    with lock:
        data = read_owned(dataset_id, x_actor)
        return dict(**describe(data), preview=data['rows'][-20:])


@router.delete('/datasets/{dataset_id}')
def delete_dataset(dataset_id: str, x_actor: str = Header(default='')):
    import shutil
    with lock:
        data = read_owned(dataset_id, x_actor); editable(data)
        path = folder(dataset_id)
        if path.is_symlink() or path.resolve().parent != DATASETS.resolve():
            raise HTTPException(409, 'Đường dẫn bộ dữ liệu không hợp lệ.')
        shutil.rmtree(path)
        return {'deleted': True}


@router.post('/datasets/{dataset_id}/rows')
def add_row(dataset_id: str, req: ManualRow, x_actor: str = Header(default='')):
    row = validate_row(req.model_dump())
    with lock:
        data = read_owned(dataset_id, x_actor); editable(data)
        if len(data['rows']) >= 10000:
            raise HTTPException(409, 'Bộ dữ liệu đã đạt giới hạn 10.000 giao dịch.')
        data['rows'].append(dict(**row, origin='manual'))
        data.update(status='draft', metrics=None, error=None, revision=data['revision']+1)
        save(folder(dataset_id)/'dataset.json', data)
        return describe(data)


@router.post('/datasets/{dataset_id}/generate')
def generate(dataset_id: str, req: GenerateRows, x_actor: str = Header(default='')):
    with lock:
        data = read_owned(dataset_id, x_actor); editable(data)
        if len(data['rows']) + req.samples > 10000:
            raise HTTPException(409, 'Tổng số giao dịch không được vượt 10.000.')
        if data.get('generation') is not None:
            raise HTTPException(409, 'Mỗi bộ chỉ sinh dữ liệu một lần để tránh lặp mẫu; hãy tạo bộ mới với seed khác.')
        # The simulated period ends now, so rows entered later with real dates follow it in time.
        start = datetime.now(timezone.utc).replace(second=0, microsecond=0)-timedelta(days=DAYS)
        data['rows'].extend(dict(**r, origin='synthetic') for r in synthetic(req.samples, req.seed, start=start))
        data.update(status='draft', metrics=None, error=None, revision=data['revision']+1,
                    generation=dict(seed=req.seed, samples=req.samples))
        save(folder(dataset_id)/'dataset.json', data)
        return describe(data)


KNOWN_ERRORS = {
    'At least 500 chronological samples': 'Cần ít nhất 500 giao dịch có nhãn để huấn luyện.',
    'Each chronological partition must contain both classes':
        'Mỗi tập train/validation/test theo thời gian phải có cả giao dịch hợp lệ và gian lận. Hãy bổ sung nhãn gian lận rải đều theo thời gian.',
    'Validation requires both classes': 'Tập validation theo thời gian cần có cả hai lớp.',
    'CSV columns required': 'Dữ liệu thiếu cột bắt buộc.',
    'USD, positive finite amount': 'Chỉ hỗ trợ USD, số tiền dương hữu hạn và nhãn 0/1.',
    'Required field is empty': 'Có trường bắt buộc đang để trống.',
    'Category or country does not match': 'Nhóm merchant hoặc mã quốc gia không hợp lệ.',
    'Channel must be': 'Kênh phải là CARD_PRESENT hoặc CARD_NOT_PRESENT; 3-D Secure chỉ áp dụng cho giao dịch không có thẻ.',
    'cardId must be': 'Mã thẻ thử nghiệm cần 4–64 ký tự; không nhập số thẻ thật.',
    'MemoryError': 'Không đủ bộ nhớ để huấn luyện bộ dữ liệu này.',
}


def failure_message(stderr):
    """Vietnamese message from the last meaningful stderr line of train.py (usually 'SomeError: detail')."""
    lines = [line.strip() for line in (stderr or '').splitlines() if line.strip()]
    meaningful = [line for line in lines if not line.startswith(('File ', 'Traceback', '^', '~')) and 'Warning' not in line]
    last = meaningful[-1] if meaningful else ''
    detail = last.split(': ', 1)[1] if re.match(r'^[A-Za-z_.]+(Error|Exception): ', last) else last
    for known, message in KNOWN_ERRORS.items():
        if known in last:
            return message
    if REAL_CARD_MESSAGE in last:
        return REAL_CARD_MESSAGE
    return f'Huấn luyện thất bại: {detail[:300]}' if detail else 'Huấn luyện thất bại mà không có thông báo lỗi. Hãy thử lại.'


def train_job(dataset_id, snapshot, provenance):
    try:
        env = {**os.environ, 'OMP_NUM_THREADS': '2', 'PYTHONIOENCODING': 'utf-8'}
        try:
            result = subprocess.run([sys.executable, str(ROOT/'train.py'), '--csv', str(snapshot),
                '--output-dir', str(folder(dataset_id)/'model')], cwd=ROOT, env=env,
                capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=TRAIN_TIMEOUT)
        except subprocess.TimeoutExpired:
            raise ValueError(f'Huấn luyện vượt quá {TRAIN_TIMEOUT} giây và đã bị dừng. Hãy giảm số giao dịch hoặc thử lại sau.')
        if result.returncode:
            logger.warning('train.py failed for %s: %s', dataset_id, (result.stderr or '')[-2000:])
            raise ValueError(failure_message(result.stderr))
        report = json.loads((folder(dataset_id)/'model'/'metrics.json').read_text(encoding='utf-8'))
        report.update(datasetSource=provenance, datasetId=dataset_id)
        model_path = folder(dataset_id)/'model'/'model.joblib'
        bundle = joblib.load(model_path)
        bundle['metadata'] = report
        joblib.dump(bundle, model_path)
        save(folder(dataset_id)/'model'/'metrics.json', report)
        with lock:
            path = folder(dataset_id)/'dataset.json'
            data = json.loads(path.read_text(encoding='utf-8'))
            data.update(status='ready', metrics=report, error=None, trainedAt=now())
            save(path, data)
    except Exception as exc:
        logger.exception('Dataset training failed for %s', dataset_id)
        with lock:
            path = folder(dataset_id)/'dataset.json'
            data = json.loads(path.read_text(encoding='utf-8'))
            data.update(status='failed', error=str(exc) if isinstance(exc, ValueError) else 'Không thể train. Hãy thử lại hoặc kiểm tra dữ liệu.')
            save(path, data)
    finally:
        training_slot.release()


@router.post('/datasets/{dataset_id}/train')
def start_train(dataset_id: str, x_actor: str = Header(default='')):
    with lock:
        data = read_owned(dataset_id, x_actor); editable(data)
        rows = training_rows(data)
        if len(rows) < 500 or len({r['label'] for r in rows}) != 2:
            raise HTTPException(422, 'Cần ít nhất 500 giao dịch có nhãn, gồm cả hợp lệ và gian lận. Mẫu chưa có nhãn không dùng train.')
        if not training_slot.acquire(blocking=False):
            raise HTTPException(409, 'Đang có tác vụ huấn luyện khác. Hãy thử lại sau.')
        try:
            path = folder(dataset_id)/'snapshot.csv'
            with path.open('w', encoding='utf-8', newline='') as f:
                writer = csv.DictWriter(f, fieldnames=list(rows[0])); writer.writeheader(); writer.writerows(rows)
            # Validate before enqueueing and changing job state.
            try:
                load_csv(path)
            except ValueError as exc:
                raise HTTPException(422, failure_message(f'ValueError: {exc}')) from exc
            data.update(status='training', error=None, metrics=None)
            save(folder(dataset_id)/'dataset.json', data)
            source = 'user dataset containing synthetic simulations' if describe(data)['containsSynthetic'] else 'user entered labels not independently verified'
            executor.submit(train_job, dataset_id, path, source)
        except Exception:
            training_slot.release()
            raise
        return describe(data)


def load_model(path):
    """Personal model cached by (path, mtime); retraining replaces the file and invalidates the entry."""
    key = (str(path), path.stat().st_mtime_ns)
    with lock:
        if model_cache.get('key') != key:
            model_cache.update(key=key, bundle=joblib.load(path))
        return model_cache['bundle']


def training_rows(data):
    """Exactly the history train.py saw: labelled rows only (unlabelled rows never enter training)."""
    return [{k: v for k, v in r.items() if k != 'origin'} for r in data['rows'] if r['label'] is not None]


@router.post('/datasets/{dataset_id}/predict')
def predict_personal(dataset_id: str, req: ManualRow, x_actor: str = Header(default='')):
    from features import vector, NAMES
    row = validate_row(req.model_dump())
    with lock:
        data = read_owned(dataset_id, x_actor)
        if data['status'] != 'ready' or not data['metrics']:
            raise HTTPException(409, 'Huấn luyện phiên bản dữ liệu hiện tại trước khi chấm thử.')
        f = vector(row, training_rows(data))
        bundle = load_model(folder(dataset_id)/'model'/'model.joblib')
        try:
            threshold, method = model_threshold(bundle['metadata'])
        except (ValueError, TypeError, AttributeError) as exc:
            raise HTTPException(409, 'Mô hình thiếu ngưỡng validation hợp lệ. Hãy huấn luyện lại.') from exc
        score, explanations = score_and_explain(bundle, f)
        return dict(score=score, threshold=threshold, thresholdMethod=method, prediction=int(score >= threshold),
                    modelVersion=data['metrics']['modelVersion'], features=f, explanations=explanations)


@router.get('/datasets/{dataset_id}/csv')
def download_csv(dataset_id: str, x_actor: str = Header(default='')):
    import io
    from fastapi.responses import Response
    with lock:
        data = read_owned(dataset_id, x_actor)
        output = io.StringIO(newline='')
        fields = list(ManualRow.model_fields)
        writer = csv.DictWriter(output, fieldnames=fields)
        writer.writeheader()
        for row in data['rows']:
            safe = {k: row[k] for k in fields}
            for k, v in safe.items():
                if isinstance(v, str) and v.startswith(('=', '+', '-', '@', '\t', '\r')):
                    safe[k] = "'" + v
            writer.writerow(safe)
        return Response(output.getvalue().encode('utf-8-sig'), media_type='text/csv')


def real_model():
    global ulb_cache, ulb_stamp
    path = ULB/'model.joblib'
    if not path.exists():
        raise HTTPException(503, 'Chưa có mô hình ULB; chạy train_ulb.py trước.')
    with lock:
        stamp = path.stat().st_mtime_ns
        if ulb_cache is None or ulb_stamp != stamp:
            candidate = joblib.load(path)
            if candidate['metadata']['featureNames'] != ULB_NAMES:
                raise HTTPException(503, 'Schema mô hình ULB không phù hợp.')
            ulb_cache, ulb_stamp = candidate, stamp
        return ulb_cache


def read_json(path):
    try:
        return json.loads(path.read_text(encoding='utf-8')) if path.exists() else None
    except (OSError, ValueError):
        logger.exception('Cannot read %s', path)
        return None


@router.get('/comparison')
def comparison():
    """Offline algorithm comparisons: card model (compare_card.py) and ULB benchmark (compare_ulb.py)."""
    return dict(card=read_json(CARD_COMPARISON), ulb=read_json(ULB/'comparison.json'))


@router.get('/ulb')
def ulb_report():
    return real_model()['metadata']


@router.get('/ulb/samples')
def ulb_samples():
    real_model()
    return json.loads((ULB/'samples.json').read_text(encoding='utf-8'))


class UlbPredict(BaseModel):
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    features: dict[str, float]


@router.post('/ulb/predict')
def ulb_predict(req: UlbPredict):
    f = req.features
    if set(f) != set(ULB_NAMES) or not all(np.isfinite(v) for v in f.values()) or f.get('Amount', -1) < 0 or f.get('Time', -1) < 0:
        raise HTTPException(422, 'Cần đúng 30 giá trị số hữu hạn: Time, V1..V28, Amount; Time và Amount không âm.')
    bundle = real_model()
    score = float(bundle['model'].predict_proba(np.array([[f[k] for k in ULB_NAMES]]))[0, 1])
    try:
        threshold, method = model_threshold(bundle['metadata'])
    except (ValueError, TypeError, AttributeError) as exc:
        raise HTTPException(503, 'Mô hình ULB thiếu ngưỡng validation hợp lệ; chạy lại train_ulb.py.') from exc
    return dict(score=score, threshold=threshold, thresholdMethod=method, prediction=int(score >= threshold),
                modelVersion=bundle['metadata']['modelVersion'], featureSchemaVersion='ulb-pca-v1')


def recover_jobs():
    with lock:
        for path in DATASETS.glob('*/dataset.json'):
            data = json.loads(path.read_text(encoding='utf-8'))
            if data['status'] == 'training':
                data.update(status='failed', error='Dịch vụ đã khởi động lại khi đang train. Có thể chạy lại.')
                save(path, data)
