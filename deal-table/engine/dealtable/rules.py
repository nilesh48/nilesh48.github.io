"""Tax rules for a taxable purchase of a private US company closing in January 2027.

Every number used by the engine lives here, next to the primary source it came from.
Sources were read on December 30, 2026:
  * US Code, Title 26, Office of the Law Revision Counsel, current through Public Law 119-162,
    except for Public Law 119-155. The classification table shows that law changed only section 104
    in Title 26, which this model does not use.
  * Treasury regulations, eCFR, as of December 28, 2026.
  * IRS rulings, procedures and notices, irs.gov.
The Law Revision Counsel's 2026 classification table shows no 2026 law that amended any Code
section cited here.
"""

from decimal import Decimal

# --- Rates and thresholds ---------------------------------------------------------------------

# IRC 11(b): "21 percent of taxable income".
CORPORATE_RATE = Decimal("0.21")

# IRC 1(h)(1)(D): 20 percent on adjusted net capital gain above the 15 percent bracket.
# Rev. Proc. 2026-35, sec. 3.03: that bracket ends at $633,600 of taxable income (joint, 2027).
CAPITAL_GAIN_RATE = Decimal("0.20")

# IRC 1(j)(2); Rev. Proc. 2026-35, table 1: 37 percent above $793,650 of taxable income (joint, 2027).
ORDINARY_RATE = Decimal("0.37")

# IRC 1411(a)(1): 3.8 percent of net investment income.
NET_INVESTMENT_INCOME_RATE = Decimal("0.038")

# IRC 199A(a), (b)(2): 20 percent deduction for qualified business income.
QBI_DEDUCTION = Decimal("0.20")

# IRC 172(a)(2)(B): losses arising after 2017 can offset at most 80 percent of taxable income.
NOL_INCOME_CAP = Decimal("0.80")

# IRC 197(a): ratably over 15 years, beginning with the month of acquisition.
SECTION_197_YEARS = 15

# IRC 168(k)(1)(A), as amended by Pub. L. 119-21, sec. 70301: 100 percent, with no sunset.
BONUS_RATE = Decimal("1.00")

# IRC 163(j)(1)(B): 30 percent of adjusted taxable income.
INTEREST_LIMIT_RATE = Decimal("0.30")

# IRC 448(c); Rev. Proc. 2026-35, sec. 3.32: $33,000,000 for tax years beginning in 2027.
SMALL_BUSINESS_RECEIPTS = Decimal("33000000")

# IRC 382(f); Rev. Rul. 2027-2, table 3: ownership changes during January 2027.
LONG_TERM_TAX_EXEMPT_RATE = Decimal("0.0418")

# IRC 382(h)(7)(A): built-in gains count for the 5 years beginning on the change date.
RECOGNITION_YEARS = 5

# IRC 382(h)(3)(B)(i): the built-in gain is zero unless it exceeds the lesser of these two.
NUBIG_THRESHOLD_SHARE = Decimal("0.15")
NUBIG_THRESHOLD_DOLLARS = Decimal("10000000")

# IRC 168(b), (c), (d)(1); IRS Publication 946, table A-1: 7-year property, half-year convention.
# Used only for the hypothetical deduction in the section 338 approach, which must ignore bonus
# depreciation (Notice 2018-30).
MACRS_7_YEAR = [Decimal(x) for x in ("0.1429", "0.2449", "0.1749", "0.1249", "0.0893")]

# IRC 1374(d)(7)(A): 5-year recognition period for a former C corporation.
BUILT_IN_GAINS_TAX_YEARS = 5

# IRC 338(d)(3) with 1504(a)(2): at least 80 percent, bought within 12 months, by a corporation.
QUALIFIED_STOCK_PURCHASE_SHARE = Decimal("0.80")


# --- What the site and the documents say about each rule ---------------------------------------

def _code(section: str) -> str:
    return f"https://uscode.house.gov/us/usc/t26/s{section}/"


def _reg(section: str) -> str:
    return f"https://www.ecfr.gov/current/title-26/section-{section}"


REV_PROC_2027 = "https://www.irs.gov/pub/irs-drop/rp-26-35.pdf"
REV_RUL_2027 = "https://www.irs.gov/pub/irs-drop/rr-27-02.pdf"

