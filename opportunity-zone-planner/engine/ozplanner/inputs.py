"""Inputs, their limits, and the cases the model refuses.

A refusal is always explicit: the visitor gets a sentence saying what is not
supported and why. Nothing unsupported is approximated.
"""

import re
from dataclasses import dataclass, replace
from datetime import date
from decimal import Decimal, InvalidOperation

from . import rules
from .dates import long_date, window_end, window_start
from .money import cents

GAIN_TYPES = {
    "long_term": "Long-term capital gain",
    "short_term": "Short-term capital gain",
    "section_1231": "Business property gain (section 1231)",
    "unrecaptured_1250": "Real estate gain from past depreciation (unrecaptured section 1250)",
    "collectibles": "Collectibles gain",
}

# Types the visitor can pick and the model declines, with the reason.
REFUSED_GAIN_TYPES = {
    "ordinary": (
        "Ordinary income, including depreciation recapture taxed as ordinary income, cannot be "
        "postponed. Only capital gain and section 1231 gain qualify.", "R-ELIGIBLE"),
    "related_party": (
        "Gain from a sale to a related person does not qualify. Related means more than 20% "
        "common ownership under the zone rules.", "R-ELIGIBLE"),
    "section_1256": (
        "Futures and other section 1256 contracts, and straddles, have special netting and "
        "180-day rules. This version does not model them.", "R-ELIGIBLE"),
    "installment": (
        "Installment sales can have several 180-day windows, one for each year's gain or one from "
        "year-end. This version does not model them.", "R-180"),
    "fund_dividend": (
        "Capital gain dividends from mutual funds and REITs have their own 180-day rules. This "
        "version does not model them.", "R-180"),
}

ROUTES = {
    "direct": "I sold the asset myself",
    "k1_year_end": "Reported to me on a K-1, window starts at the entity's year-end",
    "k1_entity_sale_date": "Reported to me on a K-1, window starts on the entity's sale date",
    "k1_return_due_date": "Reported to me on a K-1, window starts on the entity's return due date",
}

FUND_TYPES = {
    "standard": "Standard fund (10% forgiven)",
    "rural": "Qualified rural fund (30% forgiven)",
}

MIN_YEARS, MAX_YEARS = 2, 40


@dataclass(frozen=True)
class Problem:
    """One reason the model will not calculate."""
    field: str
    message: str
    rule: str = ""


class Refused(Exception):
    def __init__(self, problems: list[Problem]):
        super().__init__("; ".join(p.message for p in problems))
        self.problems = problems


@dataclass(frozen=True)
class Inputs:
    gain: Decimal
    gain_type: str
    route: str
    sale_date: date
    investment_date: date
    fund_type: str
    years: int
    # Opportunity fund, percent a year unless noted.
    zone_growth: Decimal
    zone_income: Decimal
    zone_fee: Decimal
    zone_upfront_fee: Decimal  # percent of the amount invested, once
    # Ordinary investment, percent a year.
    alt_growth: Decimal
    alt_income: Decimal
    alt_fee: Decimal
    # Federal rates, percent.
    fed_gain_now: Decimal
    fed_gain_later: Decimal
    fed_exit: Decimal
    fed_zone_income: Decimal
    fed_alt_income: Decimal
    # Net investment income tax switches.
    niit_gain_now: bool
    niit_gain_later: bool
    niit_investments: bool
    # State.
    state_rate: Decimal
    state_follows: bool

    def but(self, **changes) -> "Inputs":
        return replace(self, **changes)


# Starting values shown when the page opens. All invented for illustration.
DEFAULTS = {
    "gain": "500000",
    "gain_type": "long_term",
    "route": "direct",
    "sale_date": "2026-10-15",
    "investment_date": "2027-02-01",
    "fund_type": "standard",
    "years": "10",
    "zone_growth": "6",
    "zone_income": "2",
    "zone_fee": "1.5",
    "zone_upfront_fee": "2",
    "alt_growth": "6",
    "alt_income": "2",
    "alt_fee": "0.1",
    "fed_gain_now": "20",
    "fed_gain_later": "20",
    "fed_exit": "20",
    "fed_zone_income": "37",
    "fed_alt_income": "20",
    "niit_gain_now": True,
    "niit_gain_later": True,
    "niit_investments": True,
    "state_rate": "5",
    "state_follows": False,
}

