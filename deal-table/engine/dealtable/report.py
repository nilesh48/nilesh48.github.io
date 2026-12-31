"""Turns engine results into what the site shows: numbers, the steps behind them, and the checks."""

import json
from decimal import ROUND_CEILING, ROUND_FLOOR, Decimal

from . import rules
from .buyer import BuyerResult
from .model import (ASSETS, ELECTION, SHARES, STRUCTURE_NAMES, STRUCTURES, Deal, Unsupported, blocked,
                    deal_from_raw)
from .money import ZERO, D, cents, pct, short, show
from .negotiate import Outcome, Range, outcomes, ranges, ways_to_close
from .seller import SellerResult

# The largest gap that rounding each step to the cent can create across 15 years of discounting.
ROUNDING_ROOM = Decimal("0.50")


def step(label, value, how, rule="assumption", kind="money", strong=False):
    return {"label": label, "value": value, "how": how, "rule": rule, "kind": kind, "strong": strong}


def seller_steps(deal: Deal, s: SellerResult) -> list[dict]:
    steps = [step("Headline price", s.price, "The price on the table, before debt and tax.")]
    realized = s.price + deal.payables
    capital_rule = "niit" if s.capital_rate != rules.CAPITAL_GAIN_RATE else "capital_gain"
    rate_note = " (20% plus the 3.8% net investment income tax)" if capital_rule == "niit" else ""

    if s.structure == SHARES:
        steps += [
            step("Debt repaid", -s.debt_repaid, f"The company's {show(s.debt_repaid)} of debt is paid off at closing."),
            step("Paid to the owners", s.paid_to_owners, f"{show(s.price)} less {show(s.debt_repaid)}."),
            step("Gain on the shares", s.capital_gain,
                 f"{show(s.paid_to_owners)} less the owners' {show(deal.stock_basis)} tax basis.", "stock_sale"),
        ]
    elif deal.entity == "C":
        steps += [
            step("Amount the company sells for", realized,
                 f"{show(s.price)} plus {show(deal.payables)} of operating liabilities the buyer takes over.",
                 "corporate_asset_gain"),
            step("Company's gain", s.asset_gain,
                 f"{show(realized)} less {show(deal.asset_basis)} of tax basis in the assets.", "corporate_asset_gain"),
        ]
        if deal.losses:
            steps.append(step("Losses used", -s.losses_used,
                              f"The lower of {show(deal.losses)} and 80% of the gain."
                              + (" The rest is lost when the company closes." if s.losses_used < deal.losses else ""),
                              "nol"))
        steps += [
            step("Company's tax", -s.corporate_tax, f"21% of {show(s.corporate_taxable)}.", "corporate_rate"),
            step("Debt repaid", -s.debt_repaid, f"The company pays off its {show(s.debt_repaid)} of debt."),
            step("Paid to the owners", s.paid_to_owners,
                 f"{show(s.price)} less {show(s.debt_repaid)} of debt and {show(s.corporate_tax)} of tax.", "liquidation"),
            step("Owners' gain", s.capital_gain,
                 f"{show(s.paid_to_owners)} less the owners' {show(deal.stock_basis)} tax basis.", "liquidation"),
        ]
    else:
        price_rule = "h10_price" if s.structure == ELECTION else "corporate_asset_gain"
        steps += [
            step("Amount the assets sell for", realized,
                 f"{show(s.price)} plus {show(deal.payables)} of operating liabilities.", price_rule),
            step("Inventory gain", s.inventory_gain,
                 f"{show(s.inventory_gain + deal.inventory_basis)} less {show(deal.inventory_basis)} of tax basis. Ordinary income.",
                 "inventory"),
            step("Depreciation recapture", s.recapture,
                 f"Equipment gain up to the depreciation already taken: {show(s.recapture)}. Ordinary income.", "recapture"),
        ]
        rate = pct(s.ordinary_rate)
        steps += [
            step("Tax on ordinary income", -s.ordinary_tax, f"{rate} of {show(s.ordinary_income)}.",
                 "qbi" if deal.qbi else "ordinary_rate"),
            step("Debt repaid", -s.debt_repaid, f"The company's {show(s.debt_repaid)} of debt is paid off at closing."),
            step("Paid to the owners", s.paid_to_owners, f"{show(s.price)} less {show(s.debt_repaid)}. The company owes no tax.",
                 "s_pass_through"),
            step("Capital gain", s.capital_gain,
                 f"The owners' whole gain of {show(s.paid_to_owners - deal.stock_basis)}, less the "
                 f"{show(s.ordinary_income)} already taxed as ordinary income.", "s_pass_through"),
        ]
    steps.append(step("Tax on the owners' gain", -s.capital_tax,
                      "No tax, because there is no gain. The loss gets no value." if s.capital_gain <= 0
                      else f"{pct(s.capital_rate)}{rate_note} of {show(s.capital_gain)}.",
                      "capital_loss" if s.capital_gain <= 0 else capital_rule))
    steps.append(step("Owners keep", s.net,
                      f"{show(s.paid_to_owners)} less {show(s.ordinary_tax + s.capital_tax)} of tax.", strong=True))
    return steps


