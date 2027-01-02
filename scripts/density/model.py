"""Off Day network-density model (30 Dec 2026). Research only: synthetic members, no production data.

Question: with 25, 100 or 200 founding members, how many see at least one shared day (same city, same date,
both have a stop there) in the next 14 days, and how much do (a) choosing waves by overlap and (b) an opt-in
"show me at home" switch change that?

Everything below is an ASSUMPTION, written down so it can be replaced by real numbers once Aubrey approves the
read-only overlap count (decision 11). Change the constants and rerun: python3 scripts/density/model.py

How overlap works in the app today (lib and supabase/migrations, checked 29 Dec): two members overlap on a day only
if both have a stop in the same city (metro areas fold together) on that date. Members on the same tour are hidden
from each other by default (hide_from_own_tour = true), so they never count. A member at home with no stop is
invisible.
"""
import random
import statistics

SEED = 20261230
DAYS = 28                # model window: 14-28 Feb is the go/no-go density target; we look 14 days ahead from day 0
HORIZON = 14

# Where touring and production people live (home metros). Weights are a guess at the waitlist's mix.
HOMES = {'Los Angeles': 26, 'Nashville': 18, 'New York': 18, 'Atlanta': 9, 'Chicago': 6, 'Austin': 5,
         'London': 6, 'Toronto': 4, 'Orlando': 4, 'Las Vegas': 4}
# Cities a tour or shoot passes through. Hubs above also appear here (tours play them too).
TOUR_CITIES = {'Los Angeles': 9, 'New York': 9, 'Chicago': 7, 'Nashville': 6, 'Atlanta': 6, 'Dallas': 5,
               'Houston': 5, 'Denver': 5, 'Seattle': 4, 'San Francisco': 5, 'Phoenix': 4, 'Boston': 5,
               'Philadelphia': 5, 'Washington': 5, 'Miami': 4, 'Orlando': 3, 'Austin': 4, 'Las Vegas': 5,
               'Minneapolis': 3, 'Detroit': 3, 'Toronto': 4, 'London': 6, 'Portland': 3, 'Salt Lake City': 2,
               'Kansas City': 2, 'St. Louis': 2, 'Columbus': 2, 'Charlotte': 2, 'San Diego': 3, 'Montreal': 2}
# Job segments: share of members, share of days away from home, typical days per city when away.
SEGMENTS = [
    # name, share, away fraction, days per city, how many members share an employer route (cluster size)
    ('music touring', 0.55, 0.55, 1.3),
    ('film and TV',   0.25, 0.45, 9.0),   # long stays on location
    ('aviation',      0.12, 0.50, 1.0),   # overnights in hub cities
    ('other travel',  0.08, 0.40, 3.0),
]
TOURS = 40               # distinct tours/productions the members come from (members on one tour hide each other)
ENTRY_RATE = 0.7         # share of away days a member actually enters as stops (people don't add everything)

# Two worlds, because we don't know which one the waitlist looks like until the approved count runs:
#   concentrated: routes stay in the ~30 big markets, 40 tours, most away days entered;
#   spread: a long tail of 120 secondary markets as well, 150 tours, under half the away days entered.
SCENARIOS = {
    'concentrated': dict(tail=0, tours=40, entry=0.7),
    'spread': dict(tail=120, tours=150, entry=0.45),
}


def use(scenario):
    global TOURS, ENTRY_RATE
    cfg = SCENARIOS[scenario]
    TOURS, ENTRY_RATE = cfg['tours'], cfg['entry']
    for k in [c for c in TOUR_CITIES if c.startswith('Secondary ')]:
        del TOUR_CITIES[k]
    for i in range(cfg['tail']):
        TOUR_CITIES[f'Secondary {i}'] = 0.6


def pick(weights, rng):
    keys = list(weights)
    return rng.choices(keys, weights=[weights[k] for k in keys])[0]


def make_member(i, rng, tour_routes):
    seg = rng.choices(SEGMENTS, weights=[s[1] for s in SEGMENTS])[0]
    name, _, away, per_city = seg
    home = pick(HOMES, rng)
    tour = rng.randrange(TOURS)
    route = tour_routes[tour]
    days = {}
    d = 0
    while d < DAYS:
        # Alternate home stretches and away legs so the average away share matches the segment.
        leg = max(1, int(rng.expovariate(1 / 10)))
        if rng.random() < away:
            for k in range(leg):
                if d + k >= DAYS:
                    break
                city = route[(d + k)]
                if rng.random() < ENTRY_RATE:
                    days[d + k] = city
        d += leg
    return {'id': i, 'segment': name, 'home': home, 'tour': tour, 'stops': days}


def tour_route(rng, per_city):
    # A route is a walk through tour cities, staying per_city days on average in each.
    out = []
    while len(out) < DAYS:
        c = pick(TOUR_CITIES, rng)
        stay = max(1, round(rng.expovariate(1 / per_city)))
        out += [c] * stay
    return out[:DAYS]


def population(n, rng):
    routes = [tour_route(rng, rng.choice([s[3] for s in SEGMENTS])) for _ in range(TOURS)]
    return [make_member(i, rng, routes) for i in range(n)]


def where(m, day, home_visible):
    if day in m['stops']:
        return m['stops'][day]
    return m['home'] if home_visible.get(m['id']) else None


