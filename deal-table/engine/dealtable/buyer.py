"""What the buyer earns, including the tax savings that come with each structure.

The tax bill is worked out twice for each of 15 years: once with the deductions and losses that come
with the purchase, and once without them. The difference is the tax saving. That keeps the interest
limit, the loss limits and the order of deductions inside the comparison.
"""

from dataclasses import dataclass, field
from decimal import Decimal

from . import rules
from .allocation import Allocation, allocate
from .model import SHARES, Deal
from .money import ZERO, cents, dollars_down

YEARS = rules.SECTION_197_YEARS
ONE = Decimal(1)


@dataclass(frozen=True)
class Year:
    year: int
    ebitda: Decimal
    capex: Decimal
    working_capital: Decimal
    interest: Decimal
    # Interest limit
    adjusted_income: Decimal
    interest_cap: Decimal | None        # None when the small business exception applies
    interest_allowed: Decimal
    interest_carried: Decimal
    # Deductions that come with the purchase
    inventory_step_up: Decimal
    equipment_deduction: Decimal
    amortization: Decimal
    # Losses
    income_before_losses: Decimal
    built_in_gain: Decimal
    loss_limit: Decimal                 # yearly limit plus unused limit carried in
    acquired_losses_used: Decimal
    acquired_losses_left: Decimal
    new_losses_used: Decimal
    new_losses_left: Decimal
    taxable_income: Decimal
    tax: Decimal
    # The same year without the purchase's deductions and losses
    plain_tax: Decimal
    saving: Decimal
    # Cash
    cash_to_buyer: Decimal
    factor: Decimal
    pv_plain_cash: Decimal
    pv_saving: Decimal                  # after the exit credit for years past the sale


@dataclass(frozen=True)
class BuyerResult:
    structure: str
    price: Decimal
    new_debt: Decimal
    equity: Decimal
    allocation: Allocation | None
    base_loss_limit: Decimal
    loss_value: Decimal
    net_built_in_gain: Decimal
    counts_built_in_gain: bool
    interest_limited: bool
    years: tuple[Year, ...]
    sale_value: Decimal
    leftover_saving_value: Decimal      # value at the sale date of savings after it, after the credit
    pv_plain: Decimal                   # today's value of the deal's cash without the purchase's deductions
    pv_savings: Decimal
    npv: Decimal
    cash_flows: tuple[Decimal, ...] = field(default=())
    irr: Decimal | None = None
    multiple: Decimal | None = None


def loss_limit_terms(deal: Deal, price: Decimal) -> tuple[Decimal, Decimal, Decimal, bool]:
    """(value counted, base yearly limit, net built-in gain, whether it counts)."""
    # IRC 382(e)(1): value of the shares just before the change, which is the price less old debt.
    # IRC 382(e)(2): reduced by new debt whose cash went to the old owners and which the company
    # must repay (S. Rep. 100-445 at 45, quoted in IRS advice 200140049).
    paid_out_with_debt = max(deal.new_debt - deal.debt, ZERO)
    value = max(price - deal.debt - paid_out_with_debt, ZERO)
    base = cents(value * rules.LONG_TERM_TAX_EXEMPT_RATE)               # IRC 382(b)(1), (f)
    # IRC 382(h)(3): market value of the assets less their basis, if above the threshold.
    amount = price + deal.payables
    net_gain = amount - deal.asset_basis
    threshold = min(cents(rules.NUBIG_THRESHOLD_SHARE * amount), rules.NUBIG_THRESHOLD_DOLLARS)
    return value, base, net_gain, net_gain > threshold


def _built_in_gain(deal: Deal, split: Allocation, year: int, old_depreciation: Decimal) -> Decimal:
    """Built-in gain counted in a year under the section 338 approach.

    Notice 2003-65, part IV.B.2: the deduction a new basis would have given, less the actual one.
    Notice 2018-30: the hypothetical deduction ignores bonus depreciation."""
    if year > rules.RECOGNITION_YEARS:
        return ZERO
    equipment = max(cents(split.equipment * rules.MACRS_7_YEAR[year - 1]) - old_depreciation, ZERO)
    intangibles = cents(split.intangibles / rules.SECTION_197_YEARS)    # basis today is zero
    inventory = split.inventory - deal.inventory_basis if year == 1 else ZERO   # sold in year 1
    return equipment + intangibles + inventory


