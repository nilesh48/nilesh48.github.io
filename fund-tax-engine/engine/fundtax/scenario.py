"""Reads and checks a scenario. Anything the model does not cover is refused here by name."""

import re
from dataclasses import dataclass
from datetime import date
from decimal import Decimal, InvalidOperation

from .errors import InputError, Unsupported
from .money import ZERO

LPS = ("us_individual", "endowment", "foreign", "us_corp")
GP = "gp"
PARTNERS = LPS + (GP,)
NAMES = {
    "us_individual": "US individual",
    "endowment": "Endowment",
    "foreign": "Foreign investor",
    "us_corp": "US corporation",
    "gp": "General partner",
}

DEFAULT = {
    "first_year": 2022,
    "last_year": 2026,
    "commitments": {"us_individual": 10_000_000, "endowment": 40_000_000, "foreign": 20_000_000,
                    "us_corp": 28_000_000, "gp": 2_000_000},
    "foreign_type": "corporation",
    "dividend_withholding_rate": "0.30",
    "terms": {"preferred_return": "0.08", "carry": "0.20", "catch_up": "1.00", "management_fee": "0.02"},
    "fund_expenses": 200_000,
    "reserve": 2_000_000,
    "bank_interest_rate": "0.04",
    "investments": [
        {"id": "software", "name": "Software Co.", "kind": "stock", "cost": 40_000_000, "buy_year": 2022,
         "sale_year": 2026, "sale_price": 112_000_000, "dividend": 1_000_000, "first_dividend_year": 2023},
        {"id": "bakery", "name": "Bakery Co.", "kind": "stock", "cost": 25_000_000, "buy_year": 2025,
         "sale_year": 2026, "sale_price": 38_000_000, "dividend": 500_000},
        {"id": "carwash", "name": "Carwash LLC", "kind": "operating", "cost": 15_000_000, "buy_year": 2023,
         "business_income": 1_500_000, "cash_paid_share": "0.80"},
    ],
}

# Situations a real fund meets that version 1 will not compute. Naming one stops the engine.
UNSUPPORTED = {
    "property_contribution": (
        "704c", "A partner contributed property instead of cash. That brings in section 704(c), which shares the "
        "built-in gain or loss among partners in a special way. Version 1 accepts cash only."),
    "revaluation": (
        "704c", "Capital accounts were revalued (a book-up). Tax items would then follow section 704(c) principles. "
        "Version 1 keeps book value equal to tax basis and does not revalue."),
    "tiered_partner": (
        "702", "A partner is itself a partnership. Version 1 does not trace items through an upper-tier partnership, "
        "including the section 1061 and section 1446 rules for tiers."),
    "section_754": (
        "743b", "A partner bought its interest or received a distribution that leads to a section 743(b) or 734(b) "
        "basis adjustment. Version 1 does not compute either one."),
    "interest_transfer": (
        "864c8", "A partner sold or transferred its interest during the life of the fund. Version 1 keeps the same "
        "five partners from the first day to the last."),
    "clawback": (
        "T6", "The general partner has to return carried interest it already received. Version 1 does not model a "
        "clawback."),
    "borrowing": (
        "514", "The fund borrowed money. That can create debt-financed UBTI under section 514 and requires sharing "
        "liabilities under section 752. Version 1 has no debt."),
    "deal_by_deal": (
        "T6", "The waterfall runs deal by deal. Version 1 runs only a whole-fund waterfall."),
}


@dataclass(frozen=True)
class Investment:
    id: str
    name: str
    kind: str
    cost: Decimal
    buy_year: int
    sale_year: int | None = None
    sale_price: Decimal = ZERO
    dividend: Decimal = ZERO
    first_dividend_year: int | None = None
    business_income: Decimal = ZERO
    cash_paid_share: Decimal = ZERO

    @property
    def bought(self):
        return date(self.buy_year, 1, 1)

    @property
    def sold(self):
        return date(self.sale_year, 12, 31) if self.sale_year else None

    def held_in(self, year):
        return self.buy_year <= year and (self.sale_year is None or year <= self.sale_year)

    def dividend_in(self, year):
        starts = self.first_dividend_year or self.buy_year
        return self.dividend if self.held_in(year) and year >= starts else ZERO


