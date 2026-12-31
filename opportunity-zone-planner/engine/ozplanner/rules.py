"""Every tax rule and every modeling choice the engine uses, with its source.

Each rule has an id. The engine attaches the id to each number it produces, so
any figure on the page can be traced back to the text listed here.

`kind` says how firm the rule is:
  law      enacted statute
  reg      final Treasury regulation
  notice   IRS notice (announces rules that proposed regulations will contain)
  choice   a modeling choice made for this project, not a rule of law
"""

from dataclasses import dataclass
from datetime import date
from decimal import Decimal

# --- Links -----------------------------------------------------------------

ACT = "https://www.congress.gov/119/plaws/publ21/PLAW-119publ21.htm"
CODE = "https://www.law.cornell.edu/uscode/text/26/"
REG_A = "https://www.ecfr.gov/current/title-26/chapter-I/subchapter-A/part-1/section-1.1400Z2(a)-1"
REG_B = "https://www.ecfr.gov/current/title-26/chapter-I/subchapter-A/part-1/section-1.1400Z2(b)-1"
REG_C = "https://www.ecfr.gov/current/title-26/chapter-I/subchapter-A/part-1/section-1.1400Z2(c)-1"
REG_D = "https://www.ecfr.gov/current/title-26/chapter-I/subchapter-A/part-1/section-1.1400Z2(d)-1"
REG_D2 = "https://www.ecfr.gov/current/title-26/chapter-I/subchapter-A/part-1/section-1.1400Z2(d)-2"
REG_F = "https://www.ecfr.gov/current/title-26/chapter-I/subchapter-A/part-1/section-1.1400Z2(f)-1"
N2026_40 = "https://www.irs.gov/irb/2026-28_irb"
N2026_55 = "https://www.irs.gov/irb/2026-42_irb"
N2026_67 = "https://www.irs.gov/irb/2026-49_irb"
N2025_50 = "https://www.irs.gov/irb/2025-43_IRB"
FORM_8997 = "https://www.irs.gov/forms-pubs/about-form-8997"
IRS_FAQ = "https://www.irs.gov/credits-deductions/opportunity-zones-frequently-asked-questions"

# --- Values ----------------------------------------------------------------

# Pub. L. 119-21, sec. 70421(c)(5)(A): amounts invested after December 31, 2026.
NEW_RULES_START = date(2027, 1, 1)
# IRC 1400Z-1(e): the first new designations run January 1, 2027 to
# December 31, 2036 (Notice 2026-67).
FIRST_ROUND_END = date(2036, 12, 31)
# IRC 1400Z-2(a)(1)(A): invest within 180 days beginning on the sale date.
WINDOW_DAYS = 180
# IRC 1400Z-2(b)(1)(B), as amended.
DEFERRAL_YEARS = 5
# IRC 1400Z-2(b)(2)(B)(iii)(I), as amended.
STEP_UP = {"standard": Decimal("0.10"), "rural": Decimal("0.30")}
# IRC 1400Z-2(c), as amended.
EXCLUSION_YEARS = 10
EXCLUSION_CAP_YEARS = 30
# Treas. Reg. 1.1400Z2(c)-1(c): not updated for the 2025 law.
REG_LAST_EXIT = date(2047, 12, 31)
# IRC 1411(a)(1).
NIIT_RATE = Decimal("3.8")
# IRC 1400Z-2(d)(1).
ASSET_TEST = Decimal("0.90")
# IRC 1400Z-2(d)(2)(D)(ii), as amended.
IMPROVEMENT_SHARE = {"standard": Decimal("1.00"), "rural": Decimal("0.50")}
IMPROVEMENT_MONTHS = 30

# Top federal rates used as starting values. IRC 1(h), 1(j) as amended by
# Pub. L. 119-21 sec. 70101 (37% top rate, no expiry date).
TOP_RATES = {
    "long_term": Decimal("20"),
    "short_term": Decimal("37"),
    "section_1231": Decimal("20"),
    "unrecaptured_1250": Decimal("25"),
    "collectibles": Decimal("28"),
}


