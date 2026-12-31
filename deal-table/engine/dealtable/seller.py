"""What the owners keep after every layer of tax."""

from dataclasses import dataclass
from decimal import Decimal

from . import rules
from .allocation import Allocation, allocate
from .model import ASSETS, ELECTION, SHARES, Deal
from .money import ZERO, cents, dollars_up


@dataclass(frozen=True)
class SellerResult:
    structure: str
    price: Decimal
    debt_repaid: Decimal
    # Gain inside the company, by character
    inventory_gain: Decimal
    recapture: Decimal
    equipment_1231: Decimal
    intangible_gain: Decimal
    # Company-level tax
    losses_used: Decimal
    corporate_taxable: Decimal
    corporate_tax: Decimal
    # Cash that reaches the owners, and their tax
    paid_to_owners: Decimal
    ordinary_income: Decimal
    capital_gain: Decimal       # may be negative; a net capital loss gets no value
    ordinary_rate: Decimal
    capital_rate: Decimal
    ordinary_tax: Decimal
    capital_tax: Decimal
    net: Decimal

    @property
    def asset_gain(self) -> Decimal:
        return self.inventory_gain + self.recapture + self.equipment_1231 + self.intangible_gain

    @property
    def total_tax(self) -> Decimal:
        return self.corporate_tax + self.ordinary_tax + self.capital_tax


def owner_rates(deal: Deal) -> tuple[Decimal, Decimal]:
    """(ordinary, capital) rates for the owners."""
    # IRC 1411: always applies to C corporation shares held for investment. For an S corporation it
    # applies only when the owner is passive (IRC 1411(c)(2)(A), (c)(4)).
    extra = ZERO if deal.entity == "S" and deal.owners_active else rules.NET_INVESTMENT_INCOME_RATE
    ordinary = rules.ORDINARY_RATE
    if deal.qbi:                                    # IRC 199A(a): 37% x (1 - 20%)
        ordinary = ordinary * (1 - rules.QBI_DEDUCTION)
    return ordinary + extra, rules.CAPITAL_GAIN_RATE + extra


def asset_gains(deal: Deal, split: Allocation) -> tuple[Decimal, Decimal, Decimal, Decimal]:
    """(inventory gain, recapture, section 1231 gain, intangible gain)."""
    inventory_gain = split.inventory - deal.inventory_basis
    equipment_gain = split.equipment - deal.equipment_basis
    # IRC 1245(a)(1): ordinary up to the lower of recomputed basis (original cost) or amount realized.
    recapture = min(split.equipment, deal.equipment_cost) - deal.equipment_basis
    return inventory_gain, recapture, equipment_gain - recapture, split.intangibles


def sell(deal: Deal, structure: str, price: Decimal) -> SellerResult:
    ordinary_rate, capital_rate = owner_rates(deal)
    proceeds = price - deal.debt
    none = (ZERO, ZERO, ZERO, ZERO)

    if structure == SHARES:
        # IRC 1001(a), 1221(a): one gain, on the shares.
        gains, used, taxable, corporate_tax = none, ZERO, ZERO, ZERO
        paid = proceeds
        ordinary, capital = ZERO, paid - deal.stock_basis

    elif deal.entity == "C" and structure == ASSETS:
        # First layer: the corporation is taxed on every asset at one rate, IRC 11(b).
        gains = asset_gains(deal, allocate(deal, price))
        gain = sum(gains)
        # IRC 172(a)(2)(B): losses after 2017 offset at most 80% of taxable income. The company's
        # losses are its own here, so section 382 does not apply; what is left dies with it.
        used = min(deal.losses, cents(rules.NOL_INCOME_CAP * max(gain, ZERO)))
        taxable = max(gain, ZERO) - used
        corporate_tax = cents(taxable * rules.CORPORATE_RATE)
        # Second layer: liquidation is a sale of the shares, IRC 331(a).
        paid = proceeds - corporate_tax
        ordinary, capital = ZERO, paid - deal.stock_basis

    elif deal.entity == "S" and structure in (ASSETS, ELECTION):
        # No company-level tax, IRC 1363(a). Gain passes through with its character, IRC 1366(b).
        # With the election the company is treated as having sold its assets and liquidated,
        # Treas. Reg. 1.338(h)(10)-1(d)(3) to (5), so both structures give the same federal result.
        gains = asset_gains(deal, allocate(deal, price))
        used, taxable, corporate_tax = ZERO, ZERO, ZERO
        paid = proceeds
        ordinary = gains[0] + gains[1]
        # Capital gain from the assets, plus gain or loss on the liquidation after the owners' basis
        # rises by the gain passed through (IRC 1367(a)(1), 331(a)). The two net to this:
        capital = paid - deal.stock_basis - ordinary
    else:
        raise ValueError("structure is not available for this company")

    ordinary_tax = cents(ordinary * ordinary_rate)
    capital_tax = cents(max(capital, ZERO) * capital_rate)      # IRC 1211(b): losses get no value
    return SellerResult(
        structure, price, deal.debt, *gains, used, taxable, corporate_tax, paid,
        ordinary, capital, ordinary_rate, capital_rate, ordinary_tax, capital_tax,
        net=paid - ordinary_tax - capital_tax,
    )


def price_for_net(deal: Deal, structure: str, target: Decimal) -> Decimal:
    """Lowest whole-dollar price that leaves the owners at least `target` after tax.

    Net cash always rises with price, because every rate is below 100%, so halving finds it."""
    low = dollars_up(max(deal.tangible_value - deal.payables, deal.debt, ZERO))
    if sell(deal, structure, low).net >= target:
        return low
    high = low + 1
    step = Decimal("1000000")
    while sell(deal, structure, high).net < target:
        high += step
        step *= 2
    while high - low > 1:
        middle = dollars_up((low + high) / 2)
        if middle == high:
            middle = high - 1
        if sell(deal, structure, middle).net >= target:
            high = middle
        else:
            low = middle
    return high
