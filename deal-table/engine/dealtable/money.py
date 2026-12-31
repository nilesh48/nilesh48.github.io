"""Money is Decimal. Every amount is rounded to the cent, half up, at the step that creates it."""

from decimal import ROUND_CEILING, ROUND_FLOOR, ROUND_HALF_UP, Decimal

CENT = Decimal("0.01")
DOLLAR = Decimal("1")
ZERO = Decimal("0")


def D(value) -> Decimal:
    """Turn text, an int or a Decimal into Decimal. Floats go through text so 0.1 stays 0.1."""
    if isinstance(value, Decimal):
        return value
    return Decimal(str(value))


def cents(value: Decimal) -> Decimal:
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


def dollars_up(value: Decimal) -> Decimal:
    return value.quantize(DOLLAR, rounding=ROUND_CEILING)


def dollars_down(value: Decimal) -> Decimal:
    return value.quantize(DOLLAR, rounding=ROUND_FLOOR)


def show(value: Decimal) -> str:
    """Whole dollars for explanations, with a real minus sign."""
    whole = value.quantize(DOLLAR, rounding=ROUND_HALF_UP)
    if whole < 0:
        return f"−${abs(whole):,}"
    return f"${abs(whole):,}"


def short(value: Decimal) -> str:
    """Millions for the board, or the nearest $10,000 when that says more."""
    if abs(value) < 950000:
        return show((value / 10000).quantize(DOLLAR, rounding=ROUND_HALF_UP) * 10000)
    millions = (abs(value) / 1000000).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)
    return f"{'−' if value < 0 else ''}${millions}M"


def pct(value: Decimal, places: int = 1) -> str:
    q = (value * 100).quantize(Decimal(1).scaleb(-places), rounding=ROUND_HALF_UP)
    text = f"{q:f}"
    return f"{text}%"