def _tax_after_losses(income, new_losses, acquired_available):
    """(acquired used, new used, taxable income). Oldest losses go first, within the 80% cap."""
    if income <= 0:
        return ZERO, ZERO, ZERO
    cap = cents(rules.NOL_INCOME_CAP * income)                          # IRC 172(a)(2)(B)
    acquired = min(acquired_available, cap)
    new = min(new_losses, cap - acquired)
    return acquired, new, income - acquired - new


def project(deal: Deal, structure: str, price: Decimal, with_return: bool = True) -> BuyerResult:
    new_basis = structure != SHARES
    split = allocate(deal, price)
    interest = cents(deal.new_debt * deal.interest_rate)
    # IRC 163(j)(3) and 448(c): exempt when average receipts are at or below the threshold.
    limited = deal.receipts > rules.SMALL_BUSINESS_RECEIPTS
    value, base_limit, net_gain, counts = loss_limit_terms(deal, price)
    counts = counts and deal.built_in_gain_method

    r = deal.required_return
    growth_before = ONE
    old_basis_left = deal.equipment_basis
    interest_carried = ZERO
    acquired_left = deal.losses if not new_basis else ZERO              # losses stay with the seller's company
    new_left = plain_left = ZERO
    unused_limit = ZERO
    gain_counted = ZERO
    years = []

    for t in range(1, YEARS + 1):
        growth = (ONE + deal.growth) ** t
        ebitda = cents(deal.ebitda * growth)
        capex = cents(deal.capex * growth)          # deducted in full, IRC 168(k)(1)(A)
        working_capital = cents(deal.working_capital * growth) - cents(deal.working_capital * growth_before)
        growth_before = growth

        # Deductions that come with the purchase
        step_up = split.inventory - deal.inventory_basis if new_basis and t == 1 else ZERO
        if new_basis:
            equipment = split.equipment if t == 1 else ZERO             # IRC 168(k)(1)(A), (2)(E)
            # IRC 197(a). The last year takes the rounding, so the 15 years add up to the cost.
            amortization = cents(split.intangibles / rules.SECTION_197_YEARS)
            if t == rules.SECTION_197_YEARS:
                amortization = split.intangibles - amortization * (rules.SECTION_197_YEARS - 1)
        else:
            planned = cents(deal.equipment_basis / deal.old_basis_years)
            equipment = min(planned, old_basis_left) if t < deal.old_basis_years else old_basis_left
            old_basis_left -= equipment
            amortization = ZERO

        # Interest limit, IRC 163(j)(1), (2), (8): income before interest, losses, depreciation and
        # amortization. The inventory step-up is cost of goods sold, so it does lower this income.
        def interest_allowed_on(adjusted, carried):
            available = interest + carried
            if not limited:
                return None, available
            cap = cents(rules.INTEREST_LIMIT_RATE * max(adjusted, ZERO))
            return cap, min(available, cap)

        adjusted = ebitda - step_up
        cap, allowed = interest_allowed_on(adjusted, interest_carried)
        interest_carried = interest_carried + interest - allowed

        income = ebitda - capex - step_up - equipment - amortization - allowed

        # Yearly limit on acquired losses, IRC 382(b), with built-in gain, IRC 382(h)(1)(A)
        built_in = ZERO
        if counts and not new_basis and acquired_left > 0:
            built_in = min(_built_in_gain(deal, split, t, equipment), net_gain - gain_counted)
            gain_counted += built_in
        limit = base_limit + built_in + unused_limit if not new_basis and deal.losses > 0 else ZERO
        acquired_used, new_used, taxable = _tax_after_losses(income, new_left, min(acquired_left, limit))
        unused_limit = limit - acquired_used                            # IRC 382(b)(2)
        acquired_left -= acquired_used
        new_left = new_left - new_used + max(-income, ZERO)
        tax = cents(taxable * rules.CORPORATE_RATE)                     # IRC 11(b)

        # The same year without the purchase's deductions and losses
        if t == 1:
            plain_carried = ZERO
        _, plain_allowed = interest_allowed_on(ebitda, plain_carried)
        plain_carried = plain_carried + interest - plain_allowed
        plain_income = ebitda - capex - plain_allowed
        _, plain_used, plain_taxable = _tax_after_losses(plain_income, plain_left, ZERO)
        plain_left = plain_left - plain_used + max(-plain_income, ZERO)
        plain_tax = cents(plain_taxable * rules.CORPORATE_RATE)
        saving = plain_tax - tax

        cash = ebitda - capex - working_capital - interest - tax if t <= deal.hold_years else ZERO
        factor = ONE / (ONE + r) ** t
        plain_cash = ebitda - capex - working_capital - interest - plain_tax if t <= deal.hold_years else ZERO
        weight = ONE if t <= deal.hold_years else deal.exit_credit
        years.append(Year(
            t, ebitda, capex, working_capital, interest, adjusted, cap, allowed, interest_carried,
            step_up, equipment, amortization, income, built_in, limit, acquired_used, acquired_left,
            new_used, new_left, taxable, tax, plain_tax, saving, cash, factor,
            pv_plain_cash=cents(plain_cash * factor), pv_saving=cents(saving * weight * factor),
        ))

    sale_value = cents(years[deal.hold_years - 1].ebitda * deal.exit_multiple)
    exit_factor = ONE / (ONE + r) ** deal.hold_years
    leftover = cents(sum((y.saving * deal.exit_credit * y.factor for y in years[deal.hold_years:]), ZERO)
                     / exit_factor)
    pv_plain = sum((y.pv_plain_cash for y in years), ZERO) + cents((sale_value - deal.new_debt) * exit_factor)
    pv_savings = sum((y.pv_saving for y in years), ZERO)
    equity = price - deal.new_debt
    npv = pv_plain + pv_savings - equity

    flows, irr, multiple = (), None, None
    if with_return:
        flows = [-equity] + [y.cash_to_buyer for y in years[:deal.hold_years]]
        flows[-1] += sale_value - deal.new_debt + leftover
        flows = tuple(flows)
        irr = internal_rate(flows)
        paid_in = -sum((f for f in flows if f < 0), ZERO)
        multiple = sum((f for f in flows if f > 0), ZERO) / paid_in if paid_in else None
    return BuyerResult(
        structure, price, deal.new_debt, equity, split if new_basis else None, base_limit, value,
        net_gain, counts, limited, tuple(years), sale_value, leftover, pv_plain, pv_savings, npv,
        flows, irr, multiple,
    )


