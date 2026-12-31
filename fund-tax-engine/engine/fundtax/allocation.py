"""Target allocations: share the year's items so each capital account reaches its target.

RULE 704b-liq: the target is what each partner would receive in a sale of everything at book
value right after year-end (compare Treas. Reg. 1.704-1(b)(3)(iii)).
RULE 704b-net: one percentage per partner applies to every item (Treas. Reg. 1.704-1(b)(1)(vii)),
except in a year when some targets rise and others fall (T7).
RULE 702: items are never netted, so each keeps its character (IRC 702(b)).
"""

from decimal import Decimal

from .errors import Unsupported
from .money import ZERO, controlled_round

_NOISE = Decimal("1e-20")
# Posted and unrounded needs differ by a few dollars at most in ordinary funds. The limit leaves room for the
# extreme the inputs allow: rounded dollars compounding at a 20% preferred return for nine years.
MOST_ROUNDING = 40


def shares(amounts, exact, base, own=None):
    """Each interest's share of income and of deductions, from needs that were never rounded.

    `own` is the general partner's own investment. It always takes its base share of every item (T7),
    and the method below divides only what is left among the other interests.

    Working before rounding matters when a year nets to almost nothing. If income is $80,000 and
    expenses are $80,001, the net is $1. Percentages taken from needs already rounded to whole
    dollars would hand one partner the whole $80,000.
    """
    net, total = sum(amounts, ZERO), sum(base, ZERO)
    needs = [n.quantize(_NOISE) + ZERO for n in exact]  # drop division noise; + 0 turns -0 into 0
    own_share = ZERO
    if own is not None:
        own_share = base[own] / total
        if abs(needs[own] - own_share * net) > _NOISE * 10:
            raise ValueError("the general partner's own investment does not need its share of the year's net")
        needs[own] = ZERO

    def with_own(values):
        return [own_share if i == own else v + ZERO for i, v in enumerate(values)]

    if all(n == 0 for n in needs):
        even = with_own([b / total for b in base])
        return even, even, "even"
    if net and (all(n >= 0 for n in needs) or all(n <= 0 for n in needs)):
        one = with_own([n / net for n in needs])
        return one, one, "one_percentage"
    # Some targets rise while others fall, so there are two percentages. Partners whose capital must
    # fall take only deductions and losses. Everyone else shares all income and the remaining deductions.
    left = 1 - own_share
    up = sum((n for n in needs if n > 0), ZERO)
    down = -sum((n for n in needs if n < 0), ZERO)
    pool = -sum((a for a in amounts if a < 0), ZERO)
    if down > pool * left:
        raise Unsupported(
            "not_enough_deductions",
            "One partner's target capital falls by more than this year's deductions and losses can cover. A real "
            "agreement would need a special provision for this. Version 1 stops instead of guessing.", "T7")
    income = [left * n / up if n > 0 else ZERO for n in needs]
    deduction = [n / up * (left - down / pool) if n > 0 else -n / pool for n in needs]
    return with_own(income), with_own(deduction), "deductions_first"


def allocate(items, exact, posted, base, own=None):
    """Share each item among the economic interests.

    items:  list of (key, amount). Income is positive, deductions and losses are negative.
    exact:  net amount each interest must receive, before any rounding. Sets the percentages.
    posted: the same needs in whole dollars. Sets the totals. Their sum equals the sum of the items.
    base:   fallback weights, used when nothing is needed by anyone, and the source of the own share.
    own:    position of the interest that takes its base share of every item, if there is one.
    Returns (table, needs, method, income_shares, deduction_shares). table[key][i] is whole
    dollars. `needs` is `posted`, less any rounding dollars given to an interest that shares no item.
    """
    amounts, needs = [a for _, a in items], list(posted)
    net = sum(amounts, ZERO)
    if net != sum(needs, ZERO) or abs(net - sum(exact, ZERO)) > _NOISE:
        raise ValueError("the needs do not add up to the items")
    if any(abs(p - e) > MOST_ROUNDING for p, e in zip(posted, exact)):
        raise ValueError("the posted needs are further from the exact needs than rounding can explain")
    income, deduction, method = shares(amounts, exact, base, own)
    count = len(needs)
    if not items:
        return {}, [ZERO] * count, method, income, deduction

    table = [[a * (income[i] if a >= 0 else deduction[i]) for i in range(count)] for a in amounts]
    largest = max(range(len(amounts)), key=lambda r: abs(amounts[r]))
    takes_most = max(range(count), key=lambda i: abs(table[largest][i]))
    for i in range(count):
        if not income[i] and not deduction[i]:
            needs[takes_most] += needs[i]
            needs[i] = ZERO
    # Put the rounding dollars on the year's largest item, then round so every total still ties.
    for i in range(count):
        table[largest][i] += needs[i] - sum((row[i] for row in table), ZERO)
    rounded = controlled_round(table, amounts, needs)
    return {key: row for (key, _), row in zip(items, rounded)}, needs, method, income, deduction
