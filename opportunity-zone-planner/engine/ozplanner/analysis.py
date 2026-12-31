"""What the answer depends on: break-even growth, sensitivity tables, and the split
between tax rules, fees and growth."""

from decimal import Decimal

from . import rules
from .engine import close, evaluate, simulate
from .inputs import MAX_YEARS, Inputs
from .money import ZERO, rate_text

# A gap smaller than half a percent of the gain is called "about even".
EVEN_SHARE = Decimal("0.005")

# A larger gap is still called "close to even" when half a point of yearly fund
# growth, up or down, changes which choice is ahead. Nobody can forecast growth
# to half a point, so such a lead should not be read as a win.
CLOSE_POINTS = Decimal("0.5")

# IRC 199A: a 20% deduction leaves 80% of the income taxable.
DEDUCTION_LEAVES = Decimal("0.8")

SEARCH_LOW, SEARCH_HIGH = Decimal("-30"), Decimal("40")


def gap(x: Inputs) -> Decimal:
    return evaluate(x)[1].gap


def winner(x: Inputs, amount: Decimal) -> str:
    if abs(amount) < x.gain * EVEN_SHARE:
        return "even"
    return "zone" if amount > 0 else "ordinary"


def close_call(x: Inputs) -> bool:
    """True when half a point of yearly fund growth changes who is ahead."""
    slower = gap(x.but(zone_growth=x.zone_growth - CLOSE_POINTS))
    faster = gap(x.but(zone_growth=x.zone_growth + CLOSE_POINTS))
    return (slower > 0) != (faster > 0)


def break_even_growth(x: Inputs) -> dict:
    """Fund growth, before fees, at which both choices leave the same amount.

    Walks down from 40% a year until the ordinary choice is ahead, then bisects
    to a ten-thousandth of a point. Walking down finds the highest crossing, so
    above the answer the zone choice is always ahead within the range searched.
    """
    high = SEARCH_HIGH
    if gap(x.but(zone_growth=high)) < 0:
        return {"status": "above", "rate": None, "limit": high}
    while high > SEARCH_LOW:
        low = high - 2
        if gap(x.but(zone_growth=low)) < 0:
            break
        high = low
    else:
        return {"status": "below", "rate": None, "limit": SEARCH_LOW}
    while high - low > Decimal("0.0001"):
        mid = (low + high) / 2
        if gap(x.but(zone_growth=mid)) < 0:
            low = mid
        else:
            high = mid
    return {"status": "found", "rate": (low + high) / 2, "limit": None}


def by_exit_year(x: Inputs, last: int) -> list[dict]:
    """After-tax result of selling at the end of each year from 2 to `last`."""
    path = simulate(x, max(last, rules.DEFERRAL_YEARS + 1))
    rows = []
    for n in range(2, last + 1):
        r = close(path, n)
        rows.append({"year": n, "zone": r.zone.keep, "ordinary": r.ordinary.keep, "gap": r.gap,
                     "winner": winner(x, r.gap)})
    return rows


GRID_STEPS = (-6, -4, -2, 0, 2, 4)
GRID_YEARS = (3, 5, 7, 10, 15, 20, 30)


def grid(x: Inputs) -> dict:
    """Gap for each mix of fund growth and holding period."""
    years = sorted(set(GRID_YEARS) | {x.years})
    growths = [x.zone_growth + s for s in GRID_STEPS]
    growths = [g for g in growths if SEARCH_LOW <= g <= SEARCH_HIGH]
    rows = []
    for g in growths:
        y = x.but(zone_growth=g)
        path = simulate(y, max(years[-1], rules.DEFERRAL_YEARS + 1))
        cells = []
        for n in years:
            amount = close(path, n).gap
            cells.append({"years": n, "gap": amount, "winner": winner(x, amount)})
        rows.append({"growth": g, "entered": g == x.zone_growth, "cells": cells})
    return {"years": years, "rows": rows}


def one_change(x: Inputs) -> list[dict]:
    """Change one input at a time and keep everything else as entered."""
    cases: list[tuple[str, Inputs, list[str]]] = [("Your numbers, unchanged", x, [])]

    def add(label: str, *rule_ids: str, **changes) -> None:
        cases.append((label, x.but(**changes), list(rule_ids)))

    for step, words in ((Decimal("0.1"), "a tenth of a point"), (Decimal("0.5"), "half a point")):
        if x.zone_fee + step <= 10:
            add(f"Fund fee is {words} higher ({rate_text(x.zone_fee + step)} a year)",
                zone_fee=x.zone_fee + step)
    if x.zone_fee != x.alt_fee or x.zone_upfront_fee != 0:
        add("Fund charges the same fee as the ordinary investment, and no upfront fee",
            zone_fee=x.alt_fee, zone_upfront_fee=ZERO)
    if x.zone_growth - 1 >= SEARCH_LOW:
        add(f"Fund grows one point slower ({rate_text(x.zone_growth - 1)} a year)",
            zone_growth=x.zone_growth - 1)
    if x.zone_growth != -3:
        add("Fund shrinks 3% a year before fees", zone_growth=Decimal("-3"))
    if x.years > 7:
        add("You have to sell after 7 years", years=7)
    if x.years > 4:
        add("You have to sell after 4 years", years=4)
    if x.years < 10:
        add("You hold for 10 years", years=10)
    elif x.years + 10 <= MAX_YEARS:
        add(f"You hold for {x.years + 10} years", years=x.years + 10)
    if x.fed_zone_income > 0:
        lower = x.fed_zone_income * DEDUCTION_LEAVES
        add(f"Fund income gets the 20% deduction (federal rate {rate_text(lower)} instead of "
            f"{rate_text(x.fed_zone_income)})", "R-QBI", fed_zone_income=lower)
    if x.fed_gain_later + 5 <= 50:
        add(f"Federal rate is five points higher when the gain is taxed "
            f"({rate_text(x.fed_gain_later + 5)})", fed_gain_later=x.fed_gain_later + 5)
    if x.state_rate > 0:
        add("Your state follows the federal rules" if not x.state_follows
            else "Your state does not follow the federal rules",
            state_follows=not x.state_follows)
    if x.fund_type == "standard":
        add("The fund is a qualified rural fund (30% forgiven)", fund_type="rural")
    else:
        add("The fund does not qualify as rural (10% forgiven)", fund_type="standard")

    base = gap(x)
    out = []
    for label, case, rule_ids in cases:
        amount = gap(case)
        out.append({"label": label, "gap": amount, "change": amount - base,
                    "winner": winner(x, amount), "rules": rule_ids})
    return out


def split(x: Inputs) -> dict:
    """Split the gap into tax rules, fees, and growth and income.

    1. Give the fund the same growth, income, income tax rate and fees as the
       ordinary investment. Any gap left comes from the tax rules alone.
    2. Put the fund's own fees back. The change is the cost of the fees.
    3. Put the fund's own growth and income back. The change is the rest.
    The three parts always add up to the full gap.
    """
    same = x.but(zone_growth=x.alt_growth, zone_income=x.alt_income, zone_fee=x.alt_fee,
                 zone_upfront_fee=ZERO, fed_zone_income=x.fed_alt_income)
    tax_only = gap(same)
    with_fees = gap(same.but(zone_fee=x.zone_fee, zone_upfront_fee=x.zone_upfront_fee))
    full = gap(x)
    return {"tax_rules": tax_only, "fees": with_fees - tax_only,
            "growth_and_income": full - with_fees, "total": full}
