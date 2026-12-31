"""Turns a result into everything the page shows: verdict, timeline, arithmetic, checks.

`run` is the only function the website calls. It takes the form values and returns
plain JSON-ready data. Amounts are strings with two decimals.
"""

import json
from datetime import date
from decimal import Decimal

from . import analysis, rules
from .dates import add_years, long_date, return_due, window_end, window_start
from .engine import Bill, Path, Result, evaluate
from .inputs import MAX_YEARS, Inputs, Refused, parse, window_note
from .money import ZERO, cents, rate_text, usd, usd0


def run(raw: dict) -> dict:
    window = window_note(raw)
    try:
        x = parse(raw)
    except Refused as refusal:
        return {"ok": False, "window": window,
                "problems": [p.__dict__ for p in refusal.problems]}
    path, r = evaluate(x, with_returns=True)
    even = analysis.break_even_growth(x)
    chart_last = min(MAX_YEARS, max(15, x.years))
    by_year = analysis.by_exit_year(x, chart_last)
    return _plain({
        "ok": True,
        "window": window,
        "years": x.years,
        "verdict": _verdict(x, r, even),
        "risk": _risk(x),
        "zone": _side(r.zone, r.zone_return),
        "ordinary": _side(r.ordinary, r.ordinary_return),
        "gap": r.gap,
        "extra_cash": {"now": r.extra_now, "year5": r.extra_year5,
                       "total": r.extra_now + r.extra_year5},
        "break_even": {"status": even["status"],
                       "rate": None if even["rate"] is None else _places(even["rate"], 2),
                       "entered": x.zone_growth},
        "split": analysis.split(x),
        "by_year": by_year,
        "when": _when(by_year),
        "grid": analysis.grid(x),
        "one_change": analysis.one_change(x),
        "cash_call": _cash_call(x, path, r),
        "timeline": _timeline(x, path, r),
        "flags": _flags(x, path, r),
        "steps": _steps(x, path, r),
        "balances": _balances(x, path),
        "checks": _checks(x, path, r),
    })


def run_json(text: str) -> str:
    return json.dumps(run(json.loads(text)))


# --- helpers ----------------------------------------------------------------


def _places(value: Decimal, places: int) -> str:
    return f"{value:.{places}f}"


