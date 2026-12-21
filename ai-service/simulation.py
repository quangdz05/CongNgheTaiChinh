"""Simulated US credit-card stream (USD) with labelled fraud scenarios. NOT real data.

The generator exists to exercise the schema-2 pipeline end to end; numbers measured on it do not
demonstrate real-world performance. It is built so that no single generator artefact separates the
classes (each fraud signal also occurs in legitimate traffic):

* Cardholders live in US time zones, shop on a day/night rhythm in local time over ``days`` days
  (default 28), own 1-3 cards, mostly revisit favourite merchants, and some join late (cold start).
* Legitimate card-not-present payments pass 3-D Secure only 40-60% of the time (by category); some
  favourite online merchants are abroad; some cardholders travel and pay at foreign terminals.
* Card-present payments use the merchant's POS terminal as device, so legitimate customers share it.
  Some households share a computer; mobile carriers put many customers behind a few IP addresses.
  Gamers make bursts of small top-ups that look like card testing; large planned purchases look
  like account takeover.
* Fraud: card testing, stolen card used online, one device cycling several cards, counterfeit or
  skimmed card at a POS (often abroad, at terminals real travellers also use) and account takeover.
  Fraud devices are a mix of fresh per incident and reused botnet devices; some fraud passes 3-D
  Secure (phished one-time codes) or comes from US mobile/proxy addresses.
* Drift: from day 18 the fraud mix shifts towards counterfeit cards and account takeover.
* Label noise mimics chargeback labels: ~3% of fraud incidents are never reported (label 0) and
  ~0.2% of legitimate payments are disputed as fraud (label 1, "friendly fraud").
"""
from datetime import datetime, timedelta, timezone

import numpy as np

from features import CARD_NOT_PRESENT, CARD_PRESENT, CURRENCY, ISSUER_COUNTRY

START = datetime(2026, 1, 1, tzinfo=timezone.utc)
DAYS = 28
DRIFT_DAY = 18
NORMAL_MIX = {'grocery': .26, 'restaurant': .19, 'fuel': .11, 'electronics': .08, 'travel': .05, 'jewelry': .02,
              'digital_goods': .14, 'crypto': .01, 'gambling': .02, 'other': .12}
CNP_SHARE = {'grocery': .12, 'restaurant': .08, 'fuel': 0., 'electronics': .55, 'travel': .8, 'jewelry': .3,
             'digital_goods': .95, 'crypto': .9, 'gambling': .85, 'other': .4}
THREE_DS = {'electronics': .6, 'travel': .6, 'jewelry': .6, 'digital_goods': .4, 'crypto': .55, 'gambling': .45}
FOREIGN_FAVOURITE = {'digital_goods': .3, 'electronics': .15, 'other': .12, 'travel': .25, 'jewelry': .05}
AMOUNT = {'grocery': (3.6, .6), 'restaurant': (3.3, .6), 'fuel': (3.7, .35), 'electronics': (5.3, .9),
          'travel': (5.9, .8), 'jewelry': (5.8, 1.), 'digital_goods': (2.2, .9), 'crypto': (5., 1.),
          'gambling': (4., 1.), 'other': (3.9, .9)}
ONLINE_ABROAD = ['GB', 'IE', 'CA', 'SG', 'CN', 'NL']
TRAVEL = ['GB', 'FR', 'MX', 'CA', 'JP', 'IT', 'VN', 'DE']
FRAUD_COUNTRIES = ['NG', 'RU', 'BR', 'RO', 'CN', 'VN', 'ID', 'GB', 'MX']
# Local-time activity of cardholders (relative weights per hour 0..23).
RHYTHM = np.array([.3, .2, .15, .1, .1, .2, .5, 1, 1.4, 1.5, 1.6, 1.9, 2.2, 1.8, 1.6, 1.6, 1.7, 2, 2.2, 2, 1.7, 1.3, .9, .5])
RHYTHM = RHYTHM/RHYTHM.sum()
SCENARIOS = ['card_testing', 'stolen_online', 'carding_device', 'counterfeit_pos', 'account_takeover']
MIX = {False: [.30, .25, .15, .12, .18], True: [.15, .22, .13, .25, .25]}


