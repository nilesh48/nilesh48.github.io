"""Whole-dollar arithmetic with one explicit rounding rule (fund terms T9).

Every posted amount is a whole dollar held as Decimal, rounded half up. Splits use the
largest-remainder method, and two-way splits use controlled rounding, so totals always
tie exactly and no "rounding difference" line is ever needed.
"""

from decimal import ROUND_FLOOR, ROUND_HALF_UP, Decimal, getcontext

getcontext().prec = 50

ZERO = Decimal(0)
ONE = Decimal(1)
_NOISE = Decimal("1e-20")


def dollars(value):
    """Round to a whole dollar, half up (away from zero for exact halves)."""
    return Decimal(value).quantize(ONE, rounding=ROUND_HALF_UP)


def _clean(value):
    """Drop division noise far below a dollar so 5.000...01 is treated as 5."""
    return Decimal(value).quantize(_NOISE)


def _floor(value):
    return value.to_integral_value(rounding=ROUND_FLOOR)


def split(total, weights):
    """Divide a whole-dollar total by weights; leftover dollars go to the largest fractions."""
    total = Decimal(total)
    weight_sum = sum(weights, ZERO)
    if weight_sum <= 0 or any(w < 0 for w in weights):
        raise ValueError("split needs non-negative weights with a positive sum")
    sign = -1 if total < 0 else 1
    exact = [_clean(abs(total) * w / weight_sum) for w in weights]
    parts = [_floor(x) for x in exact]
    left = int(abs(total) - sum(parts, ZERO))
    order = sorted(range(len(parts)), key=lambda i: (parts[i] - exact[i], i))
    for i in order[:left]:
        parts[i] += 1
    return [sign * p for p in parts]


def controlled_round(exact, row_totals, col_totals):
    """Round a table to whole dollars while keeping every row total and column total exact.

    `exact[r][c]` are the unrounded cells. Each cell is rounded down, then single dollars
    are added back, at most one per cell and only to cells that have a fraction. A whole
    number solution always exists because the unrounded table is itself a feasible flow
    (the integrality property of transportation problems).
    """
    rows, cols = len(exact), len(exact[0]) if exact else 0
    cells = [[_clean(x) for x in row] for row in exact]
    base = [[_floor(x) for x in row] for row in cells]
    frac = [[cells[r][c] - base[r][c] for c in range(cols)] for r in range(rows)]
    row_need = [int(row_totals[r] - sum(base[r], ZERO)) for r in range(rows)]
    col_need = [int(col_totals[c] - sum((base[r][c] for r in range(rows)), ZERO)) for c in range(cols)]
    if sum(row_need) != sum(col_need) or min(row_need + col_need, default=0) < 0:
        raise ValueError("row and column totals do not agree")
    bump = [[0] * cols for _ in range(rows)]

    def place(r, seen):
        """Give row r one more dollar, moving earlier dollars between rows if needed."""
        for c in sorted(range(cols), key=lambda c: (-frac[r][c], c)):
            if frac[r][c] == 0 or bump[r][c] or c in seen:
                continue
            seen.add(c)
            if col_need[c] > 0:
                col_need[c] -= 1
                bump[r][c] = 1
                return True
            for other in range(rows):
                if bump[other][c]:
                    bump[other][c] = 0
                    if place(other, seen):
                        bump[r][c] = 1
                        return True
                    bump[other][c] = 1
        return False

    for r in range(rows):
        for _ in range(row_need[r]):
            if not place(r, set()):
                raise ValueError("no whole-dollar table matches these totals")
    return [[base[r][c] + bump[r][c] for c in range(cols)] for r in range(rows)]


def fmt(value):
    """$1,234 or ($1,234) for display text."""
    value = dollars(value)
    text = f"${abs(value):,}"
    return f"({text})" if value < 0 else text


def fmt_cents(value):
    """$1,234.56, used only to explain a percentage taken before rounding."""
    value = Decimal(value).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP) + ZERO
    return f"(${-value:,})" if value < 0 else f"${value:,}"


def pct(value, places=3):
    """0.0816 -> '8.160%' for display text."""
    q = (Decimal(value) * 100).quantize(Decimal(1).scaleb(-places), rounding=ROUND_HALF_UP) + ZERO  # never "-0%"
    return f"{q}%"
