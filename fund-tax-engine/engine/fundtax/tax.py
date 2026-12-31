"""Partner-specific tax computations that sit on top of the allocations."""

from decimal import Decimal

from .money import ZERO, dollars

# RULE 1446: applicable percentages. IRC 1446(b)(2); IRC 11(b) and the top rate in IRC 1;
# Instructions for Forms 8804, 8805 and 8813 (12/2026), "Applicable percentage".
RATE_1446 = {"corporation": Decimal("0.21"), "individual": Decimal("0.37")}

# RULE rates: top 2026 individual rate (IR-2025-103) and top long-term gain rate, IRC 1(h)(1)(D).
TOP_ORDINARY = Decimal("0.37")
TOP_LONG_TERM = Decimal("0.20")


def withholding_1446(ecti, foreign_type):
    """RULE 1446: tax on the foreign partner's share of effectively connected taxable income."""
    return dollars(max(ZERO, ecti) * RATE_1446[foreign_type])


def withholding_1441(dividends, rate):
    """RULE 1441: tax on the foreign partner's share of US dividends, at 30% or a lower treaty rate."""
    return dollars(dividends * rate)


def worksheet_a(box_9a, capital_interest_gain, api_gain_1_to_3):
    """RULE 1061-A: IRS Section 1061 Worksheet A (rev. 1-10-22), lines 1 to 7.

    Line 2 is zero because the model has no section 1231, section 1256 or other excluded gain
    (Treas. Reg. 1.1061-4(b)(7)). Line 6 is zero because no carried interest is sold.
    """
    w = {1: box_9a, 2: ZERO, 3: capital_interest_gain}
    w[4] = w[1] - (w[2] + w[3])
    w[5] = api_gain_1_to_3
    w[6] = ZERO
    w[7] = w[4] - (w[5] + w[6])
    return w


def worksheet_b(one_year_share, three_year_share):
    """RULE 1061-B: IRS Section 1061 Worksheet B, lines 1 to 9.

    Zero floors follow Treas. Reg. 1.1061-4(b)(1)-(3). Lines 2, 5 and 8 are zero because no
    carried interest is sold and none is transferred to a related person.
    """
    w = {1: one_year_share, 2: ZERO}
    w[3] = max(ZERO, w[1] + w[2])
    w[4], w[5] = three_year_share, ZERO
    w[6] = max(ZERO, w[4] + w[5])
    w[7] = max(ZERO, w[3] - w[6])
    w[8] = ZERO
    w[9] = w[7] + w[8]
    return w