def synthetic(n, seed, start=None, days=DAYS):
    """Return ``n`` simulated rows sorted by time; ``start`` defaults to 2026-01-01 UTC (reproducible)."""
    rng = np.random.default_rng(seed)
    start = (start or START).astimezone(timezone.utc).replace(microsecond=0)
    users = max(60, n//22)
    pick = lambda seq: seq[int(rng.integers(0, len(seq)))]
    tz = rng.choice([-5, -6, -7, -8], users, p=[.47, .29, .07, .17])
    activity = rng.lognormal(0, .6, users)
    join = np.where(rng.random(users) < .85, 0, rng.integers(1, max(2, days-3), users))
    spend = rng.lognormal(0, .3, users)
    cards = [[f"CARD-{u:04}-{k}" for k in range(int(rng.choice([1, 2, 3], p=[.55, .33, .12])))] for u in range(users)]
    card_weights = [rng.dirichlet(np.ones(len(c))*2) for c in cards]
    devices = [[f"dev-u{u:04}-{k}" for k in range(int(rng.integers(1, 3)))] for u in range(users)]
    home_ip = [f"192.0.{2+u//250}.{u % 250+1}" for u in range(users)]
    for u in rng.choice(users, users//10, replace=False):  # households share a computer and router
        partner = int(rng.integers(0, users))
        devices[partner] = devices[partner]+[devices[u][0]]
        home_ip[partner] = home_ip[u]
    mix = [rng.dirichlet(np.array(list(NORMAL_MIX.values()))*40) for _ in range(users)]
    categories = list(NORMAL_MIX)
    favourites = [{c: [(f"{c.upper()}-{cc}-{int(rng.integers(0, 12))}" if cc != ISSUER_COUNTRY else f"{c.upper()}-{int(rng.integers(0, 25)):03}", cc)
                       for cc in [str(rng.choice(ONLINE_ABROAD)) if rng.random() < FOREIGN_FAVOURITE.get(c, 0) else ISSUER_COUNTRY
                                  for _ in range(int(rng.integers(2, 4)))]] for c in categories} for _ in range(users)]
    trips = {}
    for u in rng.choice(users, users//8, replace=False):
        first = float(rng.uniform(0, days-3))
        trips[int(u)] = (first, first+float(rng.uniform(3, 8)), str(rng.choice(TRAVEL)))
    terminals, rows, end = {}, [], start+timedelta(days=days)

    def terminal(merchant, k):
        key = f"POS-{merchant}-{k}"
        if key not in terminals:
            terminals[key] = f"172.{16+len(terminals)//250 % 16}.{len(terminals) % 250}.{1+k}"
        return key, terminals[key]

    def at(day, hour, offset=0.):
        t = start+timedelta(days=day, hours=float(hour)+float(rng.random())-offset)
        return t-timedelta(days=1) if t >= end else t  # local evening of the last day stays inside the period

    def row(t, user, card, amount, device, ip, channel, three_ds, merchant_country, category, merchant, country, label):
        return dict(userId=f"USER-{user:04}", cardId=card, amount=float(min(1e7, max(.5, round(float(amount), 2)))), currency=CURRENCY,
                    merchant=merchant, category=category, country=country, deviceId=device, ipAddress=ip, channel=channel,
                    threeDsVerified=bool(three_ds and channel == CARD_NOT_PRESENT), merchantCountry=merchant_country,
                    timestamp=t.replace(microsecond=0).isoformat(), label=int(label))

    def legit_label():
        return rng.random() < .002

    def victim(day):
        candidates = np.flatnonzero(join <= day)
        user = int(rng.choice(candidates, p=activity[candidates]/activity[candidates].sum()))
        return user, pick(cards[user])

    def proxy_ip():
        r = rng.random()
        if r < .15:
            return f"100.64.{int(rng.integers(0, 4))}.{int(rng.integers(1, 17))}"
        return f"203.0.113.{int(rng.integers(1, 255))}" if r < .6 else f"198.51.100.{int(rng.integers(1, 255))}"

    def fraud_device(i, reuse):
        return f"bot-{int(rng.integers(0, 12))}" if rng.random() < reuse else f"fx-{seed}-{i}"

    def random_merchant(category, abroad=None):
        country = abroad or ISSUER_COUNTRY
        name = f"{category.upper()}-{int(rng.integers(0, 25)):03}" if country == ISSUER_COUNTRY else f"{category.upper()}-{country}-{int(rng.integers(0, 12))}"
        return name, country

    def legit(i, day):
        candidates = np.flatnonzero(join <= day)
        user = int(rng.choice(candidates, p=activity[candidates]/activity[candidates].sum()))
        t = at(int(day), rng.choice(24, p=RHYTHM), tz[user])
        trip = trips.get(user)
        abroad = trip is not None and trip[0] <= (t-start).total_seconds()/86400 < trip[1]
        category = str(rng.choice(categories, p=mix[user]))
        card = str(rng.choice(cards[user], p=card_weights[user]))
        online = rng.random() < (CNP_SHARE[category]*(.3 if abroad else 1))
        if rng.random() < .015:  # planned large purchase: benign look-alike of account takeover
            category = str(rng.choice(['electronics', 'travel', 'jewelry']))
            amount = rng.lognormal(6.6, .6)
        else:
            mu, sigma = AMOUNT[category]
            amount = rng.lognormal(mu, sigma)*spend[user]
        if abroad and not online:
            merchant, merchant_country = random_merchant(category, trip[2])
            device, ip = terminal(merchant, int(rng.integers(0, 2)))
            return [row(t, user, card, amount, device, ip, CARD_PRESENT, False, merchant_country, category, merchant, trip[2], legit_label())]
        merchant, merchant_country = pick(favourites[user][category]) if rng.random() < .8 else random_merchant(category)
        if not online:
            device, ip = terminal(merchant, int(rng.integers(0, 3)))
            return [row(t, user, card, amount, device, ip, CARD_PRESENT, False, merchant_country, category, merchant, ISSUER_COUNTRY, legit_label())]
        device = devices[user][0] if abroad else (pick(devices[user]) if rng.random() < .95 else f"dev-u{user:04}-n{seed}-{i}")
        ip = f"198.18.{int(rng.integers(0, 200))}.{int(rng.integers(1, 255))}" if abroad else (
            home_ip[user] if rng.random() < .7 else f"100.64.{int(rng.integers(0, 4))}.{int(rng.integers(1, 17))}")
        country = trip[2] if abroad else ISSUER_COUNTRY
        three_ds = rng.random() < THREE_DS.get(category, .5)
        if category in ('digital_goods', 'gambling') and rng.random() < .08:  # small top-up burst: card-testing look-alike
            return [row(t+timedelta(minutes=float(rng.uniform(0, 30))*k), user, card, rng.uniform(1, 5), device, ip, CARD_NOT_PRESENT,
                        three_ds, merchant_country, category, merchant, country, legit_label()) for k in range(int(rng.integers(2, 5)))]
        return [row(t, user, card, amount, device, ip, CARD_NOT_PRESENT, three_ds, merchant_country, category, merchant, country, legit_label())]

    def fraud(i, day):
        late = day >= DRIFT_DAY*days/DAYS
        scenario = str(rng.choice(SCENARIOS, p=MIX[late]))
        t = start+timedelta(days=float(day))
        label = rng.random() >= .03  # unreported incidents stay labelled legitimate
        user, card = victim(day)
        out = []
        if scenario == 'card_testing':
            device, ip = fraud_device(i, .45), proxy_ip()
            country = ISSUER_COUNTRY if rng.random() < .6 else str(rng.choice(FRAUD_COUNTRIES))
            for k in range(int(rng.integers(2, 7))):
                category = str(rng.choice(['digital_goods', 'other', 'restaurant']))
                merchant, merchant_country = random_merchant(category)
                t += timedelta(seconds=float(rng.uniform(10, 90)))
                out.append(row(t, user, card, rng.uniform(.5, 5), device, ip, CARD_NOT_PRESENT, rng.random() < .05, merchant_country, category, merchant, country, label))
            if rng.random() < .7:
                category = str(rng.choice(['electronics', 'jewelry', 'digital_goods', 'crypto']))
                merchant, merchant_country = random_merchant(category, None if rng.random() < .7 else str(rng.choice(ONLINE_ABROAD)))
                out.append(row(t+timedelta(minutes=float(rng.uniform(2, 30))), user, card, rng.lognormal(6., .7), device, ip, CARD_NOT_PRESENT,
                               rng.random() < .1, merchant_country, category, merchant, country, label))
        elif scenario == 'stolen_online':
            device, ip = fraud_device(i, .4), proxy_ip()
            country = str(rng.choice(FRAUD_COUNTRIES)) if rng.random() < .5 else ISSUER_COUNTRY
            for k in range(int(rng.choice([1, 2, 3], p=[.6, .3, .1]))):
                category = str(rng.choice(['electronics', 'digital_goods', 'jewelry', 'crypto', 'travel', 'other']))
                merchant, merchant_country = random_merchant(category, None if rng.random() < .6 else str(rng.choice(ONLINE_ABROAD+FRAUD_COUNTRIES[:3])))
                out.append(row(t+timedelta(minutes=float(rng.uniform(0, 40))*k), user, card, rng.lognormal(5.3, .9), device, ip, CARD_NOT_PRESENT,
                               rng.random() < .2, merchant_country, category, merchant, country, label))
        elif scenario == 'carding_device':
            device, ip = fraud_device(i, .7), proxy_ip()
            for k in range(int(rng.integers(2, 6))):
                user, card = victim(day)
                category = str(rng.choice(['digital_goods', 'electronics', 'gambling', 'other']))
                merchant, merchant_country = random_merchant(category)
                out.append(row(t+timedelta(seconds=float(rng.uniform(20, 180))*k), user, card, rng.lognormal(4.3, .8), device, ip, CARD_NOT_PRESENT,
                               rng.random() < .05, merchant_country, category, merchant, ISSUER_COUNTRY, label))
        elif scenario == 'counterfeit_pos':
            country = str(rng.choice(TRAVEL[:4]+FRAUD_COUNTRIES)) if rng.random() < .75 else ISSUER_COUNTRY
            for k in range(int(rng.integers(1, 4))):
                category = str(rng.choice(['electronics', 'jewelry', 'fuel', 'grocery', 'other']))
                merchant, merchant_country = random_merchant(category, None if country == ISSUER_COUNTRY else country)
                device, ip = terminal(merchant, int(rng.integers(0, 2)))
                out.append(row(t+timedelta(minutes=float(rng.uniform(5, 60))*k), user, card, rng.lognormal(5.5, .8), device, ip, CARD_PRESENT,
                               False, merchant_country, category, merchant, country, label))
        else:  # account takeover: the customer's own card from a new device, often passing 3-D Secure
            device = f"ato-{seed}-{i}"
            ip = proxy_ip() if rng.random() < .6 else f"100.64.{int(rng.integers(0, 4))}.{int(rng.integers(1, 17))}"
            country = ISSUER_COUNTRY if rng.random() < .7 else str(rng.choice(FRAUD_COUNTRIES))
            for k in range(int(rng.choice([1, 2], p=[.7, .3]))):
                category = str(rng.choice(['jewelry', 'electronics', 'travel', 'crypto']))
                merchant, merchant_country = random_merchant(category)
                out.append(row(t+timedelta(minutes=float(rng.uniform(5, 90))*k), user, card, rng.lognormal(6.6, .8), device, ip, CARD_NOT_PRESENT,
                               rng.random() < .45, merchant_country, category, merchant, country, label))
        return out

    # Fraud incidents are stratified in time (one per slot, random inside it) so that every chronological
    # partition receives incidents even for 1,000 rows; after the drift day incidents become ~20% more frequent.
    drift = DRIFT_DAY*days/DAYS
    slots = max(8, round(n*.02))
    incident_days = [(k+float(rng.random()))*days/slots for k in range(slots)]
    extra = max(1, round(slots*.2*(days-drift)/days))
    incident_days += [drift+(k+float(rng.random()))*(days-drift)/extra for k in range(extra)]
    fraud_rows = [r for i, day in enumerate(incident_days) for r in fraud(i, day)][:n]
    i = len(incident_days)
    while len(rows)+len(fraud_rows) < n:
        rows.extend(legit(i, float(rng.uniform(0, days))))
        i += 1
    return sorted(rows[:max(0, n-len(fraud_rows))]+fraud_rows, key=lambda r: r['timestamp'])
