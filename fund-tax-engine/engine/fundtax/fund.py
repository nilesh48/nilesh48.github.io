"""Runs the fund year by year: cash, waterfall, target capital and allocations."""

from dataclasses import dataclass, field, replace
from decimal import Decimal

from .allocation import allocate
from .errors import InputError, Unsupported
from .money import ZERO, dollars, fmt, split
from .scenario import GP, LPS, NAMES, held_more_than
from .waterfall import Tiers, Waterfall

# The general partner's two economic interests are tracked apart (Treas. Reg. 1.1061-3(c)(3)(ii)(B))
# and combined into one capital account and one K-1 (Treas. Reg. 1.704-1(b)(2)(iv)(b)).
GP_CAPITAL, GP_CARRY = "gp_capital", "gp_carry"
INTERESTS = LPS + (GP_CAPITAL, GP_CARRY)


@dataclass
class Item:
    """One class of income or deduction for one year, before it is shared."""

    key: str
    kind: str  # interest, dividend, business, gain_over_3, gain_1_to_3, expense, fee
    label: str
    amount: Decimal
    shares: list = field(default_factory=list)


@dataclass
class Year:
    year: int
    calls: dict            # what the money was called for
    contributions: list    # per interest
    fee_shares: list       # per interest
    cash: dict             # sources and uses of cash
    distribution: Decimal
    gp_capital_distribution: Decimal
    tiers: Tiers
    preferred_earned: Decimal
    before: Waterfall      # after calls and the year's preferred return, before distributing
    after: Waterfall
    distributions: list    # per interest
    book: dict             # year-end book value of each asset
    nav: Decimal
    hypothetical: Tiers
    beginning: list        # capital per interest
    targets: list
    needs: list            # net amount to allocate per interest
    exact_needs: list      # the same before rounding, with the management fee added back
    items: list            # Item objects with shares filled in
    method: str
    income_shares: list
    deduction_shares: list
    ending: list

    def item(self, key):
        return next((i for i in self.items if i.key == key), None)

    def total(self, *kinds, interest=None):
        """Sum of items of the given kinds, for the fund or for one interest."""
        picked = [i for i in self.items if i.kind in kinds]
        if interest is None:
            return sum((i.amount for i in picked), ZERO)
        return sum((i.shares[interest] for i in picked), ZERO)


def by_partner(values):
    """Combine the six interests into five partners."""
    return dict(zip(LPS, values[:4])) | {GP: values[4] + values[5]}


