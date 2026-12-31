"""Inputs, and the checks that refuse a deal this version does not cover."""

from dataclasses import dataclass, fields, replace
from decimal import Decimal, InvalidOperation

from .money import D
from . import rules

SHARES = "shares"
ELECTION = "election"
ASSETS = "assets"
STRUCTURES = (SHARES, ELECTION, ASSETS)
STRUCTURE_NAMES = {
    SHARES: "Buy the shares",
    ELECTION: "Buy the shares, taxed as assets",
    ASSETS: "Buy the assets",
}


class Unsupported(ValueError):
    """The deal is outside this version. The message says why in plain language."""

    def __init__(self, message: str, field: str | None = None):
        super().__init__(message)
        self.field = field


@dataclass(frozen=True)
class Deal:
    # The company
    entity: str = "S"                                   # "C" or "S"
    receipts: Decimal = Decimal("58000000")             # average yearly receipts, last three years
    ebitda: Decimal = Decimal("12000000")               # last twelve months
    growth: Decimal = Decimal("0.05")
    capex: Decimal = Decimal("1800000")                 # last twelve months, grows with EBITDA
    debt: Decimal = Decimal("9000000")                  # net of cash, repaid at closing
    payables: Decimal = Decimal("6000000")              # operating liabilities the buyer takes over
    losses: Decimal = Decimal("0")                      # carried-forward losses arising after 2017

    # Its assets: market value, then tax basis
    receivables: Decimal = Decimal("8000000")           # market value equals tax basis
    inventory: Decimal = Decimal("9000000")
    inventory_basis: Decimal = Decimal("8000000")
    equipment: Decimal = Decimal("14000000")
    equipment_basis: Decimal = Decimal("2000000")
    equipment_cost: Decimal = Decimal("22000000")
    old_basis_years: int = 5                            # years left to deduct the old equipment basis
    customer_intangibles: Decimal = Decimal("20000000")  # self-created, no tax basis

    # The sellers
    stock_basis: Decimal = Decimal("5000000")
    walk_away: Decimal = Decimal("71000000")            # least after-tax cash they will accept
    owners_active: bool = True                          # S corporation owners work in the business
    qbi: bool = False                                   # claim the 20 percent deduction
    s_over_five_years: bool = True
    all_owners_sign: bool = True

    # The buyer
    buyer_type: str = "corporation"
    percent_acquired: Decimal = Decimal("1")
    debt_multiple: Decimal = Decimal("4")               # new debt as a multiple of EBITDA
    interest_rate: Decimal = Decimal("0.095")
    required_return: Decimal = Decimal("0.20")
    hold_years: int = 5
    exit_multiple: Decimal = Decimal("8.5")
    exit_credit: Decimal = Decimal("1")                 # share of leftover tax savings paid for at exit
    built_in_gain_method: bool = True                   # Notice 2003-65 section 338 approach

    # Timing
    closing_year: int = 2027
    closing_month: int = 1

    @property
    def new_debt(self) -> Decimal:
        from .money import cents
        return cents(self.ebitda * self.debt_multiple)

    @property
    def tangible_value(self) -> Decimal:
        return self.receivables + self.inventory + self.equipment

    @property
    def asset_basis(self) -> Decimal:
        return self.receivables + self.inventory_basis + self.equipment_basis

    @property
    def working_capital(self) -> Decimal:
        return self.receivables + self.inventory_basis - self.payables


MONEY_FIELDS = (
    "receipts", "ebitda", "capex", "debt", "payables", "losses", "receivables", "inventory",
    "inventory_basis", "equipment", "equipment_basis", "equipment_cost", "customer_intangibles",
    "stock_basis", "walk_away",
)
# Lowest and highest value allowed for each number, and the message when it is outside.
# The Excel model builds its Limits sheet from this same table.
ALLOWED = {
    "growth": (Decimal("-0.10"), Decimal("0.25"), "Growth must be between −10% and 25% a year."),
    "debt_multiple": (Decimal(0), Decimal(7), "New debt must be between 0 and 7 times EBITDA."),
    "interest_rate": (Decimal(0), Decimal("0.20"), "The interest rate must be between 0% and 20%."),
    "required_return": (Decimal("0.05"), Decimal("0.40"), "The buyer's required return must be between 5% and 40%."),
    "hold_years": (3, 10, "The holding period must be between 3 and 10 years."),
    "exit_multiple": (Decimal(1), Decimal(20), "The sale multiple must be between 1 and 20 times EBITDA."),
    "exit_credit": (Decimal(0), Decimal(1), "The credit for leftover tax savings must be between 0% and 100%."),
    "old_basis_years": (1, rules.SECTION_197_YEARS, "Years left on the old equipment basis must be between 1 and 15."),
}
RATE_FIELDS = ("growth", "percent_acquired", "debt_multiple", "interest_rate", "required_return",
               "exit_multiple", "exit_credit")
LABELS = {
    "receipts": "Average yearly receipts", "ebitda": "EBITDA", "capex": "Equipment spending",
    "debt": "Debt repaid at closing", "payables": "Operating liabilities", "losses": "Carried-forward losses",
    "receivables": "Receivables", "inventory": "Inventory value", "inventory_basis": "Inventory tax basis",
    "equipment": "Equipment value", "equipment_basis": "Equipment tax basis",
    "equipment_cost": "Equipment original cost", "customer_intangibles": "Customer relationships and brand",
    "stock_basis": "Owners' tax basis in their shares", "walk_away": "Least the owners will accept",
    "hold_years": "Years until sale", "old_basis_years": "Years left on the old equipment basis",
}