_LIMITS = {
    # field: (low, high, label)
    "zone_growth": ("-30", "40", "Opportunity fund growth"),
    "zone_income": ("0", "20", "Opportunity fund income"),
    "zone_fee": ("0", "10", "Opportunity fund yearly fee"),
    "zone_upfront_fee": ("0", "20", "Opportunity fund upfront fee"),
    "alt_growth": ("-30", "40", "Ordinary investment growth"),
    "alt_income": ("0", "20", "Ordinary investment income"),
    "alt_fee": ("0", "10", "Ordinary investment yearly fee"),
    "fed_gain_now": ("0", "50", "Federal rate on the gain now"),
    "fed_gain_later": ("0", "50", "Federal rate when the gain is taxed later"),
    "fed_exit": ("0", "50", "Federal rate on growth at the final sale"),
    "fed_zone_income": ("0", "50", "Federal rate on fund income"),
    "fed_alt_income": ("0", "50", "Federal rate on ordinary investment income"),
    "state_rate": ("0", "20", "State rate"),
}


# Commas count only as thousands separators, as in 1,250,000. Dropping any other
# comma would silently turn 1,5 into 15.
_THOUSANDS = re.compile(r"[+-]?[1-9]\d{0,2}(,\d{3})+(\.\d*)?")


def _number(raw, label: str, name: str, problems: list[Problem]) -> Decimal | None:
    text = str(raw).replace("$", "").replace("%", "").strip()
    if "," in text and not _THOUSANDS.fullmatch(text):
        problems.append(Problem(
            name, f"{label} has a comma in an unexpected place. Use a point for decimals, as in "
            "1.5, and commas only between thousands, as in 500,000."))
        return None
    try:
        value = Decimal(text.replace(",", ""))
        if not value.is_finite():
            raise InvalidOperation
        return value
    except InvalidOperation:
        problems.append(Problem(name, f"{label} must be a number."))
        return None


def _date(raw, label: str, name: str, problems: list[Problem]) -> date | None:
    if isinstance(raw, date):
        return raw
    try:
        return date.fromisoformat(str(raw))
    except ValueError:
        problems.append(Problem(name, f"{label} must be a full date."))
        return None


def _flag(raw) -> bool:
    if isinstance(raw, bool):
        return raw
    return str(raw).lower() in ("true", "yes", "on", "1")