@dataclass(frozen=True)
class Scenario:
    first_year: int
    last_year: int
    commitments: dict
    foreign_type: str
    dividend_withholding_rate: Decimal
    preferred_return: Decimal
    carry: Decimal
    catch_up: Decimal
    management_fee: Decimal
    fund_expenses: Decimal
    reserve: Decimal
    bank_interest_rate: Decimal
    investments: tuple

    @property
    def years(self):
        return list(range(self.first_year, self.last_year + 1))

    @property
    def lp_commitments(self):
        return [self.commitments[p] for p in LPS]


def held_more_than(bought, sold, years):
    """RULE holding: IRS Publication 544, chapter 4. Counting starts the day after purchase and
    includes the day of sale, so 'more than N years' means sold after the Nth anniversary date."""
    try:
        anniversary = bought.replace(year=bought.year + years)
    except ValueError:  # bought on February 29 and the later year has no such day
        anniversary = date(bought.year + years, 2, 28)
    return sold > anniversary


def _num(value, name, low=None, high=None, whole=False):
    if isinstance(value, bool) or value is None:
        raise InputError(f"{name} must be a number.")
    try:
        number = Decimal(str(value))
    except InvalidOperation:
        raise InputError(f"{name} must be a number.") from None
    if not number.is_finite():
        raise InputError(f"{name} must be a number.")
    if whole and number != number.to_integral_value():
        raise InputError(f"{name} must be a whole dollar amount.")
    if low is not None and number < low or high is not None and number > high:
        raise InputError(f"{name} must be between {low:,} and {high:,}.")
    return number


def _year(value, name):
    return int(_num(value, name, 2018, 2035, whole=True))


def _known(data, allowed, where):
    if not isinstance(data, dict):
        raise InputError(f"{where} must be a group of named values.")
    extra = sorted(set(data) - set(allowed))
    if extra:
        raise InputError(f"{where} has a field this model does not know: {', '.join(extra)}.")


BIG = Decimal(1_000_000_000)
LAST_CHECKED_YEAR = 2026


def _investment(raw, first, last):
    fields = Investment.__dataclass_fields__
    _known(raw, fields, "An investment")
    for need in ("id", "name", "kind", "cost", "buy_year"):
        if need not in raw:
            raise InputError(f"An investment is missing its {need}.")
    name = str(raw["name"])
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,40}", str(raw["id"])) or raw["id"] == "cash":
        raise InputError("An investment id must be letters, digits, hyphens or underscores, and it cannot be 'cash'.")
    inv = Investment(
        id=str(raw["id"]), name=name, kind=raw["kind"],
        cost=_num(raw["cost"], f"{name} cost", 1, BIG, whole=True),
        buy_year=_year(raw["buy_year"], f"{name} purchase year"),
        sale_year=None if raw.get("sale_year") is None else _year(raw["sale_year"], f"{name} sale year"),
        sale_price=_num(raw.get("sale_price", 0), f"{name} sale price", 0, BIG * 10, whole=True),
        dividend=_num(raw.get("dividend", 0), f"{name} dividend", 0, BIG, whole=True),
        first_dividend_year=None if raw.get("first_dividend_year") is None
        else _year(raw["first_dividend_year"], f"{name} first dividend year"),
        business_income=_num(raw.get("business_income", 0), f"{name} business income", -BIG, BIG, whole=True),
        cash_paid_share=_num(raw.get("cash_paid_share", 0), f"{name} share of income paid in cash", 0, 1),
    )
    if inv.kind not in ("stock", "operating"):
        raise InputError(f"{name} must be 'stock' or 'operating'.")
    if not first <= inv.buy_year <= last:
        raise InputError(f"{name} must be bought between {first} and {last}.")
    if inv.kind == "operating":
        if inv.sale_year is not None:
            raise Unsupported("operating_sale", f"{name} is sold. Selling an interest in an operating partnership "
                              "splits the gain under section 751, makes part of it effectively connected under section "
                              "864(c)(8) and can trigger 10% withholding under section 1446(f). Version 1 only holds it.",
                              "864c8")
        if inv.business_income < 0:
            raise Unsupported("operating_loss", f"{name} reports a business loss. Loss limits under sections 704(d), 465, "
                              "469 and 461(l) apply partner by partner. Version 1 accepts income only.", "K1-1")
        if inv.dividend or inv.sale_price or inv.first_dividend_year:
            raise InputError(f"{name} is an operating business taxed as a partnership, so it has no dividends or sale price.")
    else:
        if inv.business_income or inv.cash_paid_share:
            raise InputError(f"{name} is a corporation, so it does not pass business income through to the fund.")
        if inv.sale_price and inv.sale_year is None:
            raise InputError(f"{name} has a sale price but no sale year.")
        if inv.first_dividend_year and not inv.buy_year <= inv.first_dividend_year <= (inv.sale_year or last):
            raise InputError(f"{name} must pay its first dividend while the fund holds it.")
        if inv.sale_year is not None:
            if not inv.buy_year <= inv.sale_year <= last:
                raise InputError(f"{name} must be sold between its purchase year and {last}.")
            if not held_more_than(inv.bought, inv.sold, 1):
                raise Unsupported("short_term", f"{name} is sold after one year or less. Version 1 covers long-term gains "
                                  "only (held more than one year).", "1222")
    return inv