def buyer_steps(deal: Deal, b: BuyerResult) -> list[dict]:
    first = b.years[0]
    new_basis = b.allocation is not None
    steps = [
        step("Buyer's own money", b.equity, f"{show(b.price)} less {show(b.new_debt)} of new debt "
             f"({deal.debt_multiple.normalize():f} times EBITDA)."),
    ]
    if new_basis:
        a = b.allocation
        steps += [
            step("Price spread over the assets", a.total,
                 f"{show(b.price)} plus {show(deal.payables)} of liabilities taken over.",
                 "h10_price" if b.structure == ELECTION else "allocation"),
            step("Equipment deducted in year 1", first.equipment_deduction,
                 f"The full {show(a.equipment)} assigned to equipment.", "bonus"),
            step("Intangibles deducted each year", first.amortization,
                 f"{show(a.intangibles)} of customer relationships and goodwill over 15 years.", "amortization"),
        ]
    else:
        steps.append(step("Old equipment basis deducted each year", first.equipment_deduction,
                          f"{show(deal.equipment_basis)} over {deal.old_basis_years} years. The price creates no new deductions.",
                          "carryover"))
        if deal.losses:
            steps += [
                step("Company value that counts for the loss limit", b.loss_value,
                     f"{show(b.price)} less the larger of old debt ({show(deal.debt)}) and new debt ({show(b.new_debt)}).",
                     "loss_value"),
                step("Basic yearly limit", b.base_loss_limit,
                     f"{show(b.loss_value)} times {pct(rules.LONG_TERM_TAX_EXEMPT_RATE, 2)}.", "loss_limit"),
                step("Extra limit in year 1 for built-in gain", first.built_in_gain,
                     "The added deductions a new tax basis would have given, without bonus depreciation, plus the inventory gain."
                     if b.counts_built_in_gain else "Turned off, or the built-in gain is too small to count.",
                     "built_in_gain"),
                step("Acquired losses used in year 1", first.acquired_losses_used,
                     f"The lowest of the losses left, the limit of {show(first.loss_limit)} and 80% of "
                     f"{show(max(first.income_before_losses, ZERO))} of income.", "nol"),
            ]
    paid = first.interest
    if b.interest_limited:
        steps.append(step("Interest deducted in year 1", first.interest_allowed,
                          f"{show(paid)} is paid. The limit is 30% of {show(first.adjusted_income)}, or {show(first.interest_cap)}.",
                          "interest_limit"))
    else:
        steps.append(step("Interest deducted in year 1", first.interest_allowed,
                          f"All {show(paid)}. Receipts are at or below $33 million, so the limit does not apply.",
                          "small_business"))
    total = sum((y.saving for y in b.years), ZERO)
    steps += [
        step("Tax saved in year 1", first.saving,
             f"Tax would be {show(first.plain_tax)} without these deductions and is {show(first.tax)} with them.",
             "corporate_rate"),
        step("Tax saved over 15 years", total, "The same comparison, added up for every year.", "consolidated"),
        step("What those savings are worth today", b.pv_savings,
             f"Each year discounted at the buyer's {pct(deal.required_return)} required return. "
             f"Savings after the sale in year {deal.hold_years} count at {pct(deal.exit_credit, 0)}."),
        step("Company's value at sale", b.sale_value,
             f"{deal.exit_multiple.normalize():f} times year {deal.hold_years} EBITDA of {show(b.years[deal.hold_years - 1].ebitda)}."),
        step("Gain or shortfall against the required return", b.npv,
             f"Today's value of all cash to the buyer, less the {show(b.equity)} put in."),
    ]
    if b.irr is not None:
        steps.append(step("Buyer earns each year", b.irr,
                          f"The yearly return on the {show(b.equity)} put in, over {deal.hold_years} years.",
                          kind="percent", strong=True))
    return steps