def shared_days(m, others, home_visible, start=0, horizon=HORIZON):
    n = 0
    for day in range(start, start + horizon):
        here = where(m, day, home_visible)
        if not here:
            continue
        for o in others:
            if o['id'] == m['id'] or o['tour'] == m['tour']:
                continue
            # Home visibility as proposed: a visiting member sees a local who is home. Two people both at home
            # don't count (that's a local dating app, not Off Day), so at least one must have a real stop.
            if where(o, day, home_visible) == here and (day in m['stops'] or day in o['stops']):
                n += 1
                break
    return n


def select_by_overlap(pool, size, home_visible):
    # The operations pack's method: start from the best-connected person, then keep adding whoever shares the most
    # days with the group so far (whole 28-day window). Incremental, so 200 from 400 stays fast.
    loc = {m['id']: [where(m, d, home_visible) for d in range(DAYS)] for m in pool}
    def meets(a, b, d):
        return (a['tour'] != b['tour'] and loc[a['id']][d] is not None and loc[a['id']][d] == loc[b['id']][d]
                and (d in a['stops'] or d in b['stops']))
    score = {m['id']: sum(any(meets(m, o, d) for o in pool if o is not m) for d in range(DAYS)) for m in pool}
    first = max(pool, key=lambda m: score[m['id']])
    chosen, rest = [first], [m for m in pool if m is not first]
    with_group = {m['id']: set() for m in rest}   # days each candidate shares with someone already chosen
    def add(c):
        for r in rest:
            for d in range(DAYS):
                if meets(r, c, d):
                    with_group[r['id']].add(d)
    add(first)
    while len(chosen) < size and rest:
        best = max(rest, key=lambda m: (len(with_group[m['id']]), score[m['id']]))
        rest.remove(best); chosen.append(best); add(best)
    return chosen


def measure(wave, home_visible):
    counts = [shared_days(m, wave, home_visible) for m in wave]
    return {
        'with_one_or_more': sum(c >= 1 for c in counts) / len(wave),
        'with_two_or_more': sum(c >= 2 for c in counts) / len(wave),
        'median_days': statistics.median(counts),
    }


def run(size, pool_size, method, home_share, trials=30):
    out = []
    for t in range(trials):
        rng = random.Random(SEED + t * 101 + size)
        pool = population(pool_size, rng)
        hv = {m['id']: rng.random() < home_share for m in pool}
        wave = rng.sample(pool, size) if method == 'random' else select_by_overlap(pool, size, hv)
        out.append(measure(wave, hv))
    return {k: statistics.mean(o[k] for o in out) for k in out[0]}


def trim_to_target(wave, home_visible, need=3):
    """When the target can't be met: drop whoever has fewer than `need` shared days with the rest and recount, until
    everyone left meets it. Returns the members kept (possibly none). Those dropped wait for a later wave."""
    kept = list(wave)
    while kept:
        short = [m for m in kept if shared_days(m, kept, home_visible) < need]
        if not short:
            break
        worst = min(short, key=lambda m: shared_days(m, kept, home_visible))
        kept.remove(worst)
    return kept


def three_chances(size=25, pools=(30, 50, 100, 200), need=3, trials=10):
    """Aubrey, 1 Jan: how the 'three chances' target works, and what happens when it can't be met.
    Reading used here: every wave-1 member has at least three shared days (same city, same date, someone not on
    their own tour) in the first 14 days (14-28 Feb). `pools` = how many people send us their February routes."""
    print(f'\nThree chances: wave of {size}, target = at least {need} shared days each in the first 14 days')
    print('scenario      routes in  home-on   meet it (overlap pick)  median days   wave that fully meets it')
    for scenario in SCENARIOS:
        use(scenario)
        for pool_size in pools:
            for home in (0.0, 0.3):
                met, med, full = [], [], []
                for t in range(trials):
                    rng = random.Random(SEED + t * 101 + pool_size)
                    pool = population(pool_size, rng)
                    hv = {m['id']: rng.random() < home for m in pool}
                    wave = select_by_overlap(pool, min(size, pool_size), hv)
                    counts = [shared_days(m, wave, hv) for m in wave]
                    met.append(sum(c >= need for c in counts) / len(wave))
                    med.append(statistics.median(counts))
                    full.append(len(trim_to_target(wave, hv, need)))
                print(f'{scenario:<13} {pool_size:>9}  {int(home * 100):>6}%   {statistics.mean(met):>18.0%}   '
                      f'{statistics.mean(med):>10.1f}   {statistics.mean(full):>10.1f} of {size}')


if __name__ == '__main__':
    import sys
    if '--three-chances' in sys.argv:
        three_chances()
        sys.exit(0)
    POOL = 400  # waitlist members with dates to choose from (assumption)
    for scenario in SCENARIOS:
        use(scenario)
        print(f'\n{scenario}: size  method   home-on  >=1 shared day  >=2 shared days  median days (next 14)')
        for size in (25, 100, 200):
            for method in ('random', 'overlap'):
                for home in (0.0, 0.3):
                    r = run(size, POOL, method, home, trials=8 if method == 'overlap' else 20)
                    print(f'{" " * len(scenario)}  {size:>4}  {method:<8} {int(home * 100):>4}%   {r["with_one_or_more"]:>10.0%}    '
                          f'{r["with_two_or_more"]:>10.0%}       {r["median_days"]:>5.1f}')
