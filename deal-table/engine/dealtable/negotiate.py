"""Where the two sides overlap, what extra price a structure needs, and what would close the deal."""

from dataclasses import dataclass
from decimal import Decimal

from .buyer import BuyerResult, highest_price, project
from .model import ASSETS, ELECTION, SHARES, STRUCTURES, Deal, blocked, check_deal, check_price
from .money import ZERO
from .seller import SellerResult, price_for_net, sell


@dataclass(frozen=True)
class Range:
    structure: str
    lowest: Decimal                 # least the sellers accept
    highest: Decimal | None         # most the buyer accepts

    @property
    def open(self) -> bool:
        return self.highest is not None and self.highest >= self.lowest

    @property
    def width(self) -> Decimal | None:
        return None if self.highest is None else self.highest - self.lowest


@dataclass(frozen=True)
class ExtraPrice:
    """Moving from a plain share purchase to another structure at the same headline price."""
    structure: str
    equal_price: Decimal            # price that leaves the sellers as well off as the share purchase
    extra: Decimal                  # equal price less the headline price
    extra_savings: Decimal          # added tax savings to the buyer, today's value
    buyer_gain: Decimal             # extra savings less extra price
    buyer_accepts: bool             # whether the buyer still earns the return it needs at the equal price

    @property
    def worth_it(self) -> bool:
        """The added tax savings are worth more than the extra price. The buyer may still refuse that price."""
        return self.buyer_gain > 0


def available(deal: Deal) -> list[str]:
    return [s for s in STRUCTURES if blocked(deal, s) is None]


def price_range(deal: Deal, structure: str) -> Range:
    return Range(structure, price_for_net(deal, structure, deal.walk_away), highest_price(deal, structure))


def ranges(deal: Deal) -> dict[str, Range]:
    check_deal(deal)
    found = {}
    for structure in available(deal):
        # The election and the asset purchase give the same federal numbers to both sides.
        if structure == ASSETS and ELECTION in found:
            twin = found[ELECTION]
            found[structure] = Range(ASSETS, twin.lowest, twin.highest)
        else:
            found[structure] = price_range(deal, structure)
    return found


@dataclass(frozen=True)
class Outcome:
    seller: SellerResult
    buyer: BuyerResult
    seller_accepts: bool
    buyer_accepts: bool
    extra: ExtraPrice | None

    @property
    def deal(self) -> bool:
        return self.seller_accepts and self.buyer_accepts


def outcomes(deal: Deal, price: Decimal) -> dict[str, Outcome]:
    check_deal(deal)
    check_price(deal, price)
    result = {}
    shares_seller = sell(deal, SHARES, price)
    shares_buyer = project(deal, SHARES, price)
    for structure in available(deal):
        seller = shares_seller if structure == SHARES else sell(deal, structure, price)
        buyer = shares_buyer if structure == SHARES else project(deal, structure, price)
        extra = None
        if structure != SHARES:
            equal = price_for_net(deal, structure, shares_seller.net)
            at_equal = project(deal, structure, equal, with_return=False)
            added = at_equal.pv_savings - shares_buyer.pv_savings
            extra = ExtraPrice(structure, equal, equal - price, added, added - (equal - price), at_equal.npv >= ZERO)
        result[structure] = Outcome(seller, buyer, seller.net >= deal.walk_away, buyer.npv >= ZERO, extra)
    return result


def ways_to_close(deal: Deal, price: Decimal, structure: str, found: dict[str, Range]) -> list[dict]:
    """Moves that would get both sides to yes, smallest change first."""
    here = found.get(structure)
    if here is not None and here.open and here.lowest <= price <= here.highest:
        return []
    moves = []
    for name, span in found.items():
        if not span.open:
            continue
        if span.lowest <= price <= span.highest:
            target = price
        else:
            target = span.lowest if price < span.lowest else span.highest
        if name == ASSETS and ELECTION in found and structure != ASSETS:
            continue                        # same result as the election, which is simpler to carry out
        moves.append({"structure": name, "price": target,
                      "changes_structure": name != structure, "changes_price": target != price})
    moves.sort(key=lambda m: (m["changes_structure"] + m["changes_price"], abs(m["price"] - price)))
    return moves[:2]
