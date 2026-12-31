"""Whole-fund distribution waterfall for the limited partners' share of cash (fund terms T6).

The engine runs it twice. One run posts whole dollars. The other (`whole=False`) keeps every
fraction of a dollar and is used only to work out each partner's percentage (fund terms T9).
"""

from dataclasses import dataclass, replace
from decimal import Decimal

from .money import ZERO, dollars


@dataclass(frozen=True)
class Tiers:
    """One distribution, by step. The LP amounts are for all limited partners together."""

    capital: Decimal = ZERO
    preferred: Decimal = ZERO
    catch_up_gp: Decimal = ZERO
    catch_up_lp: Decimal = ZERO
    split_gp: Decimal = ZERO
    split_lp: Decimal = ZERO

    @property
    def lp(self):
        return self.capital + self.preferred + self.catch_up_lp + self.split_lp

    @property
    def carry(self):
        return self.catch_up_gp + self.split_gp

    @property
    def total(self):
        return self.lp + self.carry


@dataclass(frozen=True)
class Waterfall:
    """Balances that carry from year to year. Every step is measured on running totals."""

    preferred_rate: Decimal
    carry: Decimal
    catch_up: Decimal
    contributed: Decimal = ZERO
    unreturned: Decimal = ZERO
    unpaid_preferred: Decimal = ZERO
    preferred_paid: Decimal = ZERO
    catch_up_paid: Decimal = ZERO
    catch_up_paid_gp: Decimal = ZERO
    split_paid: Decimal = ZERO
    split_paid_gp: Decimal = ZERO
    lp_paid: Decimal = ZERO
    whole: bool = True

    def _post(self, amount):
        return dollars(amount) if self.whole else amount

    @property
    def carry_paid(self):
        return self.catch_up_paid_gp + self.split_paid_gp

    def call(self, amount):
        return replace(self, contributed=self.contributed + amount, unreturned=self.unreturned + amount)

    def accrue(self):
        """One year of preferred return, compounded: the unpaid balance earns the return too.

        The terms round each year's return to a whole dollar (T9), so both runs do."""
        earned = dollars((self.unreturned + self.unpaid_preferred) * self.preferred_rate)
        return replace(self, unpaid_preferred=self.unpaid_preferred + earned), earned

    def catch_up_target(self, preferred_paid):
        """Total catch-up cash needed so that GP share = carry x (preferred + catch-up).

        If X is paid in catch-up and the GP takes c of it, then c*X = k*(P + X), so X = k*P / (c - k).
        """
        if not self.catch_up or not self.carry:
            return ZERO
        return self._post(self.carry * preferred_paid / (self.catch_up - self.carry))

    def distribute(self, amount):
        """Run one distribution through the four steps. Returns the new balances and the steps."""
        left = Decimal(amount)
        capital = min(left, self.unreturned)
        left -= capital
        preferred = min(left, self.unpaid_preferred)
        left -= preferred
        preferred_paid = self.preferred_paid + preferred

        room = max(ZERO, self.catch_up_target(preferred_paid) - self.catch_up_paid)
        catch_up = min(left, room)
        left -= catch_up
        catch_up_paid = self.catch_up_paid + catch_up
        catch_up_gp = self._post(self.catch_up * catch_up_paid) - self.catch_up_paid_gp

        split_paid = self.split_paid + left
        split_gp = self._post(self.carry * split_paid) - self.split_paid_gp

        tiers = Tiers(capital, preferred, catch_up_gp, catch_up - catch_up_gp, split_gp, left - split_gp)
        after = replace(
            self, unreturned=self.unreturned - capital, unpaid_preferred=self.unpaid_preferred - preferred,
            preferred_paid=preferred_paid, catch_up_paid=catch_up_paid,
            catch_up_paid_gp=self.catch_up_paid_gp + catch_up_gp, split_paid=split_paid,
            split_paid_gp=self.split_paid_gp + split_gp, lp_paid=self.lp_paid + tiers.lp)
        return after, tiers