def checks(deal: Deal, o: Outcome) -> list[dict]:
    s, b = o.seller, o.buyer
    found = []

    def add(label, left, right, room=ZERO):
        found.append({"label": label, "left": left, "right": right, "ok": abs(left - right) <= room})

    add("Price equals debt repaid, plus all tax, plus what the owners keep",
        s.price, s.debt_repaid + s.total_tax + s.net)
    if s.structure != SHARES:
        add("Gain on each asset adds up to the total gain", s.asset_gain, s.price + deal.payables - deal.asset_basis)
    if deal.entity == "S" and s.structure != SHARES:
        add("Ordinary income plus capital gain equals the owners' whole gain",
            s.ordinary_income + s.capital_gain, s.paid_to_owners - deal.stock_basis)
    if b.allocation is not None:
        add("Amounts assigned to assets equal the price plus liabilities", b.allocation.total, b.price + deal.payables)
        add("Fifteen years of amortization equal the cost of the intangibles",
            sum((y.amortization for y in b.years), ZERO), b.allocation.intangibles)
    if b.structure == SHARES and deal.losses:
        add("Acquired losses used plus losses left equal the starting losses",
            sum((y.acquired_losses_used for y in b.years), ZERO) + b.years[-1].acquired_losses_left, deal.losses)
    add("Interest deducted plus interest carried forward equals interest paid",
        sum((y.interest_allowed for y in b.years), ZERO) + b.years[-1].interest_carried,
        sum((y.interest for y in b.years), ZERO))
    from_flows = cents(sum((f / (1 + deal.required_return) ** n for n, f in enumerate(b.cash_flows)), ZERO))
    add("Value built from yearly cash equals value built from its parts", from_flows, b.npv, ROUNDING_ROOM)
    return found


def credit_needed(deal: Deal, b: BuyerResult) -> Decimal | None:
    """Least share of the tax savings left at the sale that the next buyer must pay for, or None if none are left."""
    full = sum((y.saving * y.factor for y in b.years if y.year > deal.hold_years), ZERO)
    return deal.exit_credit - b.npv / full if full > 0 else None


def cautions(deal: Deal, o: Outcome) -> list[str]:
    """What a deal at this price still depends on. Shown beside the result."""
    if not o.deal:
        return []
    b = o.buyer
    notes = [f"The buyer clears its target by {show(b.npv)} in today's money. Deal fees are left out. "
             "If the buyer paid more than that in fees at closing, with no tax benefit, the deal would fail."]
    needed = credit_needed(deal, b)
    if needed is not None and deal.exit_credit > 0:
        old_losses = ", including those from the company's old losses" if b.structure == SHARES and deal.losses else ""
        notes.append(f"The result counts tax savings left after the sale in year {deal.hold_years} at "
                     f"{pct(deal.exit_credit, 0)} of their value{old_losses}. " + (
            f"If the next buyer paid less than about {pct(needed, 0)}, the deal would fail." if needed > 0
            else "The deal would still work if the next buyer paid nothing for them.")
            + (f" Savings after the sale assume the {show(b.new_debt)} of debt stays in place." if b.new_debt else ""))
    return notes


def range_view(r: Range) -> dict:
    """The two limit prices, with the words for them. The buyer may have no limit price at all."""
    if r.highest is None:
        words = {"buyer_text": "no price suits the buyer", "gap_text": "No price suits the buyer"}
    else:
        words = {"buyer_text": f"up to {short(r.highest)}",
                 "gap_text": "" if r.open else f"They are {short(-r.width)} apart"}
    return {"lowest": r.lowest, "highest": r.highest, "open": r.open, "width": r.width} | words


