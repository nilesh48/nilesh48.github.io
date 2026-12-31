"""Splitting the purchase price among the assets: the residual method.

IRC 1060(a); Treas. Reg. 1.1060-1(c)(2); Treas. Reg. 1.338-6(b) and (c)(1).
Classes I and II (cash and traded securities) are always zero here, because the deal is priced
free of cash and debt. The same split applies to an actual asset purchase and to a purchase with
a section 338(h)(10) election (Treas. Reg. 1.338(h)(10)-1(d)(2), (3)).
"""

from dataclasses import dataclass
from decimal import Decimal

from .model import Deal


@dataclass(frozen=True)
class Allocation:
    consideration: Decimal      # price plus operating liabilities taken over
    receivables: Decimal        # Class III
    inventory: Decimal          # Class IV
    equipment: Decimal          # Class V
    customer: Decimal           # Class VI
    goodwill: Decimal           # Class VII, the residual

    @property
    def intangibles(self) -> Decimal:
        return self.customer + self.goodwill

    @property
    def total(self) -> Decimal:
        return self.receivables + self.inventory + self.equipment + self.customer + self.goodwill


def allocate(deal: Deal, price: Decimal) -> Allocation:
    # Liabilities count on both sides: Treas. Reg. 1.338-4(b)(1)(ii) and 1.338-5(b)(1)(iii);
    # for an actual sale, Treas. Reg. 1.1001-2(a)(1).
    consideration = price + deal.payables
    left = consideration
    parts = []
    for value in (deal.receivables, deal.inventory, deal.equipment, deal.customer_intangibles):
        share = min(value, left)        # never above market value, Treas. Reg. 1.338-6(c)(1)
        parts.append(share)
        left -= share
    return Allocation(consideration, *parts, goodwill=left)
