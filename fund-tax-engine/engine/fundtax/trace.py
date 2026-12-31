"""A ledger of displayed numbers. Each one records how it was made, which rule applies and
which other numbers it came from, so a reader can walk any figure back to an input."""

from decimal import Decimal

from .money import ZERO, fmt
from .rules import RULES


class Ledger:
    def __init__(self):
        self.cells = {}

    def put(self, cid, value, label, how, rules=(), refs=(), unit="usd"):
        if cid in self.cells:
            raise ValueError(f"duplicate number id {cid}")
        for r in rules:
            if r not in RULES:
                raise ValueError(f"unknown rule {r}")
        for x in refs:
            if x not in self.cells:
                raise ValueError(f"{cid} refers to {x}, which does not exist yet")
        self.cells[cid] = {"v": Decimal(value), "u": unit, "l": label, "h": how, "r": list(rules), "x": list(refs)}
        return cid

    def value(self, cid):
        return self.cells[cid]["v"]

    def input(self, cid, value, label, rules=(), unit="usd"):
        return self.put(cid, value, label, "An input to the model.", rules, unit=unit)

    def sum(self, cid, label, refs, rules=(), expect=None, minus=(), lead=""):
        """Add numbers already in the ledger. `expect` is the engine's own figure and must agree."""
        value = sum((self.value(r) for r in refs), ZERO) - sum((self.value(r) for r in minus), ZERO)
        if expect is not None and value != expect:
            raise AssertionError(f"{cid}: parts give {value}, engine has {expect}")
        parts = [fmt(self.value(r)) for r in refs]
        how = " + ".join(parts) if parts else "$0"
        how += "".join(f" − {fmt(self.value(r))}" for r in minus)
        how = f"{lead}{how} = {fmt(value)}" if len(parts) + len(minus) > 1 or lead else how
        return self.put(cid, value, label, how, rules, list(refs) + list(minus))

    def export(self):
        def text(cell):
            v = cell["v"]
            return format((v.quantize(Decimal("0.00000001")) + ZERO).normalize(), "f") if cell["u"] == "pct" else str(int(v))
        return {k: {**c, "v": text(c)} for k, c in self.cells.items()}
