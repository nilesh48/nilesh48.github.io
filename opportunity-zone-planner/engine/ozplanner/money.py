"""Money helpers. Every amount is a Decimal, rounded to the cent, half up.

Rounding rule: each year-end balance, each fee, each income payment and each
separate tax (federal, net investment income tax, state) is rounded to the cent
when it is computed. Later steps use the rounded figure, so the totals on the
page add up exactly.
"""

from decimal import ROUND_HALF_UP, Decimal, getcontext

getcontext().prec = 34

CENT = Decimal("0.01")
ZERO = Decimal("0")
ONE = Decimal("1")
HUNDRED = Decimal("100")
MINUS = "\u2212"  # a true minus sign, for text shown to people


def cents(value: Decimal) -> Decimal:
    """Round to the cent, half up."""
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


def pct(value: Decimal) -> Decimal:
    """Turn a percentage such as 23.8 into the fraction 0.238."""
    return value / HUNDRED


def usd(value: Decimal) -> str:
    """Format as dollars and cents, for example $1,234.50."""
    sign = MINUS if value < 0 else ""
    return f"{sign}${abs(cents(value)):,.2f}"


def usd0(value: Decimal) -> str:
    """Format as whole dollars, for sentences and table cells."""
    whole = value.quantize(ONE, rounding=ROUND_HALF_UP)
    sign = MINUS if whole < 0 else ""
    return f"{sign}${abs(whole):,}"


def rate_text(value: Decimal, places: int = 2) -> str:
    """Format a percentage without trailing zeros, for example 23.8%."""
    q = value.quantize(ONE.scaleb(-places), rounding=ROUND_HALF_UP)
    text = f"{q:f}"
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    if text in ("-0", ""):
        text = "0"
    return f"{text.replace('-', MINUS)}%"
