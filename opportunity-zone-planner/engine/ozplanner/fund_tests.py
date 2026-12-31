"""Tests the fund itself must pass. The investor relies on these but does not control them.

These functions are not part of the investor comparison. They support the "what
the fund must do" section and are tested on their own.
"""

from decimal import Decimal

from . import rules
from .money import ZERO, cents, pct


def zone_share(zone_property: Decimal, total_assets: Decimal) -> Decimal:
    if total_assets <= 0:
        raise ValueError("Total assets must be more than zero.")
    if not 0 <= zone_property <= total_assets:
        raise ValueError("Zone property must be between zero and total assets.")
    return zone_property / total_assets


def asset_test(mid_zone: Decimal, mid_total: Decimal, end_zone: Decimal,
               end_total: Decimal) -> dict:
    """R-90: average of the two testing dates must be at least 90%."""
    mid = zone_share(mid_zone, mid_total)
    end = zone_share(end_zone, end_total)
    average = (mid + end) / 2
    return {"mid": mid, "end": end, "average": average, "passes": average >= rules.ASSET_TEST}


def monthly_penalty(zone_property: Decimal, total_assets: Decimal,
                    annual_rate_percent: Decimal) -> Decimal:
    """R-PENALTY for one month: shortfall below 90% of assets, times one-twelfth of the
    yearly underpayment rate under IRC 6621(a)(2). The rate is an input because the IRS
    sets it every quarter."""
    zone_share(zone_property, total_assets)
    shortfall = max(ZERO, total_assets * rules.ASSET_TEST - zone_property)
    return cents(shortfall * pct(annual_rate_percent) / 12)


def improvement_test(adjusted_basis: Decimal, additions: Decimal, zone: str) -> dict:
    """R-IMPROVE and R-IMPROVE50: additions within 30 months must be more than the
    threshold. Exactly equal is not enough. Adjusted basis excludes land."""
    if zone not in rules.IMPROVEMENT_SHARE:
        raise ValueError("Zone must be 'standard' or 'rural'.")
    if adjusted_basis < 0 or additions < 0:
        raise ValueError("Amounts cannot be negative.")
    threshold = cents(adjusted_basis * rules.IMPROVEMENT_SHARE[zone])
    return {"threshold": threshold, "passes": additions > threshold}