@dataclass(frozen=True)
class Rule:
    id: str
    title: str
    text: str
    cite: str
    url: str
    kind: str


_RULES = [
    # ---- The investor's rules ------------------------------------------------
    Rule("R-DEFER", "Gain is left out of income when it is invested in time",
         "A capital gain invested in a qualified opportunity fund within the 180-day window is "
         "left out of income for the year of the sale, if the taxpayer elects this.",
         "IRC §1400Z-2(a)(1)(A)", CODE + "1400Z-2", "law"),
    Rule("R-START", "The new rules cover money invested after December 31, 2026",
         "The 2025 amendments apply to amounts invested in qualified opportunity funds after "
         "December 31, 2026. The date of the investment decides, not the date of the sale.",
         "Pub. L. 119-21 §70421(c)(5)(A); Notice 2026-40 §4.02(2)", ACT, "law"),
    Rule("R-FIVE", "The postponed gain is taxed after five years at the latest",
         "The gain comes back into income in the year that includes the earlier of the date the "
         "investment is sold or the date five years after the investment was made.",
         "IRC §1400Z-2(b)(1) as amended by Pub. L. 119-21 §70421(c)(2)", ACT, "law"),
    Rule("R-LESSER", "Only the lower of the gain and the fund's value is taxed",
         "The amount included is the lesser of the postponed gain or the investment's fair market "
         "value on that date, less the investor's tax basis.",
         "IRC §1400Z-2(b)(2)(A) as amended; Treas. Reg. §1.1400Z2(b)-1(e)", ACT, "law"),
    Rule("R-STEP10", "10% of the gain is forgiven at five years",
         "If the investment has been held at least five years, tax basis rises by 10% of the "
         "postponed gain. The increase counts before the five-year inclusion.",
         "IRC §1400Z-2(b)(2)(B)(iii) as amended", ACT, "law"),
    Rule("R-STEP30", "30% is forgiven for a qualified rural opportunity fund",
         "The five-year basis increase is 30% for a fund that holds at least 90% of its assets in "
         "zone property in zones made up entirely of rural area.",
         "IRC §1400Z-2(b)(2)(B)(iii)(I) and (b)(2)(C) as amended", ACT, "law"),
    Rule("R-BASIS", "Tax basis starts at zero",
         "Basis in the fund investment starts at zero and rises by the step-up and by the "
         "postponed gain once it is taxed. After that, the fund's yearly fees lower it: see "
         "R-FEEBASIS.",
         "IRC §1400Z-2(b)(2)(B)(i) and (ii) as amended", ACT, "law"),
    Rule("R-TEN", "Growth is not taxed after ten years",
         "If the investment is held at least ten years and the investor elects it, basis equals "
         "fair market value on the sale date, so the growth is not taxed.",
         "IRC §1400Z-2(c)(A) as amended", ACT, "law"),
    Rule("R-THIRTY", "The tax-free growth stops at year 30",
         "If the investment is not sold before the date 30 years after it was made, basis is fixed "
         "at fair market value on that date. Later growth is taxable. The law does not mention later "
         "fees, so the model does not lower that value for them.",
         "IRC §1400Z-2(c)(B) as amended", ACT, "law"),
    Rule("R-180", "180 days, counting the sale date as day one",
         "The window is the 180-day period beginning on the day the gain would be recognized.",
         "IRC §1400Z-2(a)(1)(A); Treas. Reg. §1.1400Z2(a)-1(b)(7)(i)", REG_A, "reg"),
    Rule("R-180-K1", "Gain passed through on a K-1 has three possible start dates",
         "A partner's window normally begins on the last day of the partnership's tax year. The "
         "partner may instead use the partnership's own 180-day period, or start on the due date "
         "of the partnership's return without extensions. S corporations have matching rules.",
         "Treas. Reg. §1.1400Z2(a)-1(c)(8)(iii) and (c)(9)", REG_A, "reg"),
    Rule("R-ELIGIBLE", "Only capital gain qualifies, and not from a related buyer",
         "Eligible gain is capital gain or qualified section 1231 gain that is not from a sale to "
         "a related person. Ordinary income and depreciation recapture taxed as ordinary income do "
         "not qualify.",
         "IRC §1400Z-2(a)(1), (e)(2); Treas. Reg. §1.1400Z2(a)-1(b)(11)", REG_A, "reg"),
    Rule("R-CHARACTER", "The gain keeps its type but uses the later year's rates",
         "When the postponed gain is taxed, it has the same character it would have had without "
         "deferral, and it is taxed at the rates in force in the year of inclusion.",
         "Treas. Reg. §1.1400Z2(a)-1(c)(1)", REG_A, "reg"),
    Rule("R-OLD", "Old-program gain is taxed on December 31, 2026",
         "Gain invested on or before December 31, 2026 and still in the fund comes back into income "
         "on December 31, 2026. The amount taxed on that date cannot be postponed again. The "
         "ten-year election remains available.",
         "Notice 2026-40 §4.01", N2026_40, "notice"),
    Rule("R-AGAIN", "Nobody has said if the year-five gain can be postponed again",
         "Notice 2026-40 bars a second postponement for old-program gain taxed on December 31, "
         "2026, because the first election is still in effect. The same reason would seem to apply "
         "to gain taxed on the new five-year date, but the notice does not mention it. The model "
         "assumes that gain cannot be postponed again.",
         "Notice 2026-40 §4.01(2) and §4.02(2); IRC §1400Z-2(a)(2)", N2026_40, "notice"),
    Rule("R-OLDSTEP", "What the old program forgave",
         "Before the 2025 changes, basis rose by 10% of the postponed gain after five years and by "
         "5% more after seven. Both had to be reached before the gain was taxed on December 31, "
         "2026.",
         "IRC §1400Z-2(b)(1) and (b)(2)(B)(iii), (iv) before amendment", CODE + "1400Z-2", "law"),
    Rule("R-REINVEST", "A later taxable event can start a new 180-day window",
         "Gain from an inclusion event, such as selling the fund interest early, may itself be "
         "postponed by a new qualifying investment. The 180 days start on the date of that event. "
         "This holds for investments under the old program and the new one.",
         "Treas. Reg. §1.1400Z2(a)-1(b)(11)(iv); Notice 2026-40 §4.03", REG_A, "reg"),
    Rule("R-FORMS", "Form 8949 to elect, Form 8997 every year",
         "The election is made on Form 8949 with the return for the year the gain would have been "
         "taxed. Form 8997 is filed each year the investment is held. Not filing it creates a "
         "presumption that the postponed gain has become taxable. An investor who filed without "
         "electing can still elect on an amended return.",
         "Treas. Reg. §1.1400Z2(a)-1(d)(1) and (2); IRS Forms 8949 and 8997; IRS questions, Q16", FORM_8997, "reg"),
    # ---- General federal rules -------------------------------------------------
    Rule("R-RATES", "Federal rates",
         "Top rates: 20% for long-term gain, 25% for unrecaptured section 1250 gain, 28% for "
         "collectibles, 37% for short-term gain and ordinary income. The visitor can change them.",
         "IRC §1(h), §1(j) as amended by Pub. L. 119-21 §70101", CODE + "1", "law"),
    Rule("R-NIIT", "Net investment income tax of 3.8%",
         "Applies to net gain and investment income when modified adjusted gross income is above "
         "$250,000 (joint), $125,000 (married filing separately) or $200,000 (others). Gain counts "
         "only when it counts for income tax, so postponed gain is postponed here too.",
         "IRC §1411(a)(1), (b), (c)(1)(A)(iii)", CODE + "1411", "law"),
    Rule("R-LONG", "Long-term means held for more than one year",
         "A shorter holding period would make the exit gain short-term, so the model starts at two "
         "years.",
         "IRC §1222(3)", CODE + "1222", "law"),
    Rule("R-LOSS", "Capital losses are limited",
         "Losses offset capital gains plus $3,000 a year of other income. The model gives no value "
         "to a loss and flags it instead.",
         "IRC §1211(b)", CODE + "1211", "law"),
    Rule("R-FEES", "Investment fees are not deducted",
         "Miscellaneous itemized deductions, which include an individual's investment advisory "
         "fees, are not allowed. The model deducts no fee, even though a fund that runs a business "
         "might deduct some. The ordinary investment's fee only lowers its value, as in a mutual "
         "fund or ETF.",
         "IRC §67(h), made permanent by Pub. L. 119-21 §70110", CODE + "67", "law"),
    Rule("R-FEEBASIS", "The fund's yearly fees lower the investor's tax basis",
         "When a partnership has costs it cannot deduct in computing its taxable income, each "
         "partner's basis falls by their share, but not below zero. While basis is above zero, these "
         "fees lower it together with the fund's value, so they do not shrink the gain taxed at a "
         "sale. Federal basis is zero until the postponed gain is taxed, so only fees charged after "
         "year five lower it. From year ten the election sets basis to market value instead.",
         "IRC §705(a)(2)(B) and §703(a)(2)(E)", CODE + "705", "law"),
    Rule("R-QBI", "Some fund income gets a 20% deduction",
         "Individuals may deduct 20% of qualified REIT dividends and of qualified business income, "
         "within limits. At a 37% rate, that leaves 29.6%. Whether a fund's income qualifies "
         "depends on the fund, so the starting numbers leave it out.",
         "IRC §199A(a), (b)(1)(B), (b)(2), extended by Pub. L. 119-21 §70105", CODE + "199A", "law"),
    # ---- Fund-level rules --------------------------------------------------------
    Rule("R-90", "The fund must hold 90% zone property",
         "The test is the average of two percentages: the last day of the first six-month period "
         "of the fund's year and the last day of the year.",
         "IRC §1400Z-2(d)(1); Treas. Reg. §1.1400Z2(d)-1", REG_D, "law"),
    Rule("R-PENALTY", "A fund that fails the 90% test pays a monthly penalty",
         "For each month: the shortfall below 90% of assets, multiplied by the underpayment "
         "interest rate. There is a reasonable-cause exception.",
         "IRC §1400Z-2(f); Treas. Reg. §1.1400Z2(f)-1", REG_F, "law"),
    Rule("R-IMPROVE", "Used buildings must be substantially improved",
         "Within a 30-month period the fund must add more than 100% of the building's adjusted "
         "basis. Land is not counted.",
         "IRC §1400Z-2(d)(2)(D)(ii); Treas. Reg. §1.1400Z2(d)-2(b)(4)", REG_D2, "law"),
    Rule("R-IMPROVE50", "In wholly rural zones the improvement test is 50%",
         "The addition must exceed 50% of adjusted basis when the zone is made up entirely of "
         "rural area. In force since July 4, 2025.",
         "IRC §1400Z-2(d)(2)(D)(ii) as amended by Pub. L. 119-21 §70421(c)(4)(C); Notice 2025-50",
         N2025_50, "law"),
    Rule("R-ZONES", "The official list of zones from January 1, 2027",
         "6,576 census tracts, of which 2,594 are made up entirely of rural area. Designations run "
         "from January 1, 2027 to December 31, 2036.",
         "Notice 2026-67, 2026-49 I.R.B.", N2026_67, "notice"),
    Rule("R-ZONEBUY", "Which list of zones counts for a property",
         "Property bought after December 31, 2026 counts only in a zone designated after July 4, "
         "2025, however early the investors came in. Two cases keep a 2018 zone alive: a written "
         "working-capital plan already under way by the end of 2026, and replacing existing "
         "property in the ordinary course of business.",
         "Pub. L. 119-21 §70421(c)(5)(B); Notice 2026-40 §5.01", N2026_40, "notice"),
    # ---- Open questions ------------------------------------------------------------
    Rule("R-REGGAP", "The regulations still contain the old dates",
         "The final regulations still describe eligible gain as gain recognized before January 1, "
         "2027. Notice 2026-40 says new rules will be proposed and lets later gains qualify under "
         "the amended statute. As of December 30, 2026, those proposed rules had not been issued. "
         "The September 2026 proposal covers only reporting, certification and decertification.",
         "Treas. Reg. §1.1400Z2(a)-1(b)(11)(i)(B); Notice 2026-40 §4.02", REG_A, "notice"),
    Rule("R-2047", "Sales after 2047 await guidance",
         "The final regulations protect the ten-year election only for sales up to December 31, "
         "2047. The amended statute allows sales up to 30 years after the investment. The IRS "
         "asked for comments on the 30-year rule and has not answered the question.",
         "Treas. Reg. §1.1400Z2(c)-1(c); Notice 2026-55 §3.01(4)", REG_C, "reg"),
    # ---- Modeling choices -----------------------------------------------------------
    Rule("M-YEARS", "Whole years, measured from the investment date",
         "Growth, income and fees are applied once a year. A sale happens on an anniversary of the "
         "investment.",
         "Modeling choice", "", "choice"),
    Rule("M-TAXDATE", "Tax is counted on the day the gain is taxed",
         "Both choices count tax when the gain arises, not on the later filing date. The timeline "
         "shows the filing dates.",
         "Modeling choice", "", "choice"),
    Rule("M-SAMECASH", "Both choices use the same cash",
         "Tax on the postponed gain is paid with outside cash if the fund is kept. To be fair, the "
         "ordinary choice invests the same outside cash on the same date. Results are shown after "
         "subtracting it.",
         "Modeling choice", "", "choice"),
    Rule("M-INCOME", "Income is paid out and taxed every year",
         "Fund income is paid out, taxed at the rate entered and reinvested in the ordinary "
         "investment. It stays taxable after year ten. Income raises tax basis and its payout "
         "lowers it by the same amount. Depreciation and debt are not modeled.",
         "Modeling choice", "", "choice"),
    Rule("M-UPFRONT", "The upfront fee is paid inside the fund",
         "The whole gain is invested and postponed. The fee lowers the starting value. It is "
         "treated as a cost of selling interests in the fund, so it is not deducted and does not "
         "lower basis. That is a simplification. A fee paid outside the fund would not count as "
         "invested money.",
         "Modeling choice; IRC §709(a), Treas. Reg. §1.709-2(b)", CODE + "709", "choice"),
    Rule("M-PARTNER", "The fund is assumed to be a partnership",
         "Its yearly fees lower tax basis, as R-FEEBASIS explains. Fees charged through year five, "
         "while federal basis is zero, are not carried over to lower basis later. A fund set up as "
         "a corporation or REIT works differently. Its fees do not lower the shareholder's basis, "
         "so federal tax on a sale after six to nine years, and state tax on the growth, would be "
         "lower than shown.",
         "Modeling choice", "", "choice"),
    Rule("M-STATE", "State tax is what the visitor enters",
         "The visitor says whether their state follows the federal rules. The model does not say "
         "which states do. A state that does not follow is modeled as taxing the gain now and the "
         "gain on the fund at the sale. Its basis starts at the full amount invested and falls by "
         "the fund's yearly fees from year one, but not below zero.",
         "Modeling choice", "", "choice"),
    Rule("M-DATES", "February 29 becomes February 28",
         "Used for anniversaries that fall in a year without February 29.",
         "Modeling choice", "", "choice"),
    Rule("R-DUE", "Filing dates",
         "Individual returns are due April 15 after the tax year. Calendar-year partnership and S "
         "corporation returns are due March 15. Weekend and holiday extensions are not shown.",
         "IRC §6072(a), (b)", CODE + "6072", "law"),
]

RULES = {r.id: r for r in _RULES}
if len(RULES) != len(_RULES):
    raise RuntimeError("Duplicate rule id")


def as_list() -> list[dict]:
    return [r.__dict__ for r in _RULES]