def run(s):
    """Return a list of Year results for the scenario, or raise a clear refusal."""
    lp_weights = s.lp_commitments
    lp_total, gp_commitment = sum(lp_weights, ZERO), s.commitments[GP]
    base = list(s.lp_commitments) + [gp_commitment, ZERO]

    def share_all(amount):
        """Divide an amount shared by commitment: first LPs and GP, then among the LPs."""
        lps, gp = split(amount, [lp_total, gp_commitment])
        return split(lps, lp_weights) + [gp, ZERO], lps, gp

    def share_exactly(amount):
        """The same division with no rounding."""
        everyone = lp_total + gp_commitment
        return amount * lp_total / everyone, amount * gp_commitment / everyone

    def among_lps(amount):
        return [amount * w / lp_total for w in lp_weights]

    wf = Waterfall(s.preferred_return, s.carry, s.catch_up)
    exact_wf = replace(wf, whole=False)
    capital, exact_capital = [ZERO] * 6, [ZERO] * 6
    contributed = [ZERO] * 6
    book = {}
    cash_balance = ZERO
    results = []

    for year in s.years:
        # ---- January 1: capital calls and purchases (T2, T4, T5) ----
        bought = [i for i in s.investments if i.buy_year == year]
        cost = sum((i.cost for i in bought), ZERO)
        reserve = s.reserve if year == s.first_year else ZERO
        fee = dollars(s.management_fee * lp_total)
        shared, lp_shared, _ = share_all(cost + reserve + s.fund_expenses)
        fee_shares = split(fee, lp_weights) + [ZERO, ZERO]
        contributions = [a + b for a, b in zip(shared, fee_shares)]
        contributed = [a + b for a, b in zip(contributed, contributions)]
        for partner, paid in by_partner(contributed).items():
            if paid > s.commitments[partner]:
                raise InputError(f"By {year} the fund would have called {fmt(paid)} from the {NAMES[partner]}, more than its "
                                 f"{fmt(s.commitments[partner])} commitment. Lower the fee or the cost of an investment, "
                                 "or raise the commitment.", "over_commitment")
        wf = wf.call(lp_shared + fee)
        exact_lp_call, exact_gp_call = share_exactly(cost + reserve + s.fund_expenses)
        exact_wf = exact_wf.call(exact_lp_call + fee)
        for i in bought:
            book[i.id] = i.cost

        # ---- during the year: income and expenses ----
        interest = dollars(s.reserve * s.bank_interest_rate)
        items = [Item("interest", "interest", "Bank interest", interest)]
        received = interest
        sale_proceeds = ZERO
        for i in s.investments:
            if not i.held_in(year):
                continue
            if i.kind == "operating":
                paid = dollars(i.business_income * i.cash_paid_share)
                items.append(Item(f"business:{i.id}", "business", f"{i.name} business income", i.business_income))
                # RULE 705: basis rises with income and falls with cash received (IRC 705(a)).
                book[i.id] += i.business_income - paid
                received += paid
                continue
            if i.dividend_in(year):
                items.append(Item(f"dividend:{i.id}", "dividend", f"{i.name} dividends", i.dividend_in(year)))
                received += i.dividend_in(year)
            if i.sale_year == year:
                # RULE 1222 and RULE holding: split long-term gain by holding period, never net it.
                kind = "gain_over_3" if held_more_than(i.bought, i.sold, 3) else "gain_1_to_3"
                items.append(Item(f"gain:{i.id}", kind, f"{i.name} gain", i.sale_price - i.cost))
                sale_proceeds += i.sale_price
                del book[i.id]
        if s.fund_expenses:
            items.append(Item("expense", "expense", "Fund expenses", -s.fund_expenses))

        # ---- December 31: preferred return, then distribute all cash above the reserve (T6) ----
        wf, earned = wf.accrue()
        opening_cash = cash_balance
        available = opening_cash + reserve + received + sale_proceeds
        distribution = max(ZERO, available - s.reserve)
        cash_balance = available - distribution
        before = wf
        lp_cash, gp_cash = split(distribution, [lp_total, gp_commitment])
        wf, tiers = before.distribute(lp_cash)
        distributions = split(tiers.lp, lp_weights) + [gp_cash, tiers.carry]

        exact_lp_cash, exact_gp_cash = share_exactly(distribution)
        exact_wf, exact_tiers = exact_wf.accrue()[0].distribute(exact_lp_cash)

        # ---- target capital: sell everything at book value and liquidate (T7, RULE 704b-liq) ----
        nav = cash_balance + sum(book.values(), ZERO)
        lp_nav, gp_nav = split(nav, [lp_total, gp_commitment])
        liquidated, hypothetical = wf.distribute(lp_nav)
        targets = split(hypothetical.lp, lp_weights) + [gp_nav, hypothetical.carry]
        exact_lp_nav, exact_gp_nav = share_exactly(nav)
        exact_hypothetical = exact_wf.distribute(exact_lp_nav)[1]
        exact_targets = among_lps(exact_hypothetical.lp) + [exact_gp_nav, exact_hypothetical.carry]

        lp_profit = wf.lp_paid + wf.carry_paid + lp_nav - wf.contributed
        overpaid = wf.carry_paid > max(ZERO, dollars(s.carry * lp_profit)) + 1
        short = wf.carry_paid > 0 and liquidated.unreturned + liquidated.unpaid_preferred > 0
        if overpaid or short:
            raise Unsupported("clawback", f"At the end of {year} the general partner has already received "
                              f"{fmt(wf.carry_paid)} of carried interest, more than the fund's results to date support. A "
                              "real agreement would require part of it back (a clawback). Version 1 does not model that.",
                              "T6")

        # ---- allocate the year's items to reach the targets ----
        # The management fee is allocated on its own (T4), so it is added back to the needs first.
        beginning = capital
        posted = [t - (b + c - d) + f for t, b, c, d, f in
                  zip(targets, beginning, contributions, distributions, fee_shares)]
        exact_paid_in = among_lps(exact_lp_call) + [exact_gp_call, ZERO]  # leaves out the fee, so nothing to add back
        exact_paid_out = among_lps(exact_tiers.lp) + [exact_gp_cash, exact_tiers.carry]
        exact = [t - (b + c - d) for t, b, c, d in zip(exact_targets, exact_capital, exact_paid_in, exact_paid_out)]
        exact_capital = exact_targets
        items = [i for i in items if i.amount]
        table, before_fee, method, inc, ded = allocate([(i.key, i.amount) for i in items], exact, posted, base,
                                                     INTERESTS.index(GP_CAPITAL))
        # Rounding can leave a dollar or two with an interest that shares no item. Move it with the target.
        targets = [t + new - old for t, new, old in zip(targets, before_fee, posted)]
        needs = [n - f for n, f in zip(before_fee, fee_shares)]
        for i in items:
            i.shares = table[i.key]
        if fee:
            items.append(Item("fee", "fee", "Management fee", -fee, [-f for f in fee_shares]))
        # RULE 704b-cap: roll the capital accounts from the items actually allocated.
        ending = [b + c - d + sum((i.shares[k] for i in items), ZERO)
                  for k, (b, c, d) in enumerate(zip(beginning, contributions, distributions))]
        capital = ending

        results.append(Year(
            year=year,
            calls={"investments": cost, "reserve": reserve, "expenses": s.fund_expenses, "fee": fee},
            contributions=contributions, fee_shares=fee_shares,
            cash={"opening": opening_cash, "received": received, "sales": sale_proceeds, "closing": cash_balance},
            distribution=distribution, gp_capital_distribution=gp_cash, tiers=tiers, preferred_earned=earned,
            before=before, after=wf, distributions=distributions, book=dict(book), nav=nav, hypothetical=hypothetical,
            beginning=beginning, targets=targets, needs=needs, exact_needs=exact, items=items, method=method,
            income_shares=list(inc), deduction_shares=list(ded), ending=ending))
    return results