def parse(raw: dict) -> Inputs:
    """Turn form values into checked Inputs, or raise Refused with every problem found."""
    unknown = set(raw) - set(DEFAULTS)
    if unknown:
        raise Refused([Problem("", f"Unknown input: {', '.join(sorted(unknown))}.")])
    data = {**DEFAULTS, **raw}
    problems: list[Problem] = []
    values: dict = {}

    gain = _number(data["gain"], "The gain", "gain", problems)
    if gain is not None:
        if gain != cents(gain):
            problems.append(Problem("gain", "The gain can have at most two decimal places."))
        elif not Decimal("1000") <= gain <= Decimal("1000000000"):
            problems.append(Problem(
                "gain", "Enter a gain between $1,000 and $1,000,000,000. A loss cannot be "
                "postponed.", "R-ELIGIBLE"))
        values["gain"] = gain

    for name, (low, high, label) in _LIMITS.items():
        value = _number(data[name], label, name, problems)
        if value is not None and not Decimal(low) <= value <= Decimal(high):
            problems.append(Problem(name, f"{label} must be between {low}% and {high}%."))
        values[name] = value

    years = _number(data["years"], "Years held", "years", problems)
    if years is not None:
        if years != years.to_integral_value():
            problems.append(Problem("years", "Years held must be a whole number.", "M-YEARS"))
        elif years < MIN_YEARS:
            problems.append(Problem(
                "years", "The shortest holding period is two years. A sale after exactly one year "
                "or sooner makes the growth short-term gain, which this version does not model.",
                "R-LONG"))
        elif years > MAX_YEARS:
            problems.append(Problem("years", f"The longest holding period is {MAX_YEARS} years."))
        else:
            values["years"] = int(years)

    gain_type = data["gain_type"]
    if gain_type in REFUSED_GAIN_TYPES:
        message, rule = REFUSED_GAIN_TYPES[gain_type]
        problems.append(Problem("gain_type", message, rule))
    elif gain_type not in GAIN_TYPES:
        problems.append(Problem("gain_type", "Choose a type of gain from the list."))
    values["gain_type"] = gain_type

    for name, options in (("route", ROUTES), ("fund_type", FUND_TYPES)):
        if data[name] not in options:
            problems.append(Problem(name, "Choose an option from the list."))
        values[name] = data[name]

    for name in ("niit_gain_now", "niit_gain_later", "niit_investments", "state_follows"):
        values[name] = _flag(data[name])

    sale = _date(data["sale_date"], "The sale date", "sale_date", problems)
    invest = _date(data["investment_date"], "The investment date", "investment_date", problems)
    values["sale_date"], values["investment_date"] = sale, invest
    if sale and invest and data["route"] in ROUTES:
        problems.extend(_check_dates(sale, invest, data["route"]))

    if problems:
        raise Refused(problems)
    return Inputs(**values)


def _check_dates(sale: date, invest: date, route: str) -> list[Problem]:
    if invest < rules.NEW_RULES_START:
        return [Problem(
            "investment_date",
            "This investment date falls under the old program. Gain invested on or before "
            "December 31, 2026 is taxed on December 31, 2026 at the latest. This planner "
            "covers only investments made from January 1, 2027.", "R-OLD")]
    if invest > rules.FIRST_ROUND_END:
        return [Problem(
            "investment_date",
            "The first new zone designations end on December 31, 2036. Later zones have not been "
            "chosen, so this version stops there.", "R-ZONES")]
    if not 2000 <= sale.year <= 2100:
        return [Problem("sale_date", "Enter the sale date with a four-digit year.")]
    start = window_start(sale, route)
    end = window_end(start)
    if invest < start:
        if route == "direct":
            text = "The investment date is before the sale date. The 180 days start on the sale date."
        else:
            text = (f"The investment date is before the 180-day window opens on "
                    f"{long_date(start)}. Choose another K-1 start date or a later investment.")
        return [Problem("investment_date", text, "R-180" if route == "direct" else "R-180-K1")]
    if invest > end:
        late = (invest - end).days
        text = (f"The 180-day window closed on {long_date(end)}, "
                f"{late:,} day{'' if late == 1 else 's'} before this investment. The gain can no "
                f"longer be postponed.")
        if end < rules.NEW_RULES_START:
            text += (" The window closed before the new rules begin, so no investment date can "
                     "bring this gain under them.")
        return [Problem("investment_date", text, "R-180" if route == "direct" else "R-180-K1")]
    return []


def window_note(raw: dict) -> dict | None:
    """Window dates for the form, even when other inputs are refused."""
    data = {**DEFAULTS, **raw}
    problems: list[Problem] = []
    sale = _date(data["sale_date"], "", "", problems)
    if sale is None or data["route"] not in ROUTES or not 2000 <= sale.year <= 2100:
        return None
    start = window_start(sale, data["route"])
    end = window_end(start)
    if end < rules.NEW_RULES_START:
        text = (f"The 180 days ran out on {long_date(end)}, before the new rules begin.")
    else:
        first = max(start, rules.NEW_RULES_START)
        text = f"The window is open from {long_date(first)} to {long_date(end)}."
    return {"start": start.isoformat(), "end": end.isoformat(), "text": text}