def _plain(value):
    if isinstance(value, Decimal):
        return f"{cents(value):.2f}"
    if isinstance(value, dict):
        return {k: _plain(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_plain(v) for v in value]
    if isinstance(value, date):
        return value.isoformat()
    return value


def _side(side, annual) -> dict:
    return {"keep": side.keep, "after_tax": side.after_tax, "before_tax": side.before_tax,
            "sale_tax": side.sale_tax.total,
            "annual_return": None if annual is None else _places(annual, 2)}


# --- verdict ----------------------------------------------------------------


def _verdict(x: Inputs, r: Result, even: dict) -> dict:
    who = analysis.winner(x, r.gap)
    amount = usd0(abs(r.gap))
    near = who != "even" and analysis.close_call(x)
    leader = "fund" if who == "zone" else "paying now"
    if near:
        head = (f"On these numbers, the two choices are close to even after {x.years} years. "
                f"{'The fund' if who == 'zone' else 'Paying now'} is {amount} ahead.")
    elif who == "zone":
        head = (f"On these numbers, the opportunity fund leaves {amount} more after tax "
                f"when sold after {x.years} years.")
    elif who == "ordinary":
        head = (f"On these numbers, paying the tax now leaves {amount} more after tax "
                f"when everything is sold after {x.years} years.")
    else:
        head = (f"On these numbers, the two choices end about even after {x.years} years. "
                f"The gap is {amount}.")
    entered = rate_text(x.zone_growth)
    if even["status"] == "found":
        rate = rate_text(even["rate"])
        detail = (f"The two tie if the fund grows about {rate} a year before fees. "
                  f"The form is set to {entered}.")
    elif even["status"] == "above":
        detail = ("The fund does not catch up even if it grows "
                  f"{rate_text(even['limit'])} a year before fees.")
    else:
        detail = ("The fund stays ahead even if it shrinks "
                  f"{rate_text(abs(even['limit']))} a year.")
    if near:
        detail = "Half a point of yearly growth, or less, would change who is ahead. " + detail
    short = ("about even" if who == "even"
             else f"{'close to even, ' if near else ''}{leader} ahead by {amount}")
    return {"winner": who, "close": near, "headline": head, "detail": detail, "short": short,
            "note": "This is arithmetic on the numbers entered. It is not a recommendation."}


def _when(by_year: list[dict]) -> str:
    """Say in words which sale years favour the fund, from the same rows the chart uses.

    A year counts as ahead only when the gap is large enough for the headline to
    say so. Smaller gaps are named as about even.
    """
    ahead = [row["year"] for row in by_year if row["winner"] == "zone"]
    even = [row["year"] for row in by_year if row["winner"] == "even"]
    first, last = by_year[0]["year"], by_year[-1]["year"]
    if not ahead and not even:
        return f"Paying now is ahead for every sale year from {first} to {last}."
    if len(ahead) == len(by_year):
        return f"The fund is ahead for every sale year from {first} to {last}."
    if ahead:
        text = f"From year {first} to {last}, the fund is ahead only for a sale after {_years(ahead)}."
    else:
        text = f"From year {first} to {last}, the fund is never clearly ahead."
    if even:
        text += f" The two are about even for a sale after {_years(even)}."
    return text


def _years(years: list[int]) -> str:
    """[2, 3, 4, 7] -> '2 to 4 or 7 years'."""
    runs: list[list[int]] = []
    for year in years:
        if runs and year == runs[-1][-1] + 1:
            runs[-1].append(year)
        else:
            runs.append([year])
    words: list[str] = []
    for run_ in runs:
        words += ([f"{run_[0]} to {run_[-1]}"] if len(run_) > 2 else [str(y) for y in run_])
    if len(words) > 1:
        words = [", ".join(words[:-1]), words[-1]]
    return " or ".join(words) + " years"


def _risk(x: Inputs) -> str:
    """The assumption a reader must know next to the result."""
    if x.zone_growth == x.alt_growth:
        text = f"Both choices are assumed to grow alike, {rate_text(x.zone_growth)} a year before fees. "
    else:
        text = (f"The fund is assumed to grow {rate_text(x.zone_growth)} a year and the ordinary "
                f"investment {rate_text(x.alt_growth)}, before fees. ")
    return text + ("Risk is not counted. An opportunity fund is usually hard to sell early and may "
                   "be riskier than an ordinary investment.")


# --- cash needed --------------------------------------------------------------


def _cash_call(x: Inputs, path: Path, r: Result) -> dict:
    inc = r.inclusion
    if r.inclusion_at_sale:
        when = add_years(x.investment_date, x.years)
        return {"applies": False, "tax": inc.tax.total, "now": r.extra_now,
                "text": (f"The fund is sold by year five, so the {usd0(inc.tax.total)} tax on the "
                         f"postponed gain comes out of the sale on {long_date(when)}.")}
    when = add_years(x.investment_date, rules.DEFERRAL_YEARS)
    due = return_due(when.year)
    five = path.years[rules.DEFERRAL_YEARS]
    received = five.side.value
    short = max(ZERO, inc.tax.total - received)
    text = (f"The postponed gain is taxed on {long_date(when)}, while the money is still in the "
            f"fund. The bill is {usd0(inc.tax.total)}, due with the {when.year} return by "
            f"{long_date(due)}. ")
    if received > 0:
        text += (f"By then the fund's payouts would have built up to about {usd0(received)} after "
                 "tax. ")
    if short > 0:
        text += f"The other {usd0(short)} must come from somewhere else."
    else:
        text += "On these numbers the payouts would cover it."
    return {"applies": True, "tax": inc.tax.total, "received": received, "shortfall": short,
            "date": when, "due": due, "now": r.extra_now, "text": text}


# --- timeline -----------------------------------------------------------------


def _timeline(x: Inputs, path: Path, r: Result) -> list[dict]:
    rows: list[dict] = []

    def add(when: date, what: str, zone: str, ordinary: str, *rule_ids: str) -> None:
        rows.append({"date": when, "date_text": long_date(when), "what": what, "zone": zone,
                     "ordinary": ordinary, "rules": list(rule_ids)})

    start = window_start(x.sale_date, x.route)
    k1 = x.route != "direct"
    gain_year = x.sale_date.year
    sale_words = "Asset sold by the partnership or S corporation" if k1 else "Asset sold"
    add(x.sale_date, sale_words, f"{usd(x.gain)} gain can be postponed",
        f"{usd(x.gain)} gain is taxed", "R-ELIGIBLE", "R-DEFER")
    if start != x.sale_date:
        add(start, "180-day window opens", "First day to invest", "", "R-180-K1")
    add(x.investment_date, "Investment date",
        f"Invest {usd(x.gain)} in the fund", f"Invest {usd(path.years[0].ordinary.value)}",
        "R-START")
    add(window_end(start), "180-day window closes", "Last day to invest", "",
        "R-180-K1" if k1 else "R-180")

    now_zone = ["Elect on Form 8949"]
    if x.investment_date > return_due(gain_year):
        now_zone = ["Not invested yet. Extend this return, or amend it later, to elect on Form 8949"]
    if r.extra_now:
        now_zone.append(f"State tax of {usd(r.extra_now)} is still due")
    due_rules = ["R-DUE", "R-FORMS", "R-RATES", "R-NIIT"]
    if x.state_rate:
        due_rules.append("M-STATE")
    add(return_due(gain_year), f"{gain_year} tax return due", ". ".join(now_zone),
        f"Tax on the gain: {usd(path.tax_now.total)}", *due_rules)

    five = add_years(x.investment_date, rules.DEFERRAL_YEARS)
    ten = add_years(x.investment_date, rules.EXCLUSION_YEARS)
    thirty = add_years(x.investment_date, rules.EXCLUSION_CAP_YEARS)
    sold = add_years(x.investment_date, x.years)
    inc = r.inclusion

    if not r.inclusion_at_sale:
        add(five, "Five years",
            f"{usd(inc.step_up)} forgiven. {usd(inc.included)} becomes taxable", "",
            "R-FIVE", "R-STEP30" if x.fund_type == "rural" else "R-STEP10", "R-LESSER")
        add(return_due(five.year), f"{five.year} tax return due",
            f"Tax on the postponed gain: {usd(inc.tax.total)}, paid from other money", "",
            "R-DUE", "R-CHARACTER")
    if x.years > rules.EXCLUSION_YEARS:
        add(ten, "Ten years", "Growth can now be sold free of federal tax", "", "R-TEN")
    if x.years > rules.EXCLUSION_CAP_YEARS:
        add(thirty, "Thirty years", "Tax-free growth stops. Later growth is taxable", "",
            "R-THIRTY")

    if r.inclusion_at_sale:
        zone_sale = (f"Sold. {usd(inc.included)} of postponed gain and "
                     f"{usd(r.exit_gain)} of growth are taxed")
        ids = ["R-FIVE", "R-LESSER"]
        if inc.step_up:
            ids.append("R-STEP30" if x.fund_type == "rural" else "R-STEP10")
    elif x.years >= rules.EXCLUSION_YEARS:
        zone_sale = f"Sold. {usd(r.excluded_growth)} of gain is free of federal tax"
        if r.exit_gain:
            zone_sale += f". {usd(r.exit_gain)} of gain is taxed"
        ids = ["R-TEN"] + (["R-THIRTY"] if x.years > rules.EXCLUSION_CAP_YEARS else [])
    else:
        zone_sale = f"Sold. {usd(r.exit_gain)} of gain is taxed"
        ids = ["R-BASIS"] + (["R-FEEBASIS"] if r.fees_off_basis else [])
    add(sold, f"Sale after {x.years} years", zone_sale,
        f"Sold. {usd(r.ordinary_gain)} of growth is taxed", *ids)
    add(return_due(sold.year), f"{sold.year} tax return due",
        f"Tax on the sale: {usd(r.zone.sale_tax.total)}",
        f"Tax on the sale: {usd(r.ordinary.sale_tax.total)}", "R-DUE")
    rows.sort(key=lambda row: row["date"])
    return rows


# --- warnings -----------------------------------------------------------------


def _flags(x: Inputs, path: Path, r: Result) -> list[dict]:
    out: list[dict] = []

    def add(level: str, title: str, text: str, *rule_ids: str) -> None:
        out.append({"level": level, "title": title, "text": text, "rules": list(rule_ids)})

    sold = add_years(x.investment_date, x.years)
    end = window_end(window_start(x.sale_date, x.route))
    left = (end - x.investment_date).days
    spare = ("on the last day of the window" if left == 0
             else f"{left} day{'' if left == 1 else 's'} before the window closes")
    add("ok", "The 180-day window is met", f"The investment is made {spare}, "
        f"{long_date(end)}.", "R-180" if x.route == "direct" else "R-180-K1")

    if x.years < rules.DEFERRAL_YEARS:
        add("warn", "Sold before five years",
            "Nothing is forgiven, and the postponed gain is taxed in the year of the sale. A new "
            "180-day window may open for that gain.", "R-FIVE", "R-REINVEST")
    if x.years < rules.EXCLUSION_YEARS:
        add("warn", "Sold before ten years",
            "Growth in the fund is taxed like any other gain.", "R-TEN")
    if r.inclusion.never_taxed > 0:
        add("warn", "The fund is worth less than the gain when the tax falls due",
            f"Tax applies to the lower value, so {usd0(r.inclusion.never_taxed)} of the gain is "
            "never taxed. That reflects a loss of value. It is not a benefit.", "R-LESSER")
    if r.fund_loss > 0:
        add("warn", "The fund is sold at a loss",
            f"The sale price is {usd0(r.fund_loss)} below tax basis. A capital loss may help "
            "against other gains. The model gives it no value.", "R-LOSS")
    if r.extra_now > 0:
        add("warn", "State tax is due now in both choices",
            f"You entered a state that does not follow the federal rules. {usd0(r.extra_now)} of "
            "state tax must come from other money if the whole gain goes into the fund. Check your "
            "state's law.", "M-STATE")
    elif x.state_rate > 0:
        add("info", "Check your state's law",
            "You entered a state that follows the federal rules. The model has not checked this.",
            "M-STATE")
    if path.years[x.years].fund_fees > 0:
        add("info", "The fund is assumed to be a partnership", _partner_words(x, r),
            "R-FEEBASIS", "M-PARTNER")
    if x.fund_type == "rural":
        add("info", "Rural treatment depends on the fund",
            "The fund must keep at least 90% of its assets in zones made up entirely of rural "
            "area. Ask the fund for its certification and its tract numbers.", "R-STEP30",
            "R-ZONES")
    if x.gain_type == "section_1231":
        add("info", "Section 1231 gain is netted again later",
            "Losses on business property in the year the postponed gain is taxed can change how it "
            "is treated. The model does not include them.", "R-CHARACTER")
    if x.years > rules.EXCLUSION_CAP_YEARS:
        add("info", "Growth after year 30 is taxed",
            f"{usd0(r.exit_gain)} of growth after the 30-year date is taxable.", "R-THIRTY")
    if x.years >= rules.EXCLUSION_YEARS and sold > rules.REG_LAST_EXIT:
        add("open", "Sales after 2047 await guidance",
            "The current regulations protect the ten-year election only for sales up to December "
            "31, 2047. The amended statute goes further. The model follows the statute.",
            "R-2047")
    if not r.inclusion_at_sale:
        add("open", "Postponing the year-five tax again is not settled",
            "The IRS has ruled this out for old-program gain taxed on December 31, 2026. It has not "
            "said what applies on the new five-year date. The model assumes the tax is due.",
            "R-AGAIN")
    add("open", "Regulations for the new rules are still to come",
        "The statute is in force, but the final regulations still contain old dates. Notice "
        "2026-40 says how the IRS will treat investments from January 1, 2027.", "R-REGGAP")
    return out


# --- arithmetic ------------------------------------------------------------------


def _bill_words(b: Bill, base: Decimal, fed: Decimal, niit: bool, state: Decimal,
                state_base: Decimal | None = None) -> str:
    parts = [f"federal {rate_text(fed)} = {usd(b.federal)}"]
    if niit:
        parts.append(f"3.8% net investment income tax = {usd(b.niit)}")
    if state and b.state:
        extra = "" if state_base is None or state_base == base else f" on {usd(state_base)}"
        parts.append(f"state {rate_text(state)}{extra} = {usd(b.state)}")
    return f"On {usd(base)}: " + ", ".join(parts)


def _partner_words(x: Inputs, r: Result) -> str:
    """What the partnership assumption does in this case."""
    text = "So its yearly fees lower the investor's tax basis as well as the fund's value. "
    if x.years <= rules.DEFERRAL_YEARS:
        text += ("For federal tax this changes nothing at this sale, because basis is zero until the "
                 "postponed gain is taxed. ")
    elif r.exit_basis == r.held_basis:
        text += f"At this sale they lower federal basis by {usd0(r.fees_off_basis)}. "
    else:
        text += "For federal tax this no longer matters after ten years, when basis is reset. "
    if x.state_rate and not x.state_follows:
        text += f"They lower state basis by {usd0(r.state_fees_off_basis)}. "
    return text + ("A fund set up as a corporation or REIT works differently: its fees do not lower "
                   "the shareholder's basis.")


def _basis_words(x: Inputs, path: Path, r: Result) -> str:
    """How the tax basis at the sale was reached, federal first and then state."""
    value = usd(path.years[x.years].fund)
    floor = ", but not below zero," if r.held_basis == 0 else ""
    if x.years >= rules.EXCLUSION_YEARS and r.exit_basis != r.held_basis:
        when = ("30-year date" if x.years > rules.EXCLUSION_CAP_YEARS else "sale date")
        text = (f"Value {value} less basis {usd(r.exit_basis)}, the value on the {when}: "
                f"{usd(r.exit_gain)} is taxed. Without the ten-year election the gain would be "
                f"{usd(r.exit_gain + r.excluded_growth)}. ")
    elif r.fees_off_basis:
        fees = path.years[x.years].fund_fees - path.years[rules.DEFERRAL_YEARS].fund_fees
        text = (f"Basis {usd(r.inclusion.basis)} after the year-five tax, less {usd(fees)} of yearly "
                f"fees since{floor} is {usd(r.held_basis)}. Value {value} less that basis. ")
    else:
        text = f"Value {value} less basis {usd(r.exit_basis)}. "
    if x.state_rate and not x.state_follows and r.state_fees_off_basis:
        floor = ", but not below zero," if r.state_basis == 0 else ""
        text += (f"State basis {usd(x.gain)} less {usd(path.years[x.years].fund_fees)} of yearly "
                 f"fees{floor} is {usd(r.state_basis)}. ")
    return text


def _steps(x: Inputs, path: Path, r: Result) -> dict:
    """Every step from the gain to the final figure, with the rule behind it."""
    n = x.years
    end = path.years[n]
    inc = r.inclusion
    state_later = x.state_rate if x.state_follows else ZERO
    zone: list[dict] = []
    ordinary: list[dict] = []

    def add(rows: list, label: str, amount: Decimal, how: str, *ids: str,
            kind: str = "") -> None:
        rows.append({"label": label, "amount": amount, "how": how, "rules": list(ids),
                     "kind": kind})

    step_rule = "R-STEP30" if x.fund_type == "rural" else "R-STEP10"

    # Choice A
    add(zone, "Gain invested in the fund", x.gain, "The whole gain. No federal tax yet.",
        "R-DEFER", "R-START")
    if path.upfront_fee:
        add(zone, "Upfront fee", -path.upfront_fee,
            f"{rate_text(x.zone_upfront_fee)} of {usd(x.gain)}", "M-UPFRONT", "R-FEES")
    add(zone, f"Fund growth over {n} years", end.fund_growth,
        f"{rate_text(x.zone_growth)} of each year's opening value", "M-YEARS")
    add(zone, f"Yearly fund fees over {n} years", -end.fund_fees,
        f"{rate_text(x.zone_fee)} of each year's opening value", "R-FEES")
    add(zone, "Fund value at the sale", end.fund, "Sum of the lines above", kind="total")
    if end.fund_income:
        add(zone, "Fund income paid out", end.fund_income,
            f"{rate_text(x.zone_income)} of each year's opening value", "M-INCOME")
        add(zone, "Tax on that income", -end.fund_income_tax.total,
            "Each year at " + _rate_list(x, x.fed_zone_income), "R-RATES", "R-NIIT")
        side_net = end.side.growth + end.side.income - end.side.fees - end.side.income_tax.total
        add(zone, "Earned by reinvesting that income", side_net,
            "Held in the ordinary investment: growth and income, less fees and tax", "M-INCOME")
        add(zone, "Owned before the sale tax", r.zone.before_tax,
            "Fund value plus reinvested income", kind="total")

    if r.inclusion_at_sale:
        add(zone, "Tax on the postponed gain, at the sale", -inc.tax.total,
            _inclusion_words(x, inc) + ". " + _bill_words(
                inc.tax, inc.included, x.fed_gain_later, x.niit_gain_later, state_later),
            "R-FIVE", "R-LESSER", *([step_rule] if inc.step_up else []), "R-CHARACTER")
    if x.years >= rules.EXCLUSION_YEARS:
        ids = ["R-TEN"] + (["R-THIRTY"] if n > rules.EXCLUSION_CAP_YEARS else [])
    else:
        ids = ["R-BASIS"]
    how = _basis_words(x, path, r) + _bill_words(
        r.fund_exit_tax, r.exit_gain, x.fed_exit, x.niit_investments, x.state_rate,
        r.exit_gain_state)
    if x.state_rate and not x.state_follows:
        ids.append("M-STATE")
    if r.fees_off_basis or r.state_fees_off_basis:
        ids.append("R-FEEBASIS")
    add(zone, "Tax on the fund's gain at the sale", -r.fund_exit_tax.total, how, *ids)
    if end.side.value:
        add(zone, "Tax on the reinvested income at the sale", -r.side_exit_tax.total,
            _bill_words(r.side_exit_tax, r.side_gain, x.fed_exit, x.niit_investments,
                        x.state_rate), "R-RATES", "R-NIIT")
    add(zone, "After-tax money at the end", r.zone.after_tax, "", kind="total")
    if r.extra_now:
        add(zone, "Less: state tax paid at the start with other money", -r.extra_now,
            f"State {rate_text(x.state_rate)} of {usd(x.gain)}", "M-STATE", "M-SAMECASH")
    if r.extra_year5:
        add(zone, "Less: tax on the postponed gain, paid in year five with other money",
            -r.extra_year5,
            _inclusion_words(x, inc) + ". " + _bill_words(
                inc.tax, inc.included, x.fed_gain_later, x.niit_gain_later, state_later),
            "R-FIVE", "R-LESSER", step_rule, "R-CHARACTER", "M-SAMECASH")
    add(zone, "What the opportunity fund choice leaves", r.zone.keep, "", kind="grand")

    # Choice B
    add(ordinary, "Gain", x.gain, "")
    add(ordinary, "Tax on the gain now", -path.tax_now.total,
        _bill_words(path.tax_now, x.gain, x.fed_gain_now, x.niit_gain_now, x.state_rate),
        "R-RATES", "R-NIIT", "M-TAXDATE")
    if r.extra_now:
        add(ordinary, "Same other money as the fund choice, at the start", r.extra_now,
            "Matches the state tax paid with other money", "M-SAMECASH")
    add(ordinary, "Invested at the start", path.years[0].ordinary.value, "", kind="total")
    if r.extra_year5:
        add(ordinary, "Same other money as the fund choice, in year five", r.extra_year5,
            "Matches the tax paid with other money", "M-SAMECASH")
    o = end.ordinary
    add(ordinary, f"Growth over {n} years", o.growth,
        f"{rate_text(x.alt_growth)} of each year's opening value", "M-YEARS")
    add(ordinary, "Income, reinvested", o.income,
        f"{rate_text(x.alt_income)} of each year's opening value", "M-INCOME")
    add(ordinary, "Tax on that income", -o.income_tax.total,
        "Each year at " + _rate_list(x, x.fed_alt_income), "R-RATES", "R-NIIT")
    add(ordinary, "Yearly fees", -o.fees,
        f"{rate_text(x.alt_fee)} of each year's opening value", "R-FEES")
    add(ordinary, "Owned before the sale tax", o.value, "Sum of the lines above", kind="total")
    add(ordinary, "Tax on growth at the sale", -r.ordinary_exit_tax.total,
        f"Value {usd(o.value)} less basis {usd(o.basis)}. " + _bill_words(
            r.ordinary_exit_tax, r.ordinary_gain, x.fed_exit, x.niit_investments, x.state_rate),
        "R-RATES", "R-NIIT", "R-LONG")
    add(ordinary, "After-tax money at the end", r.ordinary.after_tax, "", kind="total")
    if r.extra_now + r.extra_year5:
        add(ordinary, "Less: the same other money put in", -(r.extra_now + r.extra_year5), "",
            "M-SAMECASH")
    add(ordinary, "What paying the tax now leaves", r.ordinary.keep, "", kind="grand")
    return {"zone": zone, "ordinary": ordinary}


def _rate_list(x: Inputs, fed: Decimal) -> str:
    parts = [f"federal {rate_text(fed)}"]
    if x.niit_investments:
        parts.append("3.8%")
    if x.state_rate:
        parts.append(f"state {rate_text(x.state_rate)}")
    return " + ".join(parts)


def _inclusion_words(x: Inputs, inc) -> str:
    lower = min(x.gain, inc.fund_value)
    which = "gain" if x.gain <= inc.fund_value else "fund value"
    text = f"Lower of gain {usd(x.gain)} and fund value {usd(inc.fund_value)} is the {which}, "
    text += f"{usd(lower)}"
    if inc.step_up:
        text += f", less {usd(inc.step_up)} forgiven = {usd(inc.included)}"
    return text


def _balances(x: Inputs, path: Path) -> list[dict]:
    rows = []
    for y in path.years[: x.years + 1]:
        added = ZERO
        if y.year == rules.DEFERRAL_YEARS and path.inclusion and x.years > y.year:
            added = path.inclusion.tax.total
        rows.append({"year": y.year, "date": add_years(x.investment_date, y.year),
                     "fund": y.fund, "side": y.side.value, "ordinary": y.ordinary.value,
                     "added": added})
    return rows


# --- checks -----------------------------------------------------------------------


def _checks(x: Inputs, path: Path, r: Result) -> list[dict]:
    """Independent re-adds of the totals. Every difference must be zero."""
    end = path.years[x.years]
    s, o, inc = end.side, end.ordinary, r.inclusion
    rows = []

    def add(title: str, left_label: str, left: Decimal, right_label: str,
            right: Decimal) -> None:
        rows.append({"title": title, "left_label": left_label, "left": left,
                     "right_label": right_label, "right": right, "difference": left - right,
                     "ties": left == right})

    add("Postponed gain", "Gain postponed", x.gain,
        "Forgiven + taxed + never taxed because the fund lost value",
        inc.step_up + inc.included + inc.never_taxed)

    money_in = x.gain + r.extra_now + r.extra_year5
    earned = end.fund_growth + end.fund_income + s.growth + s.income
    fees = path.upfront_fee + end.fund_fees + s.fees
    tax = (r.extra_now + inc.tax.total + end.fund_income_tax.total + s.income_tax.total
           + r.fund_exit_tax.total + r.side_exit_tax.total)
    add("Opportunity fund choice", "Money in + earnings \u2212 fees \u2212 every tax",
        money_in + earned - fees - tax, "After-tax money at the end", r.zone.after_tax)

    add("Ordinary choice", "Money in + earnings \u2212 fees \u2212 every tax",
        money_in + o.growth + o.income - o.fees
        - path.tax_now.total - o.income_tax.total - r.ordinary_exit_tax.total,
        "After-tax money at the end", r.ordinary.after_tax)

    parts = analysis.split(x)
    add("What makes the difference", "Tax rules + fees + growth and income",
        parts["tax_rules"] + parts["fees"] + parts["growth_and_income"],
        "Gap between the two choices", r.gap)
    return rows