def load(raw):
    """Check a plain dictionary and return a Scenario. Missing top-level fields use the defaults."""
    if not isinstance(raw, dict):
        raise InputError("The scenario must be a group of named values.")
    facts = raw.get("facts") or []
    if not isinstance(facts, (list, tuple)):
        raise InputError("Facts must be a list of names.")
    for code in facts:
        if not isinstance(code, str) or code not in UNSUPPORTED:
            raise InputError(f"Unknown fact: {code}.")
        rule, message = UNSUPPORTED[code]
        raise Unsupported(code, message, rule)
    data = {**DEFAULT, **{k: v for k, v in raw.items() if k != "facts"}}
    _known(data, DEFAULT, "The scenario")
    terms = data["terms"] if isinstance(data["terms"], dict) else None
    _known(terms, DEFAULT["terms"], "The fund terms")
    terms = {**DEFAULT["terms"], **terms}

    first, last = _year(data["first_year"], "First year"), _year(data["last_year"], "Last year")
    if last > LAST_CHECKED_YEAR:
        raise InputError(f"The rules were checked through tax year {LAST_CHECKED_YEAR}. Later years are not supported.")
    if first > last:
        raise InputError("The last year must not be before the first year.")

    _known(data["commitments"], PARTNERS, "Commitments")
    if set(data["commitments"]) != set(PARTNERS):
        raise InputError("Every one of the five partners needs a commitment.")
    commitments = {p: _num(data["commitments"][p], f"{NAMES[p]} commitment", 1, BIG, whole=True) for p in PARTNERS}

    if data["foreign_type"] not in ("corporation", "individual"):
        raise InputError("The foreign investor must be a corporation or an individual.")
    if not isinstance(data["investments"], (list, tuple)) or not data["investments"]:
        raise InputError("The fund needs at least one investment.")
    investments = tuple(_investment(i, first, last) for i in data["investments"])
    if len({i.id for i in investments}) != len(investments):
        raise InputError("Each investment needs its own id.")

    s = Scenario(
        first_year=first, last_year=last, commitments=commitments, foreign_type=data["foreign_type"],
        dividend_withholding_rate=_num(data["dividend_withholding_rate"], "Dividend withholding rate", 0, Decimal("0.30")),
        preferred_return=_num(terms["preferred_return"], "Preferred return", 0, Decimal("0.20")),
        carry=_num(terms["carry"], "Carried interest", 0, Decimal("0.40")),
        catch_up=_num(terms["catch_up"], "Catch-up", 0, 1),
        management_fee=_num(terms["management_fee"], "Management fee", 0, Decimal("0.05")),
        fund_expenses=_num(data["fund_expenses"], "Fund expenses", 0, BIG, whole=True),
        reserve=_num(data["reserve"], "Cash reserve", 0, BIG, whole=True),
        bank_interest_rate=_num(data["bank_interest_rate"], "Bank interest rate", 0, Decimal("0.20")),
        investments=investments,
    )
    if s.catch_up and s.catch_up <= s.carry:
        raise Unsupported("catch_up_never_completes", "The catch-up share must be larger than the carried interest share, "
                          "or be zero. Otherwise the general partner never catches up.", "T6")
    # RULE 1061-cap: Treas. Reg. 1.1061-3(c)(3)(iv), unrelated investors need at least 5% of capital.
    if sum(s.lp_commitments) * 20 < sum(commitments.values()):
        raise Unsupported("capital_interest_test", "The limited partners hold less than 5% of the capital, so the general "
                          "partner's own investment would not meet the section 1061 capital interest exception. "
                          "Version 1 assumes it does.", "1061-cap")
    return s
