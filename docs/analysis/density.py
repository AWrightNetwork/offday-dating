# How many members does Off Day need before people actually cross paths? Monte Carlo, 60-day window.
# ASSUMPTIONS (stated in the doc): touring members are on the road ~45% of days; cities drawn from a skewed
# (Zipf-like) list of 150 US/Canada tour cities; a tour moves city most days; 60% of members enter their dates;
# a pair is "compatible" (dating prefs, orientation, age, not on the same tour) 12% of the time.
import random, statistics
random.seed(7)
CITIES = 150
weights = [1/(i+1)**0.9 for i in range(CITIES)]
def schedule():
    days = {}
    on_tour = random.random() < 0.85          # most members tour part of the window
    if not on_tour: return days
    start = random.randint(0, 30); length = random.randint(14, 45)
    for d in range(start, min(60, start+length)):
        if random.random() < 0.9: days[d] = random.choices(range(CITIES), weights)[0]
    return days
def run(n):
    members = [schedule() if random.random() < 0.6 else {} for _ in range(n)]
    pairs = 0; per_member = [0]*n
    for i in range(n):
        for j in range(i+1, n):
            if random.random() > 0.12: continue
            a, b = members[i], members[j]
            if any(a.get(d) is not None and a.get(d) == b.get(d) for d in a):
                pairs += 1; per_member[i] += 1; per_member[j] += 1
    with_one = sum(1 for x in per_member if x > 0) / n
    return pairs, with_one
for n in [25, 50, 100, 250, 500, 1000, 2500]:
    res = [run(n) for _ in range(5 if n < 1000 else 2)]
    print(f"{n:>5} members: {statistics.mean(r[0] for r in res):8.1f} compatible overlapping pairs / 60 days; "
          f"{100*statistics.mean(r[1] for r in res):5.1f}% of members have at least one")