def structure_view(deal: Deal, structure: str, o: Outcome, full: bool) -> dict:
    s, b = o.seller, o.buyer
    view = {
        "seller_net": s.net, "seller_accepts": o.seller_accepts, "seller_gap": s.net - deal.walk_away,
        "buyer_return": b.irr, "buyer_accepts": o.buyer_accepts, "buyer_npv": b.npv, "deal": o.deal,
        "multiple": b.multiple, "equity": b.equity, "tax_total": s.total_tax, "pv_savings": b.pv_savings,
        "notes": cautions(deal, o),
    }
    if o.extra is not None:
        e = o.extra
        view["extra"] = {"equal_price": e.equal_price, "extra": e.extra, "savings": e.extra_savings,
                         "gain": e.buyer_gain, "worth_it": e.worth_it, "buyer_accepts": e.buyer_accepts}
    if not full:
        return view
    view["seller"] = {
        "steps": seller_steps(deal, s),
        "split": [["Debt repaid", s.debt_repaid], ["Company's tax", s.corporate_tax],
                  ["Owners' tax", s.ordinary_tax + s.capital_tax], ["Owners keep", s.net]],
        "corporate_tax": s.corporate_tax, "ordinary_income": s.ordinary_income, "capital_gain": s.capital_gain,
        "ordinary_tax": s.ordinary_tax, "capital_tax": s.capital_tax, "losses_used": s.losses_used,
    }
    view["buyer"] = {
        "steps": buyer_steps(deal, b),
        "sale_value": b.sale_value, "leftover": b.leftover_saving_value,
        "years": [{
            "year": y.year, "ebitda": y.ebitda, "capex": y.capex, "working_capital": y.working_capital,
            "interest": y.interest, "interest_allowed": y.interest_allowed, "interest_carried": y.interest_carried,
            "purchase_deductions": y.inventory_step_up + y.equipment_deduction + y.amortization,
            "loss_limit": y.loss_limit, "acquired_losses_used": y.acquired_losses_used,
            "new_losses_used": y.new_losses_used, "new_losses_left": y.new_losses_left,
            "taxable_income": y.taxable_income, "tax": y.tax, "plain_tax": y.plain_tax, "saving": y.saving,
            "cash": y.cash_to_buyer, "held": y.year <= deal.hold_years,
        } for y in b.years],
    }
    if b.allocation is not None:
        a = b.allocation
        view["buyer"]["allocation"] = [
            {"class": "III", "label": "Receivables", "amount": a.receivables, "old_basis": deal.receivables,
             "treatment": "Collected, no deduction"},
            {"class": "IV", "label": "Inventory", "amount": a.inventory, "old_basis": deal.inventory_basis,
             "treatment": "Deducted when sold, year 1"},
            {"class": "V", "label": "Equipment", "amount": a.equipment, "old_basis": deal.equipment_basis,
             "treatment": "Deducted in full, year 1"},
            {"class": "VI", "label": "Customer relationships and brand", "amount": a.customer, "old_basis": ZERO,
             "treatment": "15 years"},
            {"class": "VII", "label": "Goodwill", "amount": a.goodwill, "old_basis": ZERO, "treatment": "15 years"},
        ]
    view["checks"] = checks(deal, o)
    return view


def run(raw: dict, price, selected: str = SHARES) -> dict:
    """Everything the site needs for one deal at one price."""
    try:
        deal = deal_from_raw(raw)
        amount = D(price)
        found = ranges(deal)
        results = outcomes(deal, amount)
    except Unsupported as error:
        return {"ok": False, "message": str(error), "field": error.field}
    return {
        "ok": True, "price": amount, "entity": deal.entity,
        "axis": price_axis(found, amount),
        "walk_away": deal.walk_away, "required_return": deal.required_return, "hold_years": deal.hold_years,
        "structures": [structure_entry(deal, s, found, results) for s in STRUCTURES],
        "moves": {s: ways_to_close(deal, amount, s, found) for s in STRUCTURES},
    }


def price_axis(found, price: Decimal) -> dict:
    """The stretch of prices to draw: every turning point worth seeing, with room on both sides."""
    step = Decimal("5000000")
    tops = [r.highest for r in found.values() if r.highest is not None]
    far = max(tops + [price]) * Decimal("1.3")
    points = tops + [r.lowest for r in found.values() if r.lowest <= far] + [price]
    low = ((min(points) - step) / step).to_integral_value(ROUND_FLOOR) * step
    high = ((max(points) + step) / step).to_integral_value(ROUND_CEILING) * step
    return {"low": max(low, ZERO), "high": high}


def structure_entry(deal, structure, found, results) -> dict:
    entry = {"id": structure, "name": STRUCTURE_NAMES[structure], "blocked": blocked(deal, structure)}
    if structure in found:
        entry["range"] = range_view(found[structure])
        entry["result"] = structure_view(deal, structure, results[structure], full=True)
    return entry


def grid(raw: dict, prices) -> list[dict]:
    """Short results for many prices, so the price slider works before Python has loaded."""
    deal = deal_from_raw(raw)
    found = ranges(deal)
    rows = []
    for price in prices:
        results = outcomes(deal, D(price))
        rows.append({"price": D(price),
                     "results": {s: structure_view(deal, s, o, full=False) for s, o in results.items()},
                     "moves": {s: ways_to_close(deal, D(price), s, found) for s in STRUCTURES}})
    return rows


def plain(value):
    """Decimal to a JSON number. Results are already rounded; the site only displays them."""
    if isinstance(value, Decimal):
        return float(value)
    raise TypeError(type(value))


def run_json(text: str) -> str:
    request = json.loads(text)
    return json.dumps(run(request["inputs"], request["price"], request.get("selected", SHARES)), default=plain)
