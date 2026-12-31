"""The comparison itself.

Choice A ("zone"): put the whole gain into a qualified opportunity fund.
Choice B ("ordinary"): pay the tax now and invest what is left.

`simulate` walks both choices forward one year at a time. `close` then answers
"what is left after tax if everything is sold at the end of year n?".
Rule ids in comments refer to rules.py.
"""

from dataclasses import dataclass, field
from decimal import Decimal

from . import rules
from .inputs import Inputs
from .money import ONE, ZERO, cents, pct


@dataclass(frozen=True)
class Bill:
    """One tax charge, split by who collects it. Each part is rounded to the cent."""
    federal: Decimal = ZERO
    niit: Decimal = ZERO
    state: Decimal = ZERO

    @property
    def total(self) -> Decimal:
        return self.federal + self.niit + self.state

    def __add__(self, other: "Bill") -> "Bill":
        return Bill(self.federal + other.federal, self.niit + other.niit,
                    self.state + other.state)


def bill(base: Decimal, fed_rate: Decimal, niit: bool, state_rate: Decimal,
         state_base: Decimal | None = None) -> Bill:
    """Tax on one amount. The state base can differ from the federal base (M-STATE)."""
    if state_base is None:
        state_base = base
    return Bill(
        federal=cents(base * pct(fed_rate)),
        niit=cents(base * pct(rules.NIIT_RATE)) if niit else cents(ZERO),  # R-NIIT
        state=cents(state_base * pct(state_rate)),
    )


@dataclass
class Account:
    """The ordinary investment. Income is taxed each year and the rest reinvested."""
    value: Decimal = ZERO
    basis: Decimal = ZERO
    growth: Decimal = ZERO
    income: Decimal = ZERO
    fees: Decimal = ZERO
    income_tax: Bill = field(default_factory=Bill)

    def add(self, amount: Decimal) -> None:
        self.value += amount
        self.basis += amount

    def grow_one_year(self, x: Inputs) -> None:
        start = self.value
        growth = cents(start * pct(x.alt_growth))
        income = cents(start * pct(x.alt_income))
        fee = cents(start * pct(x.alt_fee))  # R-FEES: no deduction
        tax = bill(income, x.fed_alt_income, x.niit_investments, x.state_rate)
        self.value = start + growth + income - fee - tax.total
        self.basis += income - tax.total  # reinvested after-tax income
        self.growth += growth
        self.income += income
        self.fees += fee
        self.income_tax += tax

    def copy(self) -> "Account":
        return Account(self.value, self.basis, self.growth, self.income, self.fees,
                       self.income_tax)


@dataclass(frozen=True)
class Inclusion:
    """The postponed gain coming back into income (R-FIVE, R-LESSER, R-STEP10/30)."""
    fund_value: Decimal   # value on the inclusion date
    step_up: Decimal      # forgiven because the fund was held five years
    included: Decimal     # taxed now
    never_taxed: Decimal  # not taxed because the fund was worth less than the gain
    basis: Decimal        # federal basis afterwards
    tax: Bill


def include(x: Inputs, fund_value: Decimal, held_years: int) -> Inclusion:
    step_rate = rules.STEP_UP[x.fund_type] if held_years >= rules.DEFERRAL_YEARS else ZERO
    step = cents(x.gain * step_rate)
    # IRC 1400Z-2(b)(2)(A): lesser of gain or value, less basis. Basis is the
    # step-up only, because it starts at zero and the step-up counts first.
    included = max(ZERO, min(x.gain, fund_value) - step)
    tax = bill(included, x.fed_gain_later, x.niit_gain_later,
               x.state_rate if x.state_follows else ZERO)
    return Inclusion(fund_value, step, included, x.gain - step - included, step + included, tax)


@dataclass
class YearEnd:
    """Balances at the end of a year, before any sale and before any cash added that day."""
    year: int
    fund: Decimal
    side: Account
    ordinary: Account
    fund_growth: Decimal
    fund_income: Decimal
    fund_fees: Decimal
    fund_income_tax: Bill