RULES = {
    "corporate_rate": {
        "title": "Corporate tax rate",
        "text": "A corporation pays 21% on its taxable income. Corporations have no lower rate for capital gains.",
        "sources": [["IRC §11(b)", _code("11")]],
    },
    "capital_gain": {
        "title": "Long-term capital gain rate",
        "text": "The model taxes owners at the top federal rate of 20% on long-term gain. In 2027 that rate starts above $633,600 of taxable income for a married couple.",
        "sources": [["IRC §1(h)(1)(D)", _code("1")], ["Rev. Proc. 2026-35, §3.03", REV_PROC_2027]],
    },
    "ordinary_rate": {
        "title": "Ordinary income rate",
        "text": "The model taxes owners at the top federal rate of 37% on ordinary income. In 2027 that rate starts above $793,650 for a married couple.",
        "sources": [["IRC §1(j)(2)", _code("1")], ["Rev. Proc. 2026-35, table 1", REV_PROC_2027]],
    },
    "niit": {
        "title": "Net investment income tax",
        "text": "A further 3.8% applies to gain on C corporation shares held as an investment. Owners who actively work in an S corporation do not pay it on gain from the business's own operating assets.",
        "sources": [["IRC §1411(a), (c)(1), (c)(4)", _code("1411")]],
    },
    "stock_sale": {
        "title": "Gain on selling shares",
        "text": "The owners' gain is what they receive less their tax basis in the shares. Shares held for investment are capital assets.",
        "sources": [["IRC §1001(a)", _code("1001")], ["IRC §1221(a)", _code("1221")]],
    },
    "corporate_asset_gain": {
        "title": "Corporate tax on selling the assets",
        "text": "A C corporation that sells its business pays tax on the gain. The amount realized includes the operating liabilities the buyer takes over.",
        "sources": [["IRC §11", _code("11")], ["IRC §1001", _code("1001")], ["Treas. Reg. §1.1001-2(a)(1)", _reg("1.1001-2")]],
    },
    "liquidation": {
        "title": "Tax on paying the cash out",
        "text": "When the corporation liquidates, the owners are treated as selling their shares for the cash they receive. That is the second layer of tax.",
        "sources": [["IRC §331(a)", _code("331")]],
    },
    "nol": {
        "title": "Carried-forward losses",
        "text": "Losses that arose after 2017 never expire, but in any year they can offset no more than 80% of taxable income.",
        "sources": [["IRC §172(a)(2), (b)(1)(A)(ii)", _code("172")]],
    },
    "s_no_nol": {
        "title": "S corporations carry no losses of their own",
        "text": "Losses do not carry over at the corporate level for a year in which the company is an S corporation.",
        "sources": [["IRC §1371(b)", _code("1371")]],
    },
    "s_pass_through": {
        "title": "S corporation gain passes to the owners",
        "text": "The company itself pays no income tax. Each owner reports a share of the gain, which keeps its character and raises the owner's basis in the shares, so the liquidation does not tax it twice.",
        "sources": [["IRC §1363(a)", _code("1363")], ["IRC §1366(a), (b)", _code("1366")], ["IRC §1367(a)(1)", _code("1367")]],
    },
    "recapture": {
        "title": "Depreciation recapture",
        "text": "Gain on equipment is ordinary income up to the depreciation already deducted. Gain above original cost is section 1231 gain, taxed here at the capital gain rate.",
        "sources": [["IRC §1245(a)", _code("1245")], ["IRC §1231(a)", _code("1231")]],
    },
    "inventory": {
        "title": "Inventory gain is ordinary",
        "text": "Inventory is not a capital asset, so gain on it is taxed at ordinary rates.",
        "sources": [["IRC §1221(a)(1)", _code("1221")]],
    },
    "goodwill_gain": {
        "title": "Goodwill the company built itself",
        "text": "Self-created goodwill and customer relationships have no tax basis and were never amortized, so the whole gain is capital gain.",
        "sources": [["IRC §1221(a)", _code("1221")], ["IRC §197(c)(2)", _code("197")]],
    },
    "qbi": {
        "title": "Business income deduction",
        "text": "Owners may deduct 20% of qualified business income. Capital gain is excluded; recapture and inventory gain are not. The deduction is limited by the wages the business pays, so it is off unless you turn it on.",
        "sources": [["IRC §199A(a), (b)(2), (c)(3)(B)", _code("199A")]],
    },
    "capital_loss": {
        "title": "Capital losses",
        "text": "Individuals can use only $3,000 a year of capital loss against other income. The model gives no value to a capital loss.",
        "sources": [["IRC §1211(b)", _code("1211")]],
    },
    "h10": {
        "title": "Section 338(h)(10) election",
        "text": "Buyer and sellers can jointly choose to tax a share purchase as if the company sold its assets and liquidated. The buyer must be a corporation that purchases at least 80% of the shares. The sellers must be the shareholders of an S corporation, a group that files a consolidated return, or another US corporation that holds at least 80% of the company.",
        "sources": [["IRC §338(d)(3), (h)(10)", _code("338")], ["Treas. Reg. §1.338(h)(10)-1(b), (c)(1)", _reg("1.338(h)(10)-1")], ["Treas. Reg. §1.338-3(b)(1)", _reg("1.338-3")]],
    },
    "h10_filing": {
        "title": "Election deadline, and what can undo it",
        "text": "Buyer and sellers file Form 8023 together by the 15th day of the 9th month after the month of purchase: October 15, 2027 for a January 2027 closing. Every S corporation shareholder must sign, even one who keeps shares. If the company's S status turns out to be invalid, the election fails too, and the buyer is left with a plain share purchase. The IRS can forgive an S election that failed by accident.",
        "sources": [["Treas. Reg. §1.338(h)(10)-1(b)(4), (c)(3), (c)(5)", _reg("1.338(h)(10)-1")], ["IRC §1362(f)", _code("1362")], ["Form 8023", "https://www.irs.gov/forms-pubs/about-form-8023"]],
    },
    "h10_price": {
        "title": "Deemed sale price and buyer's basis",
        "text": "The company is treated as selling its assets for the share price plus its liabilities. The buyer's new asset basis is built the same way.",
        "sources": [["Treas. Reg. §1.338-4(b)", _reg("1.338-4")], ["Treas. Reg. §1.338-5(b)", _reg("1.338-5")]],
    },
    "big_tax": {
        "title": "Built-in gains tax",
        "text": "A company that switched from C to S status owes corporate tax on older gains if it sells its assets within five years of the switch.",
        "sources": [["IRC §1374(a), (d)(7)", _code("1374")]],
    },
    "allocation": {
        "title": "Splitting the price among the assets",
        "text": "The price fills seven classes in order. No asset takes more than its market value, and whatever is left is goodwill.",
        "sources": [["IRC §1060(a)", _code("1060")], ["Treas. Reg. §1.1060-1(c)", _reg("1.1060-1")], ["Treas. Reg. §1.338-6(b), (c)", _reg("1.338-6")]],
    },
    "carryover": {
        "title": "No new basis when only the shares are bought",
        "text": "The price paid for the shares becomes the buyer's basis in the shares. The company keeps its old basis in its assets.",
        "sources": [["IRC §1012(a)", _code("1012")], ["IRC §338(a)", _code("338")]],
    },
    "amortization": {
        "title": "15-year amortization",
        "text": "Purchased goodwill, customer relationships and similar intangibles are deducted evenly over 15 years, starting in the month of purchase.",
        "sources": [["IRC §197(a), (d)(1)", _code("197")]],
    },
    "bonus": {
        "title": "Full first-year deduction for equipment",
        "text": "Equipment acquired after January 19, 2025 can be deducted in full in the first year, including used equipment bought from an unrelated seller or treated as bought under section 338.",
        "sources": [["IRC §168(k)(1)(A), (2)(E)", _code("168")], ["Pub. L. 119-21, §70301", "https://www.congress.gov/119/plaws/publ21/PLAW-119publ21.pdf"], ["Notice 2026-11", "https://www.irs.gov/pub/irs-drop/n-26-11.pdf"], ["Treas. Reg. §1.179-4(c)(2)", _reg("1.179-4")]],
    },
    "interest_limit": {
        "title": "Limit on interest deductions",
        "text": "Business interest is deductible up to 30% of adjusted taxable income. Since 2025 that income is again measured before depreciation and amortization. The rest carries forward without expiring.",
        "sources": [["IRC §163(j)(1), (2), (8)", _code("163")], ["Pub. L. 119-21, §70303", "https://www.congress.gov/119/plaws/publ21/PLAW-119publ21.pdf"]],
    },
    "small_business": {
        "title": "Small business exception",
        "text": "The interest limit does not apply if average yearly receipts over the last three years are $33 million or less, counting related businesses.",
        "sources": [["IRC §163(j)(3)", _code("163")], ["IRC §448(c)", _code("448")], ["Rev. Proc. 2026-35, §3.32", REV_PROC_2027]],
    },
    "loss_limit": {
        "title": "Yearly limit on acquired losses",
        "text": "After a change of ownership, the losses can offset each year only the value of the company times a published rate, 4.18% for January 2027. Unused limit carries forward.",
        "sources": [["IRC §382(a), (b), (f)", _code("382")], ["Rev. Rul. 2027-2, table 3", REV_RUL_2027]],
    },
    "loss_value": {
        "title": "Value is reduced by debt that pays the old owners",
        "text": "Value is measured after any corporate contraction. New debt that the acquired company must repay, and whose cash went to the old owners, reduces it.",
        "sources": [["IRC §382(e)(1), (2)", _code("382")], ["S. Rep. 100-445 at 45, quoted in IRS advice 200140049", "https://www.irs.gov/pub/irs-wd/0140049.pdf"]],
    },
    "built_in_gain": {
        "title": "Extra room for built-in gain",
        "text": "For five years the limit rises by the deductions a stepped-up basis would have given, ignoring bonus depreciation. This is the section 338 approach, which taxpayers may still rely on.",
        "sources": [["IRC §382(h)", _code("382")], ["Notice 2003-65, part IV", "https://www.irs.gov/pub/irs-drop/n-03-65.pdf"], ["Notice 2018-30", "https://www.irs.gov/pub/irs-drop/n-18-30.pdf"], ["Withdrawal of 2019 proposal, July 2, 2025", "https://www.federalregister.gov/d/2025-12193"]],
    },
    "consolidated": {
        "title": "Buyer and company file one return",
        "text": "The buyer is a new corporation that files a consolidated return with the company it bought, so interest on the purchase debt offsets the company's income.",
        "sources": [["IRC §1501", _code("1501")], ["Treas. Reg. §1.1502-21(g)", _reg("1.1502-21")]],
    },
    "assumption": {
        "title": "Business assumption, not a tax rule",
        "text": "This number comes from the inputs and simple arithmetic. No tax rule decides it.",
        "sources": [],
    },
}
