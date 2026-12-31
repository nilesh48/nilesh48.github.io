"""Turns fund results into K-1s, footnotes, worksheets and tie-outs, with every number traced."""

from decimal import ROUND_HALF_UP, Decimal

from . import tax
from .errors import Unsupported
from .fund import GP_CAPITAL, INTERESTS, by_partner, run
from .money import ZERO, dollars, fmt, fmt_cents, pct, split
from .rules import CHECKED, RULES
from .scenario import GP, LPS, NAMES, PARTNERS, load
from .trace import Ledger

INTEREST_NAMES = {**{p: NAMES[p] for p in LPS},
                  "gp_capital": "General partner's own 2% investment", "gp_carry": "Carried interest"}
OF_PARTNER = {p: [i] for i, p in enumerate(LPS)} | {GP: [4, 5]}

# Which items feed which Schedule K-1 box.
BOXES = [
    ("1", ("business",), "Ordinary business income (loss)", ["K1-1", "702"]),
    ("5", ("interest",), "Interest income", ["K1-5", "702"]),
    ("6a", ("dividend",), "Ordinary dividends", ["K1-5", "702"]),
    ("6b", ("dividend",), "Qualified dividends", ["K1-5", "702"]),
    ("9a", ("gain_over_3", "gain_1_to_3"), "Net long-term capital gain (loss)", ["K1-9a", "1222", "702"]),
    ("13", ("fee", "expense"), "Other deductions (portfolio)", ["K1-13AE", "702"]),
]
FIRST_YEAR_OF_19F = 2025  # codes F and G are new on the 2025 form; the 2022 to 2024 instructions put all cash in code A
FIRST_YEAR_OF_13ZZ = 2026  # the 2026 draft instructions are the first to limit code AE to partners other than individuals


def deduction_code(year, individual):
    """Box 13 code for portfolio deductions. RULE K1-13AE, K1-13ZZ (Nilesh's decision of December 30, 2026)."""
    return "ZZ" if individual and year >= FIRST_YEAR_OF_13ZZ else "AE"


def cash_code(year, provides_services):
    """Box 19 code for cash. RULE K1-19, K1-19F (Nilesh's decision of December 30, 2026)."""
    return "F" if provides_services and year >= FIRST_YEAR_OF_19F else "A"


TIERS = [
    ("own", "General partner's own 2% share", "GP's own 2%"),
    ("capital", "Step 1: capital back", "Capital back"),
    ("preferred", "Step 2: preferred return", "Preferred return"),
    ("catch_up", "Step 3: general partner catch-up", "Catch-up"),
    ("split", "Step 4: split", "Split"),
]


def partner_facts(s):
    """`individual`: the partner for tax is an individual, looking through a disregarded LLC. `services`: it works for the fund."""
    alien = s.foreign_type == "individual"
    foreign = "Nonresident alien individual" if alien else "Foreign corporation"
    lp = {"role": "Limited partner", "individual": False, "services": False}
    return {
        "us_individual": {**lp, "home": "Domestic", "type": "Individual", "individual": True},
        "endowment": {**lp, "home": "Domestic", "type": "Exempt organization"},
        "foreign": {**lp, "home": "Foreign", "type": foreign, "individual": alien},
        "us_corp": {**lp, "home": "Domestic", "type": "Corporation"},
        "gp": {"role": "General partner", "home": "Domestic", "type": "Individual, through a disregarded LLC (item H2)",
               "individual": True, "services": True},
    }


