"""Offline training on the real IEEE-CIS Fraud Detection data (Vesta, US card-not-present e-commerce, USD).

Two modes, both chronological 60/20/20 with the threshold chosen on validation and an untouched test:

* ``raw``     benchmark on Vesta's own columns (schema ``ieee-cis-raw-v1``); artifacts/ieee/. It cannot score
              the transaction form, because the form does not collect Vesta's columns (C/D/M/V, id_*).
* ``schema2`` maps every transaction to feature schema 2 and trains the model the system uses for Hybrid
              (default artifacts/). Columns IEEE-CIS does not have become constants; see MAPPING below.

The CSV files come from Kaggle after accepting the competition rules; put them in ai-service/data/ieee-cis/
(train_transaction.csv, train_identity.csv). Data stays out of git.
"""
import argparse
import hashlib
import json
import os
import platform
from datetime import datetime, timedelta, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import HistGradientBoostingClassifier

from features import CARD_NOT_PRESENT, CURRENCY, ISSUER_COUNTRY, NAMES, iter_features
from thresholds import select_f1_threshold
from train import bootstrap, chronological_bounds, fit_report, metrics

ROOT = Path(__file__).resolve().parent
SOURCE = 'https://www.kaggle.com/competitions/ieee-fraud-detection/data'
# TransactionDT is seconds from an undisclosed reference; 2017-12-01 is the community's common assumption.
REFERENCE = datetime(2017, 12, 1, tzinfo=timezone.utc)
UID = ['card1', 'card2', 'card3', 'card5', 'addr1', 'P_emaildomain']
DEVICE = ['DeviceInfo', 'id_30', 'id_31', 'id_33']
MAPPING = {
    'amount': 'TransactionAmt (USD, unchanged)',
    'timestamp': 'REFERENCE + TransactionDT seconds; hourOfDay is relative to an assumed start, not local time',
    'userId/cardId': 'card1|card2|card3|card5|addr1|P_emaildomain (card proxy; IEEE-CIS has no card or customer id)',
    'deviceId': 'DeviceInfo|id_30|id_31|id_33 fingerprint when present (about 1/4 of rows), else one per card proxy',
    'country': 'addr2 billing country code (87 is US); C<code> internally',
    'merchant': 'ProductCD (W/C/R/H/S, meaning undisclosed)',
    'ipAddress': 'not available: one per card proxy, so sharedIpUsers carries no signal',
    'category': 'not available: other (merchantRisk constant)',
    'channel': 'all CARD_NOT_PRESENT (IEEE-CIS is e-commerce)',
    'threeDsVerified': 'not available: false (threeDsMissing constant)',
    'merchantCountry': 'not available: US (isCrossBorder constant)',
}
RAW_PARAMS = dict(max_iter=400, max_leaf_nodes=63, learning_rate=.05, l2_regularization=1., early_stopping=False,
                  class_weight='balanced', random_state=42)
MAX_CATEGORIES = 250  # HistGradientBoosting categorical limit is 255 bins; rarer values share one bucket.


def file_sha(*paths):
    digest = hashlib.sha256()
    for path in paths:
        with open(path, 'rb') as f:
            for block in iter(lambda: f.read(1 << 20), b''):
                digest.update(block)
    return digest.hexdigest()


def read(directory, columns=None):
    """Read and left-join the two training files; numeric columns as float32 to fit in memory."""
    tx_path, id_path = directory/'train_transaction.csv', directory/'train_identity.csv'
    for path in (tx_path, id_path):
        if not path.exists():
            raise FileNotFoundError(f'{path} is missing. Download IEEE-CIS from {SOURCE} after accepting the rules.')

    def load(path, keep):
        header = pd.read_csv(path, nrows=2000)
        names = [c for c in header.columns if keep is None or c in keep]
        dtypes = {c: ('string' if header[c].dtype == object else 'float32') for c in names}
        for c in ('TransactionID', 'TransactionDT', 'isFraud'):
            if c in dtypes:
                dtypes[c] = 'int64'
        return pd.read_csv(path, usecols=names, dtype=dtypes)

    keep = None if columns is None else set(columns) | {'TransactionID', 'TransactionDT', 'isFraud'}
    tx = load(tx_path, keep)
    identity = load(id_path, None if keep is None else keep | {'TransactionID'})
    frame = tx.merge(identity, on='TransactionID', how='left')
    if not {'TransactionID', 'TransactionDT', 'isFraud', 'TransactionAmt'}.issubset(frame.columns):
        raise ValueError('train_transaction.csv must contain TransactionID, TransactionDT, TransactionAmt, isFraud')
    if not frame.isFraud.isin([0, 1]).all() or (frame.TransactionAmt <= 0).any():
        raise ValueError('isFraud must be 0/1 and TransactionAmt positive')
    frame = frame.sort_values(['TransactionDT', 'TransactionID'], kind='stable').reset_index(drop=True)
    return frame, file_sha(tx_path, id_path)


