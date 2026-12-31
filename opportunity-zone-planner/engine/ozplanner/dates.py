"""Date rules: the 180-day window, anniversaries and tax due dates."""

from datetime import date, timedelta

from . import rules


def add_years(start: date, years: int) -> date:
    """Same calendar date `years` later. February 29 becomes February 28.

    The statute says "the date which is 5 years after" and does not address
    February 29, so using February 28 is a modeling choice (rule M-DATES).
    """
    try:
        return start.replace(year=start.year + years)
    except ValueError:
        return start.replace(year=start.year + years, day=28)


def window_start(sale_date: date, route: str) -> date:
    """First day of the 180-day window. Rules R-180 and R-180-K1.

    Treas. Reg. 1.1400Z2(a)-1(b)(7)(i): the period begins on the day the gain
    would be recognized. For a partner's share of a partnership's gain,
    1.1400Z2(a)-1(c)(8)(iii): the last day of the partnership's tax year, or by
    election the partnership's own 180-day period, or the due date of the
    partnership's return without extensions. (c)(9) has matching rules for an
    S corporation. This model supports calendar-year entities only.
    """
    if route in ("direct", "k1_entity_sale_date"):
        return sale_date
    if route == "k1_year_end":
        return date(sale_date.year, 12, 31)
    if route == "k1_return_due_date":
        # March 15: IRC 6072(b), calendar-year partnership or S corporation.
        return date(sale_date.year + 1, 3, 15)
    raise ValueError(f"Unknown route {route!r}")


def window_end(start: date) -> date:
    """Last day of the window. The first day counts as day 1."""
    return start + timedelta(days=rules.WINDOW_DAYS - 1)


def return_due(tax_year: int) -> date:
    """April 15 after the tax year (IRC 6072(a)), before weekend adjustments."""
    return date(tax_year + 1, 4, 15)


def long_date(d: date) -> str:
    return f"{d:%B} {d.day}, {d.year}"
