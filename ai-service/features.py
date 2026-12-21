"""Feature schema 2 for credit-card transactions.

Must stay aligned with Application/FeatureBuilder.cs and contracts/feature-v2-fixture.json; UTC, USD, population std.
"""
from collections import Counter, defaultdict, deque
from datetime import datetime, timedelta, timezone
import math

SCHEMA = "2"
NAMES = ["amount", "transactionCount1h", "transactionCount24h", "amountZScore", "isNewDevice", "isNewLocation",
         "sharedDeviceUsers", "sharedIpUsers", "hourOfDay", "merchantRisk",
         "cardTxCount1h", "cardSmallTxCount1h", "deviceDistinctCards",
         "isCardNotPresent", "threeDsMissing", "isCrossBorder", "isNewMerchantForCard"]
CATEGORIES = ("grocery", "restaurant", "fuel", "electronics", "travel", "jewelry", "digital_goods", "crypto", "gambling", "other")
RISKS = {"gambling": 1., "crypto": .9, "digital_goods": .85, "jewelry": .75, "electronics": .65, "travel": .55}
CARD_PRESENT, CARD_NOT_PRESENT = "CARD_PRESENT", "CARD_NOT_PRESENT"
CHANNELS = (CARD_PRESENT, CARD_NOT_PRESENT)
CURRENCY = "USD"
ISSUER_COUNTRY = "US"
SMALL_AMOUNT = 5.


def parse_time(value):
    t = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if t.tzinfo is None:
        raise ValueError("timestamp must include timezone")
    return t.astimezone(timezone.utc)


def parse_bool(value):
    if isinstance(value, bool):
        return value
    text = str(value).strip().lower()
    if text in ("1", "true", "yes"):
        return True
    if text in ("0", "false", "no", ""):
        return False
    raise ValueError("threeDsVerified must be true/false")


def vector(tx, history):
    now = parse_time(tx["timestamp"])
    prior = [(parse_time(h["timestamp"]), h) for h in history]
    prior = [(t, h) for t, h in prior if now - timedelta(hours=24) <= t < now]
    device = [h for _, h in prior if h["deviceId"] == tx["deviceId"]]
    return _make(tx, now,
                 [(t, h) for t, h in prior if h["userId"] == tx["userId"]],
                 [(t, h) for t, h in prior if h["cardId"] == tx["cardId"]],
                 len({h["userId"] for h in device}),
                 len({h["cardId"] for h in device}),
                 len({h["userId"] for _, h in prior if h["ipAddress"] == tx["ipAddress"]}))


def _make(tx, now, user, card, device_users, device_cards, ip_users):
    """user/card: earlier (time, row) pairs in the 24h window; device/IP: distinct counts in that window."""
    amount = float(tx["amount"])
    amounts = [float(h["amount"]) for _, h in user]
    mean = sum(amounts) / len(amounts) if amounts else amount
    std = math.sqrt(sum((a - mean) ** 2 for a in amounts) / len(amounts)) if len(amounts) > 1 else 1.
    hour_ago = now - timedelta(hours=1)
    card_hour = [h for t, h in card if t >= hour_ago]
    not_present = tx["channel"] == CARD_NOT_PRESENT
    values = [
        amount,
        float(sum(t >= hour_ago for t, _ in user)),
        float(len(user)),
        max(-10., min(10., (amount - mean) / max(std, 1.))),
        float(not any(h["deviceId"] == tx["deviceId"] for _, h in user)),
        float(not any(h["country"] == tx["country"] for _, h in user)),
        float(device_users),
        float(ip_users),
        float(now.hour),
        RISKS.get(tx["category"], .1),
        float(len(card_hour)),
        float(sum(float(h["amount"]) <= SMALL_AMOUNT for h in card_hour)),
        float(device_cards),
        float(not_present),
        float(not_present and not parse_bool(tx["threeDsVerified"])),
        float(tx["merchantCountry"] != ISSUER_COUNTRY),
        float(not any(h["merchant"] == tx["merchant"] for _, h in card)),
    ]
    return dict(zip(NAMES, values))


class _Window:
    """24h sliding window per key; optional distinct counters avoid rescanning large shared device/IP windows."""

    def __init__(self, *distinct):
        self.rows, self.distinct = defaultdict(deque), {f: defaultdict(Counter) for f in distinct}

    def prune(self, key, cutoff):
        q = self.rows[key]
        while q and q[0][0] < cutoff:
            _, old = q.popleft()
            for field, counters in self.distinct.items():
                c = counters[key]
                c[old[field]] -= 1
                if not c[old[field]]:
                    del c[old[field]]
        return q

    def count(self, key, field):
        return len(self.distinct[field][key])

    def add(self, key, t, tx):
        self.rows[key].append((t, tx))
        for field, counters in self.distinct.items():
            counters[key][tx[field]] += 1


def engineer(rows):
    """Compute before update; equal timestamps are a batch and cannot see each other. Same output as vector()."""
    return list(iter_features(rows))


def iter_features(rows):
    """Streaming engineer(): rows may be a generator sorted by time; only the 24h window is kept in memory."""
    from itertools import groupby
    user, card, device, ip = _Window(), _Window(), _Window("userId", "cardId"), _Window("userId")
    for timestamp, group in groupby(rows, key=lambda r: r["timestamp"]):
        batch = list(group)
        now = parse_time(timestamp)
        cutoff = now - timedelta(hours=24)
        for tx in batch:
            device.prune(tx["deviceId"], cutoff)
            ip.prune(tx["ipAddress"], cutoff)
            yield _make(tx, now, list(user.prune(tx["userId"], cutoff)), list(card.prune(tx["cardId"], cutoff)),
                        device.count(tx["deviceId"], "userId"), device.count(tx["deviceId"], "cardId"),
                        ip.count(tx["ipAddress"], "userId"))
        for tx in batch:
            user.add(tx["userId"], now, tx)
            card.add(tx["cardId"], now, tx)
            device.add(tx["deviceId"], now, tx)
            ip.add(tx["ipAddress"], now, tx)


def default_rule_score(f):
    """Baseline mirroring the default RulePolicy, used only to compare with the model offline."""
    scores = [0.]
    if f["amount"] >= 10_000:
        scores.append(1.)
    elif f["amount"] >= 5_000:
        scores.append(.7)
    if f["transactionCount1h"] >= 10:
        scores.append(.85)
    if f["transactionCount24h"] >= 3 and f["amountZScore"] >= 2.5:
        scores.append(.9 if f["amountZScore"] >= 4 else .6)
    if f["sharedDeviceUsers"] >= 3:
        scores.append(.9)
    if f["sharedIpUsers"] >= 5:
        scores.append(.55)
    if f["transactionCount24h"] >= 3 and f["isNewDevice"] and f["isNewLocation"]:
        scores.append(.8)
    if f["hourOfDay"] < 6 and f["amount"] >= 2_000:
        scores.append(.7)
    if f["merchantRisk"] >= .8:
        scores.append(.65)
    if f["cardSmallTxCount1h"] + 1 >= 4:
        scores.append(.85)
    if f["deviceDistinctCards"] + 1 >= 3:
        scores.append(.8)
    if f["threeDsMissing"] and f["amount"] >= 200:
        scores.append(.75)
    if f["isCrossBorder"] and f["threeDsMissing"]:
        scores.append(.6)
    return max(scores)