@dataclass
class Path:
    inputs: Inputs
    tax_now: Bill             # choice B: tax on the gain today
    state_now: Decimal        # choice A: state tax today if the state does not follow
    upfront_fee: Decimal
    years: list[YearEnd]      # index = year
    inclusion: Inclusion | None  # at year five, when the fund is still held


def simulate(x: Inputs, last_year: int) -> Path:
    tax_now = bill(x.gain, x.fed_gain_now, x.niit_gain_now, x.state_rate)
    state_now = ZERO if x.state_follows else tax_now.state
    upfront = cents(x.gain * pct(x.zone_upfront_fee))  # M-UPFRONT

    fund = x.gain - upfront
    side = Account()
    ordinary = Account()
    # M-SAMECASH: the state tax the zone investor pays from other money today is
    # also available to the ordinary investor.
    ordinary.add(x.gain - tax_now.total + state_now)

    f_growth = f_income = f_fees = ZERO
    f_tax = Bill()
    out = [YearEnd(0, fund, side.copy(), ordinary.copy(), ZERO, ZERO, ZERO, Bill())]
    inclusion = None

    for year in range(1, last_year + 1):
        growth = cents(fund * pct(x.zone_growth))
        income = cents(fund * pct(x.zone_income))
        fee = cents(fund * pct(x.zone_fee))
        tax = bill(income, x.fed_zone_income, x.niit_investments, x.state_rate)
        fund += growth - fee          # M-INCOME: income is paid out, not kept in the fund
        side.grow_one_year(x)
        side.add(income - tax.total)  # after-tax fund income, invested at year-end
        ordinary.grow_one_year(x)
        f_growth += growth
        f_income += income
        f_fees += fee
        f_tax += tax
        out.append(YearEnd(year, fund, side.copy(), ordinary.copy(), f_growth, f_income, f_fees,
                           f_tax))
        if year == rules.DEFERRAL_YEARS and last_year > year:
            inclusion = include(x, fund, year)
            ordinary.add(inclusion.tax.total)  # M-SAMECASH

    return Path(x, tax_now, state_now, upfront, out, inclusion)


@dataclass(frozen=True)
class Side:
    """The result for one choice after a full sale."""
    before_tax: Decimal   # everything owned on the sale date
    sale_tax: Bill        # all tax triggered by the sale
    after_tax: Decimal
    keep: Decimal         # after_tax less the extra cash put in


@dataclass(frozen=True)
class Result:
    years: int
    zone: Side
    ordinary: Side
    inclusion: Inclusion
    inclusion_at_sale: bool
    held_basis: Decimal        # federal basis before any ten-year election
    fees_off_basis: Decimal    # yearly fees that lowered federal basis
    exit_basis: Decimal        # federal basis in the fund used at the sale
    exit_gain: Decimal         # federal gain on the fund at the sale
    state_basis: Decimal       # state basis in the fund used at the sale
    state_fees_off_basis: Decimal  # yearly fees that lowered it, if the state does not follow
    exit_gain_state: Decimal   # state gain on the fund at the sale
    excluded_growth: Decimal   # federal gain never taxed because of the ten-year rule
    fund_exit_tax: Bill
    side_gain: Decimal
    side_exit_tax: Bill
    ordinary_gain: Decimal
    ordinary_exit_tax: Bill
    fund_loss: Decimal
    extra_now: Decimal
    extra_year5: Decimal
    zone_return: Decimal | None
    ordinary_return: Decimal | None

    @property
    def gap(self) -> Decimal:
        """Positive when the zone choice leaves more."""
        return self.zone.keep - self.ordinary.keep