def encode_categories(frame, columns, train_end):
    """Ordinal codes learned on the training partition only; rare and unseen values share one bucket."""
    vocab = {}
    for c in columns:
        counts = frame[c].iloc[:train_end].value_counts()
        top = list(counts.index[:MAX_CATEGORIES])
        vocab[c] = top
        codes = pd.Series(pd.Categorical(frame[c], categories=top).codes, index=frame.index).astype('float32')
        codes[(codes < 0) & frame[c].notna()] = len(top)  # rare/unseen
        codes[frame[c].isna()] = np.nan
        frame[c] = codes
    return vocab


def train_raw(directory, art):
    frame, sha = read(directory)
    times = frame.TransactionDT.to_numpy()
    a, b = chronological_bounds(times)
    frame['hourOfDay'] = ((times % 86400) // 3600).astype('float32')
    frame['dayOfWeek'] = ((times // 86400) % 7).astype('float32')
    categorical = [c for c in frame.columns if str(frame[c].dtype) == 'string']
    vocab = encode_categories(frame, categorical, a)
    names = [c for c in frame.columns if c not in ('TransactionID', 'TransactionDT', 'isFraud')]
    X = frame[names].to_numpy(dtype=np.float32)
    y = frame.isFraud.to_numpy(dtype=int)
    del frame
    mask = [n in categorical for n in names]
    model = HistGradientBoostingClassifier(categorical_features=mask, **RAW_PARAMS)
    model.fit(X[:a], y[:a])
    val = model.predict_proba(X[a:b])[:, 1]
    selection = select_f1_threshold(y[a:b], val)
    test = model.predict_proba(X[b:])[:, 1]
    report = dict(
        modelVersion=datetime.now(timezone.utc).strftime('ieee-hgb-%Y%m%dT%H%M%SZ'), featureSchemaVersion='ieee-cis-raw-v1',
        featureNames=names, categoricalFeatures=categorical, datasetSource='IEEE-CIS Fraud Detection (Vesta), real US e-commerce card transactions',
        sourceUrl=SOURCE, currency='USD', datasetSha256=sha, trainedAt=datetime.now(timezone.utc).isoformat(), seed=42, rows=int(len(y)),
        fraudRate=float(y.mean()), split=dict(train=a, validation=b-a, test=int(len(y))-b, method='chronological 60/20/20 by TransactionDT; equal times kept together'),
        validationMetrics=metrics(y[a:b], val, selection['threshold']), testMetrics=metrics(y[b:], test, selection['threshold']),
        thresholdSelection=selection, bootstrap=bootstrap(y[b:], test, selection['threshold']), parameters=model.get_params(), categoryVocabularySizes={c: len(v) for c, v in vocab.items()},
        runtime=dict(python=platform.python_version(), sklearn=sklearn.__version__, numpy=np.__version__, pandas=pd.__version__),
        limitations=['US e-commerce card data from 2017-2018; not validation for other markets or card-present payments.',
                     'Most Vesta columns are masked (C, D, M, V, id_*); this benchmark cannot score the transaction form.',
                     'Labels follow the competition definition (chargeback-based, with later transactions of a flagged account also labelled).',
                     'The same card/account can appear in train and test, so with propagated labels the test estimate is optimistic.',
                     'No rules baseline here: the default rules need schema-2 features; see --mode schema2 (rulesBaseline).',
                     'Score is not a calibrated probability; threshold maximizes validation F1, not business cost.'])
    art.mkdir(parents=True, exist_ok=True)
    tmp = art/'model.tmp'
    joblib.dump(dict(model=model, metadata=report, vocabulary=vocab), tmp)
    os.replace(tmp, art/'model.joblib')
    (art/'metrics.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    return report


def proxy(frame, columns):
    parts = [frame[c].astype('string').fillna('na') for c in columns]
    out = parts[0]
    for p in parts[1:]:
        out = out + '|' + p
    return out


def schema2_rows(frame):
    """Yield schema-2 rows in time order; see MAPPING for every column that IEEE-CIS cannot provide."""
    uid = proxy(frame, UID)
    has_device = frame[DEVICE].notna().any(axis=1)
    device = proxy(frame, DEVICE).where(has_device, 'nodevice-' + uid)
    addr2 = frame.addr2
    country = np.where(addr2.isna(), 'ZZ', np.where(addr2 == 87, ISSUER_COUNTRY, 'C' + addr2.fillna(0).astype(int).astype(str)))
    product = 'PRODUCT-' + frame.ProductCD.astype('string').fillna('na')
    for t, u, amount, dev, c, m in zip(frame.TransactionDT.to_numpy(), uid, frame.TransactionAmt.to_numpy(), device, country, product):
        yield dict(userId=u, cardId=u, amount=round(float(amount), 2), currency=CURRENCY, merchant=m, category='other', country=c,
                   deviceId=dev, ipAddress='unknown-' + u, channel=CARD_NOT_PRESENT, threeDsVerified=False,
                   merchantCountry=ISSUER_COUNTRY, timestamp=(REFERENCE + timedelta(seconds=int(t))).isoformat())


def schema2_matrix(directory):
    """Schema-2 features of every IEEE-CIS transaction in time order, plus labels, times and the card proxy."""
    frame, sha = read(directory, ['TransactionAmt', 'ProductCD', 'addr2', *UID, *DEVICE])
    X = np.empty((len(frame), len(NAMES)), dtype=np.float64)
    for i, f in enumerate(iter_features(schema2_rows(frame))):
        X[i] = [f[k] for k in NAMES]
    y = frame.isFraud.to_numpy(dtype=int)
    times = frame.TransactionDT.to_numpy()
    constant = [k for i, k in enumerate(NAMES) if np.all(X[:, i] == X[0, i])]
    return X, y, times, sha, constant, proxy(frame, UID).to_numpy()


def group_mask(uid, a, b):
    """Keep each card proxy in the partition of its first transaction; later rows in other partitions are dropped.

    IEEE-CIS labels every later transaction of a flagged account as fraud, so the same proxy in train and
    test lets the model meet an account whose label it has already seen. Features still use the full
    earlier history (information available at scoring time); only labelled rows are filtered.
    """
    part = np.searchsorted([a, b], np.arange(len(uid)), side='right')
    first = {}
    for u, p in zip(uid, part):
        first.setdefault(u, p)
    keep = np.array([first[u] == p for u, p in zip(uid, part)])
    return keep, int(keep[:a].sum()), int(keep[:b].sum())


def train_schema2(directory, art, group_split=False):
    X, y, times, sha, constant, uid = schema2_matrix(directory)
    bounds = None
    a, b = chronological_bounds(times)
    seen = set(uid[:a])
    overlap = dict(testRowsWithTrainProxy=float(np.mean([u in seen for u in uid[b:]])),
                   validationRowsWithTrainProxy=float(np.mean([u in seen for u in uid[a:b]])))
    if group_split:
        keep, a, b = group_mask(uid, a, b)
        X, y, times = X[keep], y[keep], times[keep]
        bounds = (a, b, 'chronological 60/20/20 by first appearance of each card proxy; rows of a proxy outside its partition dropped')
    note = ('Group split: each card proxy (uid) appears in one partition only.' if group_split else
            'The same card proxy can appear in train and test, and IEEE-CIS propagates fraud labels to later transactions of a flagged '
            f'account; {overlap["testRowsWithTrainProxy"]:.1%} of test rows belong to a proxy seen in train, so test results are optimistic. '
            'Use --group-split for a stricter estimate.')
    return fit_report(X, y, times, 'ieee-cis', 42, art,
                      ['Real US e-commerce card transactions (IEEE-CIS, 2017-2018), mapped to schema 2; not validation for other markets.',
                       'IEEE-CIS lacks IP, merchant category, 3-D Secure and merchant country: those features are constant ' + str(constant) + '.',
                       'Card and device ids are proxies built from masked columns; hourOfDay uses an assumed reference date.', note],
                      sha, extra=dict(sourceUrl=SOURCE, currency='USD', mapping=MAPPING, constantFeatures=constant,
                                      groupSplit=bool(group_split), proxyOverlap=overlap,
                                      labelPropagation='IEEE-CIS marks later transactions of a flagged account (card proxy) as fraud.'),
                      bounds=bounds)


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--mode', choices=['raw', 'schema2'], required=True)
    parser.add_argument('--data-dir', type=Path, default=ROOT/'data'/'ieee-cis')
    parser.add_argument('--output-dir', type=Path)
    parser.add_argument('--group-split', action='store_true', help='schema2: keep each card proxy in one partition')
    args = parser.parse_args()
    if args.mode == 'raw':
        report = train_raw(args.data_dir, args.output_dir or ROOT/'artifacts'/'ieee')
    else:
        report = train_schema2(args.data_dir, args.output_dir or ROOT/'artifacts', args.group_split)
    print(json.dumps({k: report[k] for k in ['modelVersion', 'featureSchemaVersion', 'fraudRate', 'split', 'validationMetrics', 'testMetrics']}, indent=2))


if __name__ == '__main__':
    main()