class Report:
    def __init__(self, scenario):
        self.s, self.facts = scenario, partner_facts(scenario)
        self.years = run(scenario)
        self.led = Ledger()
        self.inputs()
        self.k1, self.waterfall, self.ties, self.year_notes = {}, {}, {}, {}
        previous = None
        for y in self.years:
            self.year_cells(y, previous)
            previous = y
        self.lifetime()

    # ---------------------------------------------------------------- inputs
    def inputs(self):
        s, led = self.s, self.led
        for p in PARTNERS:
            led.input(f"in.commit.{p}", s.commitments[p], f"{NAMES[p]} commitment", ["T1"])
        lp_total = sum(s.lp_commitments, ZERO)
        led.sum("in.commit.lps", "All limited partners' commitments", [f"in.commit.{p}" for p in LPS], ["T1"])
        everyone = lp_total + s.commitments[GP]
        for p in PARTNERS:
            led.put(f"in.pct.{p}", s.commitments[p] / everyone, f"{NAMES[p]} share of all commitments",
                    f"{fmt(s.commitments[p])} ÷ {fmt(everyone)}", ["T1"], [f"in.commit.{p}"], "pct")
        for p in LPS:
            led.put(f"in.lp_pct.{p}", s.commitments[p] / lp_total, f"{NAMES[p]} share among the limited partners",
                    f"{fmt(s.commitments[p])} ÷ {fmt(lp_total)}", ["T1"], [f"in.commit.{p}", "in.commit.lps"], "pct")
        for key, label, rule in (("preferred_return", "Preferred return rate", "T6"), ("carry", "Carried interest share", "T6"),
                                 ("catch_up", "Catch-up share to the general partner", "T6"),
                                 ("management_fee", "Management fee rate", "T4"),
                                 ("bank_interest_rate", "Bank interest rate", "T3"),
                                 ("dividend_withholding_rate", "Dividend withholding rate", "1441")):
            led.input(f"in.{key}", getattr(s, key), label, [rule], "pct")
        led.input("in.expenses", s.fund_expenses, "Yearly fund expenses", ["T5"])
        led.input("in.reserve", s.reserve, "Cash reserve", ["T3"])
        for i in s.investments:
            led.input(f"in.{i.id}.cost", i.cost, f"{i.name} cost", ["T3"])
            if i.sale_year:
                led.input(f"in.{i.id}.price", i.sale_price, f"{i.name} sale price", ["T3"])
            if i.dividend:
                led.input(f"in.{i.id}.dividend", i.dividend, f"{i.name} yearly dividend", ["T3"])
            if i.kind == "operating":
                led.input(f"in.{i.id}.income", i.business_income, f"{i.name} yearly business income", ["T3"])
                led.input(f"in.{i.id}.paid", i.cash_paid_share, f"{i.name} share of income paid in cash", ["T3"], "pct")

    # ---------------------------------------------------------------- one year
    def year_cells(self, y, prev):
        n = y.year
        self.items(y)
        self.cash(y, prev)
        self.targets(y, prev)
        self.allocations(y)
        self.schedule_k(y)
        self.capital(y, prev)
        self.k1[n] = {p: {"boxes": self.boxes(y, p), "item_l": {k: f"{n}.L.{p}.{k}" for k in
                          ("begin", "contributed", "income", "distributed", "end")}, "statements": []} for p in PARTNERS}
        self.foreign(y)
        self.carried(y)
        self.notes(y)
        self.checks(y, prev)

    def items(self, y):
        s, led, n = self.s, self.led, y.year
        names = {i.id: i for i in s.investments}
        for it in y.items:
            _, _, inv = it.key.partition(":")
            if it.kind == "interest":
                led.put(f"{n}.item.interest", it.amount, f"{n} bank interest",
                        f"{fmt(s.reserve)} reserve × {pct(s.bank_interest_rate, 2)}", ["T3"],
                        ["in.reserve", "in.bank_interest_rate"])
            elif it.kind == "dividend":
                led.sum(f"{n}.item.{it.key}", f"{n} {it.label}", [f"in.{inv}.dividend"], ["T3"], it.amount)
            elif it.kind == "business":
                led.sum(f"{n}.item.{it.key}", f"{n} {it.label}", [f"in.{inv}.income"], ["T3", "K1-1"], it.amount)
            elif it.kind.startswith("gain"):
                i = names[inv]
                band = "more than three years" if it.kind == "gain_over_3" else "more than one year but not more than three"
                led.put(f"{n}.item.{it.key}", it.amount, f"{it.label}, held {band}",
                        f"{fmt(i.sale_price)} sale price − {fmt(i.cost)} cost = {fmt(it.amount)}. Bought "
                        f"{i.bought:%B} {i.bought.day}, {i.bought.year}; sold {i.sold:%B} {i.sold.day}, {i.sold.year}; held {band}.",
                        ["1222", "holding"], [f"in.{inv}.price", f"in.{inv}.cost"])
            elif it.kind == "expense":
                led.put(f"{n}.item.expense", it.amount, f"{n} fund expenses", "A cost, so it is shown as a negative amount.",
                        ["T5"], ["in.expenses"])
            elif it.kind == "fee":
                led.put(f"{n}.item.fee", it.amount, f"{n} management fee",
                        f"{pct(s.management_fee, 2)} × {fmt(sum(s.lp_commitments, ZERO))} of limited partner commitments",
                        ["T4"], ["in.management_fee", "in.commit.lps"])

    def cash(self, y, prev):
        s, led, n = self.s, self.led, y.year
        bought = [i for i in s.investments if i.buy_year == n]
        led.put(f"{n}.call.shared", y.calls["investments"] + y.calls["reserve"] + y.calls["expenses"],
                f"{n} capital called from all partners",
                " + ".join([f"{fmt(i.cost)} for {i.name}" for i in bought]
                           + ([f"{fmt(y.calls['reserve'])} for the reserve"] if y.calls["reserve"] else [])
                           + [f"{fmt(y.calls['expenses'])} for expenses"]),
                ["T2", "T5"], [f"in.{i.id}.cost" for i in bought] + (["in.reserve"] if y.calls["reserve"] else []) + ["in.expenses"])
        paid_in = by_partner(y.contributions)
        for k, p in enumerate(LPS):
            led.put(f"{n}.contrib.{p}", paid_in[p], f"{NAMES[p]}: cash paid in, {n}",
                    f"{pct(led.value(f'in.pct.{p}'), 2)} of {fmt(led.value(f'{n}.call.shared'))} called from everyone, plus "
                    f"{fmt(y.fee_shares[k])} management fee", ["T2", "T4", "T9"],
                    [f"{n}.call.shared", f"in.pct.{p}"] + ([f"{n}.item.fee"] if y.calls["fee"] else []))
        led.put(f"{n}.contrib.gp", paid_in[GP], f"General partner: cash paid in, {n}",
                f"{pct(led.value('in.pct.gp'), 2)} of {fmt(led.value(f'{n}.call.shared'))} called from everyone. No management fee.",
                ["T2", "T4", "T9"], [f"{n}.call.shared", "in.pct.gp"])
        led.sum(f"{n}.contrib.total", f"All partners: cash paid in, {n}", [f"{n}.contrib.{p}" for p in PARTNERS], ["T2"],
                sum(y.contributions, ZERO))

        sold = [i for i in s.investments if i.sale_year == n]
        c = y.cash
        led.put(f"{n}.dist.total", y.distribution, f"Cash paid out on December 31, {n}",
                " + ".join([f"{fmt(i.sale_price)} from selling {i.name}" for i in sold]
                           + [f"{fmt(c['received'])} of interest, dividends and Carwash LLC cash"])
                + f". The {fmt(c['closing'])} reserve stays in the fund.",
                ["T6"], [f"in.{i.id}.price" for i in sold] + [f"{n}.item.{i.key}" for i in y.items if i.kind in ("interest", "dividend", "business")])
        t, b, a = y.tiers, y.before, y.after
        lp_cash = y.distribution - y.gp_capital_distribution
        led.put(f"{n}.w.own", y.gp_capital_distribution, f"{n} paid on the general partner's own investment",
                f"{pct(led.value('in.pct.gp'), 2)} × {fmt(y.distribution)}, before any carried interest", ["T6", "T9"],
                [f"{n}.dist.total", "in.pct.gp"])
        led.sum(f"{n}.w.lp_cash", f"{n} cash entering the waterfall", [f"{n}.dist.total"], ["T6"], lp_cash, [f"{n}.w.own"])
        led.sum(f"{n}.w.unreturned", f"Limited partner capital not yet returned, before the {n} payout",
                ([f"{prev.year}.w.capital_after"] if prev else []) + [f"{n}.contrib.{q}" for q in LPS], ["T6"], b.unreturned)
        led.put(f"{n}.w.pref_earned", y.preferred_earned, f"Preferred return earned in {n}",
                f"{pct(s.preferred_return, 2)} × ({fmt(b.unreturned)} unreturned capital + "
                f"{fmt(b.unpaid_preferred - y.preferred_earned)} unpaid preferred return)", ["T6"],
                [f"{n}.w.unreturned", "in.preferred_return"] + ([f"{prev.year}.w.pref_after"] if prev else []))
        led.put(f"{n}.w.pref_due", b.unpaid_preferred, f"Preferred return owed before the {n} payout",
                f"{fmt(b.unpaid_preferred - y.preferred_earned)} carried over + {fmt(y.preferred_earned)} earned in {n}", ["T6"],
                [f"{n}.w.pref_earned"] + ([f"{prev.year}.w.pref_after"] if prev else []))
        led.put(f"{n}.w.capital", t.capital, f"{n} step 1: capital back to the limited partners",
                f"The smaller of the cash available ({fmt(lp_cash)}) and unreturned capital ({fmt(b.unreturned)})", ["T6"],
                [f"{n}.w.lp_cash", f"{n}.w.unreturned"])
        led.put(f"{n}.w.preferred", t.preferred, f"{n} step 2: preferred return to the limited partners",
                f"The smaller of the cash left ({fmt(lp_cash - t.capital)}) and the preferred return owed ({fmt(b.unpaid_preferred)})",
                ["T6"], [f"{n}.w.lp_cash", f"{n}.w.capital", f"{n}.w.pref_due"])
        k, cu = s.carry, s.catch_up
        if cu and k:
            how = (f"Target: {pct(k, 1)} × {fmt(a.preferred_paid)} preferred return paid ÷ ({pct(cu, 0)} − {pct(k, 1)}) = "
                   f"{fmt(a.catch_up_target(a.preferred_paid))} in total. The general partner takes {pct(cu, 0)} of this step "
                   f"until its carried interest is {pct(k, 1)} of steps 2 and 3.")
        else:
            how = "These terms have no catch-up."
        led.put(f"{n}.w.catch_up_gp", t.catch_up_gp, f"{n} step 3: catch-up to the general partner", how, ["T6"],
                [f"{n}.w.preferred", "in.carry", "in.catch_up"])
        led.put(f"{n}.w.catch_up_lp", t.catch_up_lp, f"{n} step 3: catch-up shared with the limited partners",
                f"The limited partners keep {pct(1 - cu, 0) if cu else '0%'} of the catch-up step.", ["T6"], ["in.catch_up"])
        rest = t.split_gp + t.split_lp
        led.put(f"{n}.w.split_gp", t.split_gp, f"{n} step 4: split to the general partner",
                f"{pct(k, 1)} × {fmt(rest)} left after steps 1 to 3", ["T6"], [f"{n}.w.lp_cash", "in.carry"])
        led.put(f"{n}.w.split_lp", t.split_lp, f"{n} step 4: split to the limited partners",
                f"{pct(1 - k, 1)} × {fmt(rest)} left after steps 1 to 3", ["T6"], [f"{n}.w.lp_cash", "in.carry"])
        led.sum(f"{n}.w.lp", f"{n} waterfall total to the limited partners",
                [f"{n}.w.capital", f"{n}.w.preferred", f"{n}.w.catch_up_lp", f"{n}.w.split_lp"], ["T6"], t.lp)
        led.sum(f"{n}.w.carry", f"{n} carried interest paid in cash", [f"{n}.w.catch_up_gp", f"{n}.w.split_gp"], ["T6"], t.carry)
        led.put(f"{n}.w.pref_after", a.unpaid_preferred, f"Preferred return still owed after the {n} payout",
                f"{fmt(b.unpaid_preferred)} owed − {fmt(t.preferred)} paid", ["T6"], [f"{n}.w.pref_due", f"{n}.w.preferred"])
        led.put(f"{n}.w.capital_after", a.unreturned, f"Limited partner capital still unreturned after the {n} payout",
                f"{fmt(b.unreturned)} − {fmt(t.capital)} returned", ["T6"], [f"{n}.w.unreturned", f"{n}.w.capital"])
        for k_, p in enumerate(LPS):
            led.put(f"{n}.dist.{p}", y.distributions[k_], f"{NAMES[p]}: distributions, {n}",
                    f"{pct(led.value(f'in.lp_pct.{p}'))} of the {fmt(t.lp)} paid to the limited partners", ["T6", "T9"],
                    [f"{n}.w.lp", f"in.lp_pct.{p}"])
        led.sum(f"{n}.dist.gp", f"General partner: distributions, {n}", [f"{n}.w.own", f"{n}.w.carry"], ["T6"],
                by_partner(y.distributions)[GP])
        self.waterfall[n] = [
            {"step": key, "label": label, "lp": lp, "gp": gp} for (key, label, _), lp, gp in zip(
                TIERS, (None, f"{n}.w.capital", f"{n}.w.preferred", f"{n}.w.catch_up_lp", f"{n}.w.split_lp"),
                (f"{n}.w.own", None, None, f"{n}.w.catch_up_gp", f"{n}.w.split_gp"))]

    def targets(self, y, prev):
        s, led, n = self.s, self.led, y.year
        led.put(f"{n}.book.cash", y.cash["closing"], f"Cash held at the end of {n}", "The reserve stays in the fund.", ["T3"], ["in.reserve"])
        refs = [f"{n}.book.cash"]
        for i in s.investments:
            if i.id not in y.book:
                continue
            before = prev.book.get(i.id, i.cost) if prev else i.cost
            if i.kind == "operating":
                paid = i.business_income - (y.book[i.id] - before)
                how = f"{fmt(before)} before + {fmt(i.business_income)} income reported − {fmt(paid)} cash received"
                rules = ["705", "T8"]
                src = [f"in.{i.id}.cost", f"{n}.item.business:{i.id}"] if y.item(f"business:{i.id}") else [f"in.{i.id}.cost"]
            else:
                how, rules, src = "Held at cost until sold.", ["T8"], [f"in.{i.id}.cost"]
            refs.append(led.put(f"{n}.book.{i.id}", y.book[i.id], f"{i.name} book value, end of {n}", how, rules, src))
        led.sum(f"{n}.nav", f"Book value of the fund, end of {n}", refs, ["T7", "T8"], y.nav)
        h = y.hypothetical
        lp_nav = h.total
        for k, p in enumerate(LPS):
            led.put(f"{n}.target.{p}", y.targets[k], f"{NAMES[p]}: target capital, end of {n}",
                    f"Sell everything at book value ({fmt(y.nav)}) and run the waterfall again. The limited partners would get "
                    f"{fmt(h.lp)}, and this partner {pct(led.value(f'in.lp_pct.{p}'))} of that.", ["T7", "704b-liq"],
                    [f"{n}.nav", f"in.lp_pct.{p}"])
        led.put(f"{n}.target.gp_capital", y.targets[4], f"General partner's own investment: target capital, end of {n}",
                f"{pct(led.value('in.pct.gp'), 2)} × {fmt(y.nav)}", ["T7", "704b-liq"], [f"{n}.nav", "in.pct.gp"])
        led.put(f"{n}.target.gp_carry", y.targets[5], f"Carried interest: target capital, end of {n}",
                f"Of the {fmt(lp_nav)} the waterfall would pay out at book value, steps 3 and 4 would send {fmt(h.carry)} to the "
                "general partner.", ["T7", "704b-liq"], [f"{n}.nav"])

    def allocations(self, y):
        led, n = self.led, y.year
        shared = [i for i in y.items if i.kind != "fee"]
        led.sum(f"{n}.net.shared", f"{n} net income shared by everyone, before the management fee",
                [f"{n}.item.{i.key}" for i in shared], ["T7"], lead="All items except the management fee: ")
        net = led.value(f"{n}.net.shared")
        for k, who in enumerate(INTERESTS):
            b, c, d = y.beginning[k], y.contributions[k], y.distributions[k]
            need = y.needs[k] + y.fee_shares[k]
            fee = f" + {fmt(y.fee_shares[k])} management fee added back" if y.fee_shares[k] else ""
            led.put(f"{n}.need.{who}", need, f"{INTEREST_NAMES[who]}: income needed to reach its target, {n}",
                    f"{fmt(y.targets[k])} target − ({fmt(b)} beginning capital + {fmt(c)} paid in − {fmt(d)} paid out){fee}",
                    ["T7", "704b"], [f"{n}.target.{who}"])
            label, refs = f"{INTEREST_NAMES[who]}: share of each {n} item", [f"{n}.need.{who}", f"{n}.net.shared"]
            two = y.method == "deductions_first"
            if who == GP_CAPITAL:
                how, refs = f"Always its share of all commitments, {pct(y.income_shares[k])} of every shared item.", ["in.pct.gp"]
            elif two:
                label = f"{INTEREST_NAMES[who]}: share of {n} income and gains"
                how = "Some targets rise and others fall this year, so there are two percentages. This one is for income and gains. "
                how += ("This target falls, so it takes none." if y.exact_needs[k] < 0 else
                        "It splits what the general partner's own investment leaves among the interests whose targets rise.")
            elif y.method == "even":
                how = "The year's shared items net to zero for everyone, so commitments are used."
            else:
                how = f"{fmt_cents(y.exact_needs[k])} needed before rounding ÷ {fmt(net)} shared net income"
            led.put(f"{n}.share.{who}", y.income_shares[k], label, how, ["T7", "704b-net"], refs, "pct")
            if two and who != GP_CAPITAL:
                led.put(f"{n}.dshare.{who}", y.deduction_shares[k], f"{INTEREST_NAMES[who]}: share of {n} losses and deductions",
                        "The second percentage. Interests whose targets fall take the losses and deductions they need first. "
                        "The others share the rest.", ["T7"], [f"{n}.need.{who}"], "pct")
        self.warn(y, shared)
        for it in y.items:
            for k, who in enumerate(INTERESTS):
                if it.kind == "fee":
                    if it.shares[k]:
                        led.put(f"{n}.a.{it.key}.{who}", it.shares[k], f"{INTEREST_NAMES[who]}: {n} {it.label.lower()}",
                                f"{pct(led.value(f'in.lp_pct.{who}'))} of the {fmt(-it.amount)} fee", ["T4", "T9"],
                                [f"{n}.item.fee", f"in.lp_pct.{who}"])
                    continue
                share, cid = y.income_shares[k], f"{n}.share.{who}"
                if it.amount < 0 and f"{n}.dshare.{who}" in led.cells:
                    share, cid = y.deduction_shares[k], f"{n}.dshare.{who}"
                led.put(f"{n}.a.{it.key}.{who}", it.shares[k], f"{INTEREST_NAMES[who]}: {n} {it.label}",
                        f"{pct(share, 6)} × {fmt(it.amount)}", ["704b-net", "702", "T9"],
                        [f"{n}.item.{it.key}", cid])

    def warn(self, y, shared):
        """Say so when the carried interest's share is out of line with the deal.

        Its normal ceiling is the carry rate times what the general partner's own investment leaves. A profitable
        year can pass that during the catch-up, as the deal intends. The share is out of line if it passes the
        ceiling in a loss year, or in a profitable year whose losses cancel more than half of the income (a display
        choice), or if the year needed two percentages.
        """
        s, n, k = self.s, y.year, INTERESTS.index("gp_carry")
        gains, losses = sum((i.amount for i in shared if i.amount > 0), ZERO), -sum((i.amount for i in shared if i.amount < 0), ZERO)
        net, own = gains - losses, y.income_shares[INTERESTS.index(GP_CAPITAL)]
        usual = s.carry * (1 - own)
        on_income, on_losses = y.income_shares[k], y.deduction_shares[k]
        if not on_income and not on_losses:
            return
        two = y.method == "deductions_first"
        if not two and not (on_income > usual + Decimal("1e-9") and net * 2 < gains):
            return
        year = f"The year has {fmt(gains)} of income and gains and {fmt(losses)} of losses and deductions."
        end = "The engine follows the fund's terms as written. Agreements differ on such years (see Limits)."
        if two:
            self.year_notes[n] = (
                f"Unusual shares in {n}. {year} Some partners' targets rise and others fall, so there are two percentages, not one. "
                f"The carried interest takes {pct(on_income, 1)} of the income and gains and {pct(on_losses, 1)} of the losses and "
                f"deductions. {end}")
        else:
            self.year_notes[n] = (f"Unusual shares in {n}. {year} The one-percentage rule gives the carried interest "
                                  f"{pct(on_income, 1)} of every item, income and losses alike. Its usual ceiling is {pct(usual, 1)}. {end}")

    def schedule_k(self, y):
        led, n = self.led, y.year
        for box, kinds, label, rules in BOXES:
            items = [i for i in y.items if i.kind in kinds]
            if not items:
                continue
            sign = -1 if box == "13" else 1
            if box == "13" and any(self.box13(n, p).endswith("ZZ") for p in PARTNERS):
                rules = ["K1-13AE", "K1-13ZZ", "702"]
            if sign < 0:
                led.put(f"{n}.K.{box}", -y.total(*kinds), f"Schedule K, {n}: {label}",
                        " + ".join(fmt(-i.amount) for i in items) + ". Deductions are reported as positive amounts.",
                        rules, [f"{n}.item.{i.key}" for i in items])
            else:
                led.sum(f"{n}.K.{box}", f"Schedule K, {n}: {label}", [f"{n}.item.{i.key}" for i in items], rules, y.total(*kinds))
            for p in PARTNERS:
                refs = [f"{n}.a.{i.key}.{INTERESTS[k]}" for i in items for k in OF_PARTNER[p]
                        if f"{n}.a.{i.key}.{INTERESTS[k]}" in led.cells]
                total = sum((y.total(*kinds, interest=k) for k in OF_PARTNER[p]), ZERO)
                if sign < 0:
                    code = deduction_code(n, self.facts[p]["individual"])
                    led.put(self.box13(n, p), -total, f"{NAMES[p]}, {n}, box 13 code {code}: {label}",
                            " + ".join(fmt(-led.value(r)) for r in refs) + ". Deductions are reported as positive amounts.",
                            [f"K1-13{code}", "702"], refs)
                else:
                    led.sum(f"{n}.k1.{p}.{box}", f"{NAMES[p]}, {n}, box {box}: {label}", refs, rules, total)

    def box13(self, year, p):
        return f"{year}.k1.{p}.13{deduction_code(year, self.facts[p]['individual'])}"

    def capital(self, y, prev):
        led, n = self.led, y.year
        begin, end = by_partner(y.beginning), by_partner(y.ending)
        for p in PARTNERS:
            if prev:
                led.sum(f"{n}.L.{p}.begin", f"{NAMES[p]}: capital account, beginning of {n}", [f"{prev.year}.L.{p}.end"],
                        ["K1-L"], begin[p])
            else:
                led.put(f"{n}.L.{p}.begin", ZERO, f"{NAMES[p]}: capital account, beginning of {n}", "The fund started this year.", ["K1-L"])
            led.sum(f"{n}.L.{p}.contributed", f"{NAMES[p]}: capital contributed during {n}", [f"{n}.contrib.{p}"], ["K1-L"])
            plus = [f"{n}.k1.{p}.{b}" for b in ("1", "5", "6a", "9a") if f"{n}.k1.{p}.{b}" in led.cells]
            minus = [self.box13(n, p)] if self.box13(n, p) in led.cells else []
            income = sum((sum((i.shares[k] for i in y.items), ZERO) for k in OF_PARTNER[p]), ZERO)
            led.sum(f"{n}.L.{p}.income", f"{NAMES[p]}: {n} net income (loss)", plus, ["K1-L", "704b-cap"], income, minus)
            led.sum(f"{n}.L.{p}.distributed", f"{NAMES[p]}: withdrawals and distributions, {n}", [f"{n}.dist.{p}"], ["K1-L"])
            led.sum(f"{n}.L.{p}.end", f"{NAMES[p]}: capital account, end of {n}",
                    [f"{n}.L.{p}.begin", f"{n}.L.{p}.contributed", f"{n}.L.{p}.income"], ["K1-L", "704b-cap"], end[p],
                    [f"{n}.L.{p}.distributed"])
            whole = sum(y.ending, ZERO)
            if whole:
                led.put(f"{n}.J.{p}", end[p] / whole, f"{NAMES[p]}: share of fund capital, end of {n}",
                        f"{fmt(end[p])} ÷ {fmt(whole)}", ["K1-L"], [f"{n}.L.{p}.end"], "pct")

    def boxes(self, y, p):
        led, n = self.led, y.year
        filled = [self.box13(n, p) if b == "13" else f"{n}.k1.{p}.{b}" for b, *_ in BOXES]
        out = {c.rsplit(".", 1)[1]: c for c in filled if c in led.cells and led.value(c)}
        if y.distribution:
            code = cash_code(n, self.facts[p]["services"])
            what = "cash distributions to a partner that performs services" if code == "F" else "cash distributions"
            paid = [f"{n}.w.carry", f"{n}.w.own"] if p == GP and led.value(f"{n}.w.carry") else [f"{n}.w.own" if p == GP else f"{n}.dist.{p}"]
            out["19" + code] = led.sum(f"{n}.k1.{p}.19{code}", f"{NAMES[p]}, {n}, box 19 code {code}: {what}", paid,
                                       ["K1-19F" if code == "F" else "K1-19"] + (["1446d"] if p == "foreign" else []),
                                       led.value(f"{n}.dist.{p}"))
        parts = [f"{n}.k1.{p}.{b}" for b in ("5", "6a") if f"{n}.k1.{p}.{b}" in led.cells]
        if any(led.value(c) for c in parts):
            out["20A"] = led.sum(f"{n}.k1.{p}.20A", f"{NAMES[p]}, {n}, box 20 code A: investment income", parts, ["K1-20A"])
        business = f"{n}.k1.{p}.1"
        if business in led.cells and led.value(business):
            if p == "endowment":
                out["20V"] = led.sum(f"{n}.k1.{p}.20V", f"Endowment, {n}, box 20 code V: unrelated business taxable income",
                                     [business], ["512c", "512b"])
            if p == GP:
                out["14A"] = led.sum(f"{n}.k1.{p}.14A", f"General partner, {n}, box 14 code A: self-employment earnings",
                                     [business], ["SE"])
        return out

    # ---------------------------------------------------------------- foreign partner
    def foreign(self, y):
        s, led, n = self.s, self.led, y.year
        business, dividends = f"{n}.k1.foreign.1", f"{n}.k1.foreign.6a"
        corp = s.foreign_type == "corporation"
        rate = tax.RATE_1446[s.foreign_type]
        lines = ("4a, 4d and 5a", "Form 1120-F") if corp else ("4e, 4h and 5b", "Form 1040-NR")
        led.sum(f"{n}.eci", f"Foreign investor: effectively connected taxable income, {n}",
                [business] if business in led.cells else [], ["1446", "875"])
        ecti = led.value(f"{n}.eci")
        t1446 = tax.withholding_1446(ecti, s.foreign_type)
        led.put(f"{n}.t1446", t1446, f"Foreign investor: section 1446 tax withheld, {n}",
                f"{pct(rate, 0)} × {fmt(ecti)}", ["1446", "1446d", "T9"], [f"{n}.eci"])
        led.sum(f"{n}.fdap", f"Foreign investor: US dividends subject to 30% withholding, {n}",
                [dividends] if dividends in led.cells else [], ["1441"])
        t1441 = tax.withholding_1441(led.value(f"{n}.fdap"), s.dividend_withholding_rate)
        led.put(f"{n}.t1441", t1441, f"Foreign investor: dividend tax withheld, {n}",
                f"{pct(s.dividend_withholding_rate, 1)} × {fmt(led.value(f'{n}.fdap'))}", ["1441", "T9"],
                [f"{n}.fdap", "in.dividend_withholding_rate"])
        net = led.value(f"{n}.dist.foreign") - t1446 - t1441
        if net < 0:
            raise Unsupported("withholding_exceeds_cash", f"In {n} the tax withheld for the foreign investor "
                              f"({fmt(t1446 + t1441)}) is more than its share of the cash paid out. A real agreement would treat "
                              "the difference as a loan or an extra capital call. Version 1 does not model that.", "1446d")
        led.sum(f"{n}.netcash", f"Foreign investor: cash received after withholding, {n}", [f"{n}.dist.foreign"], ["1446d"], net,
                [f"{n}.t1446", f"{n}.t1441"])
        gain = f"{n}.k1.foreign.9a"
        rows = [["", "Effectively connected business income (from Carwash LLC)", f"{n}.eci"]]
        if gain in led.cells:
            rows.append(["", "Capital gain: not effectively connected", gain])
        if dividends in led.cells:
            rows.append(["", "US dividends: not effectively connected, taxed by withholding", f"{n}.fdap"])
        if f"{n}.k1.foreign.5" in led.cells:
            rows.append(["", "Bank interest: exempt from the 30% tax", f"{n}.k1.foreign.5"])
        self.k1[n]["foreign"]["statements"] += [
            {"title": "Effectively connected income statement", "rows": rows, "rules": ["875", "864b", "1441"],
             "note": "A real package would give this on Schedule K-3."},
            {"title": "Section 1446 withholding (Forms 8804 and 8805)",
             "rows": [["8805, line 9", "Effectively connected taxable income", f"{n}.eci"],
                      ["8805, line 10", f"Tax credit: {pct(rate, 0)} of that income", f"{n}.t1446"]],
             "rules": ["1446", "1446-tier", "1446d"],
             "note": f"Also Form 8804, lines {lines[0]}. The investor claims the credit on {lines[1]}. Installments are due on "
                     "the 15th day of the 4th, 6th, 9th and 12th months of the fund's year."},
            {"title": "From distribution to cash in hand",
             "rows": [["", "Distributions (box 19)", f"{n}.dist.foreign"], ["", "Less section 1446 tax", f"{n}.t1446"],
                      ["", "Less tax on dividends", f"{n}.t1441"], ["", "Cash received", f"{n}.netcash"]],
             "rules": ["1446d", "1441"], "note": "The dividend tax is reported on Form 1042-S, not on the K-1."},
        ]

    # ---------------------------------------------------------------- carried interest
    def carried(self, y):
        led, n = self.led, y.year
        gains = [i for i in y.items if i.kind.startswith("gain")]
        cap, api = INTERESTS.index(GP_CAPITAL), 5
        nine = f"{n}.k1.gp.9a"
        led.sum(f"{n}.A1", f"Worksheet A line 1, {n}: net long-term gain from box 9a", [nine] if nine in led.cells else [], ["1061-A"])
        led.put(f"{n}.A2", ZERO, f"Worksheet A line 2, {n}: gains outside section 1061", "The model has no section 1231, section 1256 or other excluded gain.", ["1061-A"])
        led.sum(f"{n}.A3", f"Worksheet A line 3, {n}: gain on the general partner's own investment",
                [f"{n}.a.{i.key}.gp_capital" for i in gains], ["1061-cap"], y.total("gain_over_3", "gain_1_to_3", interest=cap))
        short = [f"{n}.a.{i.key}.gp_carry" for i in gains if i.kind == "gain_1_to_3"]
        a = tax.worksheet_a(led.value(f"{n}.A1"), led.value(f"{n}.A3"), y.total("gain_1_to_3", interest=api))
        led.sum(f"{n}.A4", f"Worksheet A line 4, {n}: one-year share amount", [f"{n}.A1"], ["1061-A", "1061"], a[4], [f"{n}.A2", f"{n}.A3"])
        led.sum(f"{n}.A5", f"Worksheet A line 5, {n}: part held three years or less", short, ["1061-A", "holding"], a[5])
        led.put(f"{n}.A6", ZERO, f"Worksheet A line 6, {n}: lookthrough adjustment", "No carried interest is sold.", ["1061-A"])
        led.sum(f"{n}.A7", f"Worksheet A line 7, {n}: three-year share amount", [f"{n}.A4"], ["1061-A", "1061"], a[7], [f"{n}.A5", f"{n}.A6"])
        b = tax.worksheet_b(a[4], a[7])
        zero = "The model has no sale or transfer of the carried interest itself."
        led.sum(f"{n}.B1", f"Worksheet B line 1, {n}: one-year share amount", [f"{n}.A4"], ["1061-B"], b[1])
        led.put(f"{n}.B2", b[2], f"Worksheet B line 2, {n}: one-year disposition amount", zero, ["1061-B"])
        led.put(f"{n}.B3", b[3], f"Worksheet B line 3, {n}: one-year gain amount", f"{fmt(b[1])} + {fmt(b[2])}, not less than zero", ["1061-B", "1061"], [f"{n}.B1", f"{n}.B2"])
        led.sum(f"{n}.B4", f"Worksheet B line 4, {n}: three-year share amount", [f"{n}.A7"], ["1061-B"], b[4])
        led.put(f"{n}.B5", b[5], f"Worksheet B line 5, {n}: three-year disposition amount", zero, ["1061-B"])
        led.put(f"{n}.B6", b[6], f"Worksheet B line 6, {n}: three-year gain amount", f"{fmt(b[4])} + {fmt(b[5])}, not less than zero", ["1061-B", "1061"], [f"{n}.B4", f"{n}.B5"])
        led.put(f"{n}.B7", b[7], f"Worksheet B line 7, {n}: recharacterization amount", f"{fmt(b[3])} − {fmt(b[6])}, not less than zero. Long-term gain that becomes short-term.", ["1061-B", "1061"], [f"{n}.B3", f"{n}.B6"])
        led.put(f"{n}.B8", b[8], f"Worksheet B line 8, {n}: section 1061(d) amount", zero, ["1061-B"])
        led.sum(f"{n}.B9", f"Worksheet B line 9, {n}: adjustment to Form 8949", [f"{n}.B7", f"{n}.B8"], ["1061-B"], b[9])
        gap = tax.TOP_ORDINARY - tax.TOP_LONG_TERM
        led.put(f"{n}.cost1061", (b[9] * gap).quantize(Decimal(1), ROUND_HALF_UP), f"What the three-year rule could cost in federal tax, {n}",
                f"{fmt(b[9])} × ({pct(tax.TOP_ORDINARY, 0)} − {pct(tax.TOP_LONG_TERM, 0)}), at top rates", ["rates", "1061"], [f"{n}.B9"])
        if not gains:
            return
        ws_a = [(1, "Net long-term capital gain (loss) from box 9a"), (2, "Gains not subject to section 1061 under Reg. 1.1061-4(b)(7)"),
                (3, "Capital interest gains (losses) included in line 1"), (4, "API one-year distributive share amount"),
                (5, "Part of line 4 that is not long-term if three years replaces one year"), (6, "Lookthrough rule adjustment"),
                (7, "API three-year distributive share amount")]
        ws_b = [(1, "API one-year distributive share amount"), (2, "API one-year disposition amount"), (3, "One-year gain amount"),
                (4, "API three-year distributive share amount"), (5, "API three-year disposition amount"), (6, "Three-year gain amount"),
                (7, "Recharacterization amount (treated as short-term)"), (8, "Section 1061(d) recharacterization amount"),
                (9, "Section 1061 adjustment to Form 8949")]
        self.k1[n]["gp"]["boxes"]["20AM"] = "stmt"
        self.k1[n]["gp"]["statements"] += [
            {"title": "Section 1061 Worksheet A (from the fund)", "rows": [[str(k), t, f"{n}.A{k}"] for k, t in ws_a],
             "rules": ["1061", "1061-A", "1061-cap"], "note": "Box 20, code AM. Lines follow the IRS worksheet. Wording is shortened."},
            {"title": "Section 1061 Worksheet B (completed by the owner)", "rows": [[str(k), t, f"{n}.B{k}"] for k, t in ws_b],
             "rules": ["1061", "1061-B", "1061-de"],
             "note": "Form 8949: add line 9 to short-term gain (Part I) and subtract it from long-term gain (Part II), each labeled "
                     "'Section 1061 Adjustment'. Lines 10 and 11 cover collectibles and section 1250 gain, which this fund does not have."},
            {"title": "What the three-year rule could cost", "rows": [["", "Extra federal tax at top rates", f"{n}.cost1061"]],
             "rules": ["rates"], "note": "An illustration, not a tax computation."},
        ]

    # ---------------------------------------------------------------- partner notes
    def notes(self, y):
        led, n = self.led, y.year
        at = lambda c: c if c in led.cells else None
        for p in PARTNERS:  # statements that explain a box come first, in box order
            self.k1[n][p]["statements"][:0] = self.box_statements(y, p)
        rows = [["", "Box 13 AE: no regular-tax deduction for an individual", at(f"{n}.k1.us_individual.13AE")],
                ["20 A", "Investment income", at(f"{n}.k1.us_individual.20A")]]
        self.k1[n]["us_individual"]["statements"].append(
            {"title": "What the individual should know", "rows": [r for r in rows if r[2]][:1],
             "rules": ["67h"] * bool(rows[0][2]) + ["SE", "1411"],
             "note": "Box 14 is empty because a limited partner's share is not self-employment income. Investment income may also "
                     "bear the 3.8% net investment income tax, which is computed on the partner's own return."})
        rows = [["20 V", "Unrelated business taxable income from Carwash LLC", at(f"{n}.k1.endowment.20V")],
                ["", "Excluded: interest", at(f"{n}.k1.endowment.5")], ["", "Excluded: dividends", at(f"{n}.k1.endowment.6a")],
                ["", "Excluded: capital gain", at(f"{n}.k1.endowment.9a")]]
        self.k1[n]["endowment"]["statements"].append(
            {"title": "Unrelated business taxable income statement", "rows": [r for r in rows if r[2]], "rules": ["512c", "512b"],
             "note": "Taxable to the endowment whether or not the cash was paid out. The $1,000 specific deduction and any offset "
                     "from other activities happen on its own Form 990-T."})
        self.k1[n]["us_corp"]["statements"].append(
            {"title": "What the corporation should know",
             "rows": [r for r in [["", "Box 6a: may qualify for the dividends received deduction", at(f"{n}.k1.us_corp.6a")],
                                  ["", "Box 13 AE: generally deductible by a corporation", at(f"{n}.k1.us_corp.13AE")]] if r[2]],
             "rules": ["243", "K1-13AE"], "note": "Section 1061 and the net investment income tax do not apply to this partner."})
        if at(f"{n}.k1.gp.14A"):
            self.k1[n]["gp"]["statements"].append(
                {"title": "Self-employment earnings", "rows": [["14 A", "Share of business income as a general partner", f"{n}.k1.gp.14A"]],
                 "rules": ["SE", "1061-de"], "note": "Includes the carried interest's share of Carwash LLC income."})

    def box_statements(self, y, p):
        """The statements behind box 13 code ZZ and the general partner's box 19."""
        led, n, out = self.led, y.year, []
        boxes = self.k1[n][p]["boxes"]
        if "13ZZ" in boxes:
            paid = {kind: -sum((y.total(kind, interest=k) for k in OF_PARTNER[p]), ZERO) for kind in ("fee", "expense")}
            words = {"fee": "management fees", "expense": "fund expenses"}
            parts = " and ".join(f"{fmt(v)} of {words[k]}" for k, v in paid.items() if v)
            label = " and ".join(words[k] for k, v in paid.items() if v)
            out.append({
                "title": "Box 13, code ZZ: fees and expenses", "rows": [["13 ZZ", label[0].upper() + label[1:], boxes["13ZZ"]]],
                "rules": ["K1-13ZZ", "67h"],
                "note": f"This is the partner's share: {parts}. It is not deductible on a federal individual return (section 67(h)), "
                        "but it still lowers the partner's basis in the fund. It may matter on some state returns: California's 2025 "
                        "instructions say it does not follow the federal suspension. Code ZZ is used because the draft 2026 Form 1065 "
                        "instructions (December 14, 2026) describe code AE only for \"partners other than individuals.\" Recheck this "
                        "when the final instructions are out."})
        if p == GP and y.distribution:
            box = "19" + cash_code(n, self.facts[p]["services"])
            why = ("All of it is in code F because this partner provides services to the fund. The Form 1065 instructions (2025, and the "
                   "draft of December 14, 2026) keep code A for \"partners not providing services to the partnership.\" The partner "
                   "instructions can be read more narrowly, as cash paid for the services, so the two parts are shown. Neither text names "
                   "carried interest. Recheck this when the final 2026 instructions are out." if box == "19F" else
                   "All of it is in code A because code F did not exist before the 2025 form.")
            out.append({"title": f"Box 19, code {box[2]}: the two parts of the cash", "rules": ["K1-19F", "K1-19"], "note": why,
                        "rows": [["", "Carried interest", f"{n}.w.carry"], ["", "On its own 2% investment", f"{n}.w.own"],
                                 [f"19 {box[2]}", "Total in box 19", boxes[box]]]})
        return out

    # ---------------------------------------------------------------- tie-outs
    def checks(self, y, prev):
        s, led, n = self.s, self.led, y.year
        out = self.ties[n] = []

        def tie(title, why, left_label, left, right_label, right):
            """left and right are [(sign, cell id)]; both totals are recomputed from the ledger."""
            total = lambda parts: sum((sign * led.value(c) for sign, c in parts), ZERO)
            a, b = total(left), total(right)
            k = len(out)
            words = lambda parts: " ".join(f"{'+' if sg > 0 else '−'} {fmt(led.value(c))}" for sg, c in parts).lstrip("+ ") or "$0"
            led.put(f"{n}.tie{k}.a", a, left_label, words(left), [], [c for _, c in left])
            led.put(f"{n}.tie{k}.b", b, right_label, words(right), [], [c for _, c in right])
            out.append({"title": title, "why": why, "a": f"{n}.tie{k}.a", "b": f"{n}.tie{k}.b", "ok": a == b})

        plus = lambda *ids: [(1, i) for i in ids if i in led.cells]
        led.put(f"{n}.cash.spent", y.calls["investments"] + y.calls["expenses"] + y.calls["fee"], f"{n} purchases, expenses and fee",
                f"{fmt(y.calls['investments'])} + {fmt(y.calls['expenses'])} + {fmt(y.calls['fee'])}", ["T3", "T4", "T5"])
        led.put(f"{n}.cash.received", y.cash["received"] + y.cash["sales"], f"{n} cash received from investments",
                f"{fmt(y.cash['received'])} income in cash + {fmt(y.cash['sales'])} sale proceeds", ["T3"])
        opening = [(1, f"{prev.year}.book.cash")] if prev else []
        tie("Cash", "Every dollar that came in went out or is still in the bank.", "Opening cash + paid in + received",
            opening + plus(f"{n}.contrib.total", f"{n}.cash.received"), "Spent + paid out + closing cash",
            plus(f"{n}.cash.spent", f"{n}.dist.total", f"{n}.book.cash"))
        tie("Waterfall", "The steps add up to the cash paid out.", "All waterfall steps",
            plus(f"{n}.w.own", f"{n}.w.lp", f"{n}.w.carry"), "Cash paid out", plus(f"{n}.dist.total"))
        tie("Partners' distributions", "Box 19 on the five K-1s adds up to the cash paid out.", "Five K-1s",
            plus(*[self.k1[n][p]["boxes"][b] for p in PARTNERS for b in ("19A", "19F") if b in self.k1[n][p]["boxes"]]),
            "Cash paid out", plus(f"{n}.dist.total"))
        for box, _, label, _ in BOXES:
            if f"{n}.K.{box}" in led.cells and box != "6b":
                each = [self.box13(n, p) if box == "13" else f"{n}.k1.{p}.{box}" for p in PARTNERS]
                codes = " and ".join(sorted({c[-2:] for c in each})) if box == "13" else ""
                tie(f"Box {box}", f"{label}: the five K-1s add up to Schedule K.", f"Five K-1s, code {codes}" if codes else "Five K-1s",
                    plus(*each), "Schedule K", plus(f"{n}.K.{box}"))
        tie("Capital and assets", "The five capital accounts equal the book value of what the fund owns.", "Five capital accounts",
            plus(*[f"{n}.L.{p}.end" for p in PARTNERS]), "Book value of assets", plus(f"{n}.nav"))
        for p in PARTNERS:
            targets = [f"{n}.target.{INTERESTS[k]}" for k in OF_PARTNER[p]]
            tie(f"Target: {NAMES[p]}", "Ending capital equals what the partner would receive in a sale at book value.",
                "Ending capital", plus(f"{n}.L.{p}.end"), "Target", plus(*targets))
        near = lambda title, why, left, right, slack=0: out.append(
            {"title": title, "why": why, "a": left, "b": right, "ok": abs(led.value(left) - led.value(right)) <= slack})
        # Recompute the withholding from the K-1 boxes and the statutory rates, not from the engine's own tax figures.
        rate = Decimal("0.21") if s.foreign_type == "corporation" else Decimal("0.37")
        box = lambda b: led.value(f"{n}.k1.foreign.{b}") if f"{n}.k1.foreign.{b}" in led.cells else ZERO
        led.sum(f"{n}.withheld", f"Foreign investor: box 19 less cash received, {n}", [f"{n}.dist.foreign"], ["1446d", "1441"], None, [f"{n}.netcash"])
        led.put(f"{n}.withheld.proof", dollars(rate * box("1")) + dollars(s.dividend_withholding_rate * box("6a")),
                f"Foreign investor: withholding worked out from the K-1, {n}",
                f"{pct(rate, 0)} × {fmt(box('1'))} in box 1 + {pct(s.dividend_withholding_rate, 1)} × {fmt(box('6a'))} in box 6a", ["1446", "1441", "T9"],
                [i for i in (f"{n}.k1.foreign.1", f"{n}.k1.foreign.6a") if i in led.cells])
        near("Foreign investor's withholding", "The gap between box 19 and the cash received equals the two rates applied to boxes 1 and 6a.",
             f"{n}.withheld", f"{n}.withheld.proof")
        sold = [i for i in s.investments if i.sale_year == n and f"{n}.a.gain:{i.id}.gp_carry" in led.cells]
        if sold and led.value(f"{n}.B3") > 0 and led.value(f"{n}.A7") >= 0 and led.value(f"{n}.A5") >= 0:
            # Bought January 1 and sold December 31, so three years or less means a sale within two calendar years of purchase.
            young = [f"{n}.a.gain:{i.id}.gp_carry" for i in sold if i.sale_year - i.buy_year <= 2]
            led.sum(f"{n}.proof1061", f"Carried interest: gain on investments held three years or less, {n}", young, ["holding", "1061"])
            near("Section 1061", "The gain that turns short-term equals the carried interest's gain on investments held three years or less, "
                 "picked out by purchase and sale year.", f"{n}.B7", f"{n}.proof1061")
        # The limited partners differ only in size, so each one's part of every item must follow its commitment.
        # The general partner's own investment must have its commitment share of every shared item (T7).
        lp_total, widest = sum(s.lp_commitments, ZERO), None
        everyone, own = lp_total + s.commitments[GP], INTERESTS.index(GP_CAPITAL)
        for i in y.items:
            of_lps = sum(i.shares[:4], ZERO)
            rows = [(k, p, NAMES[p], of_lps, f"in.lp_pct.{p}", s.commitments[p] / lp_total) for k, p in enumerate(LPS)]
            if i.kind != "fee":
                rows.append((own, GP_CAPITAL, INTEREST_NAMES[GP_CAPITAL], i.amount, "in.pct.gp", s.commitments[GP] / everyone))
            for k, who, name, total, share_id, share in rows:
                gap = abs(i.shares[k] - dollars(total * share))
                if widest is None or gap > widest[0]:
                    widest = (gap, i, who, name, total, share_id, share)
        if widest:
            _, i, who, name, total, share_id, share = widest
            label = i.label.lower() if i.kind in ("interest", "expense", "fee") else i.label
            led.put(f"{n}.evenproof", dollars(total * share), f"{name}: commitment share of {n} {label}",
                    f"{pct(share)} × {fmt(total)}", ["T7", "704b-net"], [share_id])
            near("Shares by commitment", "The general partner's own investment has its commitment share of every shared item, and each limited "
                 f"partner has its commitment share of the limited partners' part, within $5. The widest gap this year: {name}, {label}.",
                 f"{n}.a.{i.key}.{who}", f"{n}.evenproof", 5)
        # An independent look at the preferred return: compound every LP cash flow at 8% instead of tracking balances.
        rate, fv = 1 + s.preferred_return, ZERO
        for yy in self.years:
            if yy.year <= n:
                age = n - yy.year
                paid_in = yy.contributions[0] + yy.contributions[1] + yy.contributions[2] + yy.contributions[3]
                fv += paid_in * rate ** (age + 1) - (yy.tiers.capital + yy.tiers.preferred) * rate ** age
        owed = y.after.unreturned + y.after.unpaid_preferred
        led.put(f"{n}.prefcheck", owed, f"{n} capital and preferred return still owed", f"{fmt(y.after.unreturned)} + {fmt(y.after.unpaid_preferred)}",
                ["T6"], [f"{n}.w.capital_after", f"{n}.w.pref_after"])
        allowed = Decimal(len([v for v in s.years if v <= n]))
        led.put(f"{n}.prefproof", fv.quantize(Decimal(1), ROUND_HALF_UP), f"{n} proof: every cash flow compounded at {pct(s.preferred_return, 2)}",
                "Each year's cash paid in, compounded from January 1, less steps 1 and 2 cash, compounded from December 31. This does not use "
                "the engine's running balances.", ["T6"])
        out.append({"title": "Preferred return proof", "why": "Compounding each cash flow separately gives the same amount owed, within "
                    "$1 a year of rounding.", "a": f"{n}.prefcheck", "b": f"{n}.prefproof", "ok": abs(owed - fv) <= allowed})
        a = y.after
        caught_up = a.catch_up_paid == a.catch_up_target(a.preferred_paid)  # new capital can restart the catch-up
        if a.split_paid > 0 and s.catch_up and caught_up:
            led.put(f"{n}.carrypaid", a.carry_paid, "Carried interest paid to date", f"{fmt(a.catch_up_paid_gp)} catch-up + {fmt(a.split_paid_gp)} split", ["T6"], [f"{n}.w.carry"])
            profit = a.lp_paid + a.carry_paid - (a.contributed - a.unreturned)
            led.put(f"{n}.carrytarget", (s.carry * profit).quantize(Decimal(1), ROUND_HALF_UP), "Carried interest share of all profit paid to date",
                    f"{pct(s.carry, 1)} × {fmt(profit)} paid out beyond capital returned", ["T6"], ["in.carry"])
            out.append({"title": "Carried interest", "why": f"After the catch-up, the general partner has {pct(s.carry, 1)} of all profit paid, "
                        "within $2 of rounding.", "a": f"{n}.carrypaid", "b": f"{n}.carrytarget",
                        "ok": abs(a.carry_paid - s.carry * profit) <= 2})

    def lifetime(self):
        led, first, last = self.led, self.years[0].year, self.years[-1].year
        ys = [y.year for y in self.years]
        for p in PARTNERS:
            led.sum(f"life.in.{p}", f"{NAMES[p]}: cash paid in, {first} to {last}", [f"{n}.contrib.{p}" for n in ys], ["T2"])
            led.sum(f"life.out.{p}", f"{NAMES[p]}: distributions, {first} to {last}", [f"{n}.dist.{p}" for n in ys], ["T6"])
            led.sum(f"life.income.{p}", f"{NAMES[p]}: net income on K-1s (item L), {first} to {last}", [f"{n}.L.{p}.income" for n in ys], ["K1-L"])
            led.sum(f"life.proof.{p}", f"{NAMES[p]}: distributions + ending capital − cash paid in", [f"life.out.{p}", f"{last}.L.{p}.end"],
                    ["704b-cap"], led.value(f"life.income.{p}"), [f"life.in.{p}"])

    # ---------------------------------------------------------------- the lead picture
    def dollar(self):
        """Follow one dollar of the largest sale through the waterfall and onto each K-1."""
        led = self.led
        sales = [(y, i) for y in self.years for i in self.s.investments if i.sale_year == y.year and i.sale_price]
        if not sales:
            return None
        y, inv = max(sales, key=lambda x: (x[1].id == "software", x[1].sale_price))
        n, t = y.year, y.tiers
        item = y.item(f"gain:{inv.id}")
        gain = item.amount if item else ZERO
        shares = by_partner(item.shares) if item else {p: ZERO for p in PARTNERS}
        by_tier = {"own": [ZERO] * 4 + [y.gp_capital_distribution],
                   "capital": split(t.capital, self.s.lp_commitments) + [ZERO],
                   "preferred": split(t.preferred, self.s.lp_commitments) + [ZERO],
                   "catch_up": split(t.catch_up_lp, self.s.lp_commitments) + [t.catch_up_gp],
                   "split": split(t.split_lp, self.s.lp_commitments) + [t.split_gp]}
        if item:
            led.sum(f"{n}.pic.gp", f"General partner: {n} {item.label}, both interests together",
                    [f"{n}.a.gain:{inv.id}.gp_capital", f"{n}.a.gain:{inv.id}.gp_carry"], ["K1-9a", "704b-cap"], shares[GP])
        # Tenths of a cent, split so each row adds to exactly $1.00 (or to the gain per dollar).
        tenths = lambda total, weights: [int(x) for x in split(total, weights)] if sum(weights) else [0] * len(weights)
        cash = by_partner(y.distributions)
        taxed = (gain / inv.sale_price * 1000).quantize(Decimal(1), ROUND_HALF_UP)
        sign = -1 if gain < 0 else 1
        return {
            "year": n, "investment": inv.name, "price": f"in.{inv.id}.price", "gain": f"{n}.item.gain:{inv.id}" if item else None,
            "held": "more than three years" if item and item.kind == "gain_over_3" else "one to three years",
            "tiers": [{"key": k, "label": short, "tenths": c} for (k, _, short), c in
                      zip(TIERS, tenths(Decimal(1000), [sum(by_tier[k]) for k, *_ in TIERS]))],
            "flows": {k: [str(int(v)) for v in row] for k, row in by_tier.items()},
            "paid": str(int(y.distribution)),
            "partners": [{"id": p, "name": NAMES[p], "cash": c, "gain": sign * g, "cash_cell": f"{n}.dist.{p}",
                          "gain_cell": (f"{n}.a.gain:{inv.id}.{p}" if p != GP else f"{n}.pic.gp") if item else None}
                         for p, c, g in zip(PARTNERS, tenths(Decimal(1000), [cash[p] for p in PARTNERS]),
                                            tenths(abs(taxed), [abs(shares[p]) for p in PARTNERS]))],
            "gain_tenths": int(taxed),
        }

    def export(self):
        years = [y.year for y in self.years]
        checks = [c for n in years for c in self.ties[n]]
        return {
            "ok": True, "checked": CHECKED, "years": years, "names": NAMES, "partners": self.facts,
            "investments": [{"id": i.id, "name": i.name, "kind": i.kind, "buy_year": i.buy_year, "sale_year": i.sale_year}
                            for i in self.s.investments],
            "terms": {"carry": str(self.s.carry), "catch_up": str(self.s.catch_up)},
            "dollar": self.dollar(), "waterfall": self.waterfall, "k1": self.k1, "ties": self.ties, "notes": self.year_notes,
            "tie_count": {"all": len(checks), "ok": sum(c["ok"] for c in checks)},
            "cells": self.led.export(),
        }


def build(raw):
    return Report(load(raw)).export()