def deal_from_raw(raw: dict) -> Deal:
    """Build a Deal from plain values (JSON from the site). Unknown keys are refused."""
    known = {f.name: f for f in fields(Deal)}
    clean = {}
    for key, value in raw.items():
        if key not in known:
            raise Unsupported(f"“{key}” is not an input of this model.", key)
        default = getattr(Deal, key)
        try:
            if isinstance(default, bool):
                if not isinstance(value, bool):
                    raise Unsupported(f"“{key}” must be yes or no.", key)
                clean[key] = value
            elif isinstance(default, Decimal):
                number = D(value)
                if not number.is_finite():
                    raise InvalidOperation
                clean[key] = number
            elif isinstance(default, int):
                if D(value) != int(D(value)):
                    raise Unsupported(f"{LABELS.get(key, key)} must be a whole number.", key)
                clean[key] = int(D(value))
            else:
                clean[key] = str(value)
        except (InvalidOperation, ValueError, TypeError) as error:
            if isinstance(error, Unsupported):
                raise
            raise Unsupported(f"{LABELS.get(key, key)} must be a number.", key) from None
    deal = replace(Deal(), **clean)
    check_deal(deal)
    return deal


def check_deal(deal: Deal) -> None:
    """Refuse anything outside scope. Nothing here is silently approximated."""
    def refuse(message, field=None):
        raise Unsupported(message, field)

    if deal.entity not in ("C", "S"):
        refuse("Only a C corporation or an S corporation is covered. Partnerships and LLCs are not.", "entity")
    if (deal.closing_year, deal.closing_month) != (2027, 1):
        refuse("Only a closing in January 2027 is covered. The yearly loss-limit rate changes every month "
               "and other rules change by year.", "closing_year")
    if deal.buyer_type != "corporation":
        refuse("Only a corporate buyer is covered. A partnership buyer cannot make the section 338(h)(10) "
               "election, and its owners would use the deductions at their own rates.", "buyer_type")
    if deal.percent_acquired != 1:
        refuse("Only a purchase of the whole company is covered. Rollover equity and partial purchases "
               "change the tax result for both sides.", "percent_acquired")
    for name in MONEY_FIELDS:
        if getattr(deal, name) < 0:
            refuse(f"{LABELS[name]} cannot be negative.", name)
    if deal.ebitda <= 0:
        refuse("EBITDA must be above zero. A company losing money is not covered.", "ebitda")
    if deal.ebitda > deal.receipts:
        refuse("EBITDA cannot be higher than average yearly receipts.", "ebitda")
    if deal.entity == "S" and deal.losses > 0:
        refuse("An S corporation has no carried-forward losses of its own (IRC §1371(b)). "
               "Set the losses to zero or choose a C corporation.", "losses")
    if deal.inventory < deal.inventory_basis:
        refuse("Inventory worth less than its tax basis is not covered. It would create a built-in loss.",
               "inventory_basis")
    if deal.equipment < deal.equipment_basis:
        refuse("Equipment worth less than its tax basis is not covered. It would create a built-in loss.",
               "equipment_basis")
    if deal.equipment_cost < deal.equipment_basis:
        refuse("Equipment cannot have a tax basis above its original cost.", "equipment_cost")
    for name, (lowest, highest, message) in ALLOWED.items():
        if not lowest <= getattr(deal, name) <= highest:
            refuse(message, name)


def check_price(deal: Deal, price: Decimal) -> None:
    """The price must make sense against the asset values and the new debt."""
    if price + deal.payables < deal.tangible_value:
        raise Unsupported("At this price the buyer would pay less than the receivables, inventory and "
                          "equipment are worth. The asset values and the price cannot both be right.", "price")
    if price <= deal.debt:
        raise Unsupported("At this price nothing is left for the owners after repaying the debt.", "price")
    if price <= deal.new_debt:
        raise Unsupported("At this price the new debt would cover the whole purchase. "
                          "Lower the debt or raise the price.", "price")


def blocked(deal: Deal, structure: str) -> dict | None:
    """Why a structure cannot be used, or None. 'law' means not allowed; 'scope' means not modeled."""
    if structure == ELECTION:
        if deal.entity == "C":
            return {"kind": "law", "rule": "h10", "text":
                    "Not allowed. This company is a C corporation owned directly by people. The election needs "
                    "an S corporation, or a company sold by a US corporation or corporate group that holds at least 80% of it."}
        if not deal.all_owners_sign:
            return {"kind": "law", "rule": "h10_filing", "text":
                    "Not allowed. Every shareholder must sign Form 8023, and one of them will not."}
    if structure in (ELECTION, ASSETS) and deal.entity == "S" and not deal.s_over_five_years:
        return {"kind": "scope", "rule": "big_tax", "text":
                "Not covered. The company has been an S corporation for less than five years, so it could owe "
                "corporate tax on older gains. This version does not calculate that tax."}
    return None