def close(path: Path, n: int, with_returns: bool = False) -> Result:
    """Sell everything at the end of year n."""
    x = path.inputs
    end = path.years[n]
    value = end.fund

    at_sale = n <= rules.DEFERRAL_YEARS
    inc = include(x, value, n) if at_sale else path.inclusion
    if inc is None:
        raise ValueError("simulate() must run past the sale year")

    # Federal basis at the sale. R-FEEBASIS: yearly fees lower it, but not below
    # zero. It is zero until the postponed gain is taxed, so only fees charged
    # after year five count, and earlier ones are not carried over (M-PARTNER).
    fees_since = ZERO if at_sale else end.fund_fees - path.years[rules.DEFERRAL_YEARS].fund_fees
    basis = max(ZERO, inc.basis - fees_since)
    if n >= rules.EXCLUSION_YEARS:
        # R-TEN: basis becomes the value on the sale date.
        # R-THIRTY: from the 30-year date on, it is the value on that date.
        cap = path.years[min(n, rules.EXCLUSION_CAP_YEARS)].fund
        # The election is the investor's choice, so it is used only when it helps.
        exit_basis = max(basis, cap)
    else:
        exit_basis = basis
    exit_gain = max(ZERO, value - exit_basis)
    fund_loss = max(ZERO, basis - value)
    excluded = max(ZERO, value - basis) - exit_gain

    # M-STATE: a state that does not follow taxed the gain at the start, so its
    # basis starts at the full amount invested. Yearly fees lower it from year one.
    if x.state_follows:
        state_basis, state_fees, state_gain = exit_basis, ZERO, exit_gain
    else:
        state_basis = max(ZERO, x.gain - end.fund_fees)
        state_fees = x.gain - state_basis
        state_gain = max(ZERO, value - state_basis)
    fund_exit = bill(exit_gain, x.fed_exit, x.niit_investments, x.state_rate, state_gain)

    side_gain = max(ZERO, end.side.value - end.side.basis)
    side_exit = bill(side_gain, x.fed_exit, x.niit_investments, x.state_rate)
    ord_gain = max(ZERO, end.ordinary.value - end.ordinary.basis)
    ord_exit = bill(ord_gain, x.fed_exit, x.niit_investments, x.state_rate)

    extra_now = path.state_now
    extra5 = ZERO if at_sale else inc.tax.total
    extra = extra_now + extra5

    zone_before = value + end.side.value
    zone_tax = fund_exit + side_exit + (inc.tax if at_sale else Bill())
    zone_after = zone_before - zone_tax.total
    ord_after = end.ordinary.value - ord_exit.total

    returns: tuple = (None, None)
    if with_returns:
        paid = [(0, x.gain + extra_now)]
        if extra5:
            paid.append((rules.DEFERRAL_YEARS, extra5))
        returns = (annual_return(paid, n, zone_after), annual_return(paid, n, ord_after))

    return Result(
        years=n,
        zone=Side(zone_before, zone_tax, zone_after, zone_after - extra),
        ordinary=Side(end.ordinary.value, ord_exit, ord_after, ord_after - extra),
        inclusion=inc, inclusion_at_sale=at_sale,
        held_basis=basis, fees_off_basis=inc.basis - basis,
        exit_basis=exit_basis, exit_gain=exit_gain,
        state_basis=state_basis, state_fees_off_basis=state_fees, exit_gain_state=state_gain,
        excluded_growth=excluded, fund_exit_tax=fund_exit,
        side_gain=side_gain, side_exit_tax=side_exit,
        ordinary_gain=ord_gain, ordinary_exit_tax=ord_exit,
        fund_loss=fund_loss, extra_now=extra_now, extra_year5=extra5,
        zone_return=returns[0], ordinary_return=returns[1],
    )


def evaluate(x: Inputs, with_returns: bool = False) -> tuple[Path, Result]:
    # One extra year past year five keeps the inclusion available when needed.
    path = simulate(x, max(x.years, rules.DEFERRAL_YEARS + 1))
    return path, close(path, x.years, with_returns)


def annual_return(paid: list[tuple[int, Decimal]], n: int, final: Decimal) -> Decimal | None:
    """Yearly return that turns the cash paid in into the final amount, in percent.

    Solved by bisection. The value of the payments at year n rises with the
    rate, so there is one answer.
    """
    if final <= 0:
        return None

    def grown(rate: Decimal) -> Decimal:
        return sum((cash * (ONE + rate) ** (n - year) for year, cash in paid), ZERO)

    low, high = Decimal("-0.99"), Decimal("1")
    if grown(low) > final or grown(high) < final:
        return None
    for _ in range(60):
        mid = (low + high) / 2
        if grown(mid) < final:
            low = mid
        else:
            high = mid
    return (low + high) / 2 * 100