def internal_rate(flows: tuple[Decimal, ...]) -> Decimal | None:
    """The yearly return that makes today's value zero, by halving, to a millionth of a percent."""
    def value(rate):
        total, base, power = ZERO, ONE + rate, ONE
        for flow in flows:
            total += flow / power
            power *= base
        return total
    low, high = Decimal("-0.99"), Decimal("10")
    if value(low) < 0 or value(high) > 0:
        return None
    while high - low > Decimal("0.00000001"):
        middle = (low + high) / 2
        if value(middle) >= 0:
            low = middle
        else:
            high = middle
    return (low + high) / 2


def highest_price(deal: Deal, structure: str) -> Decimal | None:
    """Highest whole-dollar price at which the buyer still earns the required return.

    At that price, equity equals today's value of everything the buyer receives. Paying more adds a
    little tax saving but much more cost, so repeating price = debt + value settles quickly."""
    floor = max(deal.tangible_value - deal.payables, deal.new_debt, deal.debt) + 1
    price = max(floor, cents(deal.ebitda * deal.exit_multiple))
    for _ in range(60):
        result = project(deal, structure, price, with_return=False)
        following = deal.new_debt + result.pv_plain + result.pv_savings
        if following < floor:
            return None                     # no price in range gives the required return
        if abs(following - price) <= Decimal("0.02"):
            price = following
            break
        price = following
    price = dollars_down(price)
    while project(deal, structure, price, with_return=False).npv < 0:
        price -= 1
    return price
