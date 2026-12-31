"""Every rule the engine applies, with its source.

`says` is a plain paraphrase, not a quotation. `use` states how the engine applies the rule.
`kind` is "law" (statute, regulation or IRS instruction), "terms" (the fictional fund
agreement) or "method" (a modeling choice). Sources were opened on the CHECKED date.
"""

CHECKED = "2026-12-30"

_LII_USC = "https://www.law.cornell.edu/uscode/text/26/"
_LII_CFR = "https://www.law.cornell.edu/cfr/text/26/"
_K1_INSTR = "https://www.irs.gov/pub/irs-dft/i1065sk1--dft.pdf"
_1065_INSTR = "https://www.irs.gov/pub/irs-prior/i1065--2025.pdf"  # the 2025 text, also once 2026 is out
_K1_INSTR_2025 = "https://www.irs.gov/pub/irs-prior/i1065sk1--2025.pdf"
_1065_DRAFT = "https://www.irs.gov/pub/irs-dft/i1065--dft.pdf"
_8804_INSTR = "https://www.irs.gov/instructions/i8804"
_FAQ_1061 = "https://www.irs.gov/businesses/partnerships/section-1061-reporting-guidance-faqs"
_WS_A = "https://www.irs.gov/pub/irs-lbi/section-1061-worksheet-a.pdf"
_WS_B = "https://www.irs.gov/pub/irs-lbi/section-1061-worksheet-b.pdf"


def _law(title, says, use, *sources):
    return {"kind": "law", "title": title, "says": says, "use": use,
            "sources": [{"cite": c, "url": u} for c, u in sources]}


def _terms(section, title, says):
    return {"kind": "terms", "title": title, "says": says, "use": "",
            "sources": [{"cite": f"The invented fund's own terms, {section}", "url": ""}]}


RULES = {
    # ---- the fictional fund agreement ----
    "T1": _terms("T1", "Partners and commitments",
                 "Five partners commit $100 million: four limited partners (98%) and the general partner (2%)."),
    "T2": _terms("T2", "Calendar",
                 "Calls and purchases happen on January 1. Sales and distributions happen on December 31."),
    "T3": _terms("T3", "Investments",
                 "Three investments bought for cash: two US corporations and one operating business taxed as a partnership."),
    "T4": _terms("T4", "Management fee",
                 "A yearly percentage of the limited partners' commitments, paid only by the limited partners."),
    "T5": _terms("T5", "Fund expenses", "Audit, tax and administration costs shared by all partners by commitment."),
    "T6": _terms("T6", "Cash waterfall",
                 "After the general partner's own 2% share, cash goes to capital back, preferred return, catch-up, then the split."),
    "T7": _terms("T7", "Target allocations",
                 "Income is allocated so each capital account equals what that partner would receive if the fund "
                 "sold everything at book value right after year-end. The general partner's own investment always takes "
                 "its share of commitments, here 2%, of every shared item. The others divide the rest."),
    "T8": _terms("T8", "One set of books",
                 "All property is bought for cash and never revalued, so book capital equals tax capital."),
    "T9": _terms("T9", "Rounding",
                 "Whole dollars, half up. Leftover dollars go to the largest fractions so totals tie exactly."),

    # ---- partnership allocations ----
    "704b": _law(
        "Allocations must match the partners' real economics",
        "A partner's share follows the partnership agreement if the allocation has substantial economic effect. "
        "Otherwise it follows the partner's interest in the partnership, looking at all facts and circumstances.",
        "The fund uses target allocations. The regulations do not name or bless that method. The model treats the "
        "result as consistent with the partners' interests in the partnership.",
        ("IRC 704(a), 704(b)", _LII_USC + "704"),
        ("Treas. Reg. 1.704-1(b)(1)(i), (b)(3)(i)-(ii)", _LII_CFR + "1.704-1")),
    "704b-liq": _law(
        "Hypothetical liquidation at book value",
        "In one test of partners' interests, the regulations compare what partners would receive if all property were "
        "sold at book value and the partnership liquidated, at the end of this year and at the end of last year.",
        "This is the closest regulatory model for the target method. By its terms the test applies when capital "
        "accounts are maintained and liquidations follow them, so it supports the method by analogy.",
        ("Treas. Reg. 1.704-1(b)(3)(iii)", _LII_CFR + "1.704-1")),
    "704b-cap": _law(
        "How a capital account moves",
        "Capital goes up with money contributed and income allocated, and down with money distributed and losses and "
        "deductions allocated. A partner with several interests has one capital account.",
        "The general partner's 2% investment and carried interest are tracked separately, then added into one account.",
        ("Treas. Reg. 1.704-1(b)(2)(iv)(b)", _LII_CFR + "1.704-1")),
    "704b-net": _law(
        "A share of the net is a share of every item",
        "An allocation of net income or loss is treated as the same share of each item of income, gain, loss and "
        "deduction that makes up the net.",
        "One percentage per partner is applied to every item except the management fee. In a year when some targets rise "
        "and others fall there are two: one for income and gains, one for losses and deductions.",
        ("Treas. Reg. 1.704-1(b)(1)(vii)", _LII_CFR + "1.704-1")),
    "702": _law(
        "Income keeps its character",
        "Partners take separately stated items into account separately, and each item keeps the character it had "
        "when the partnership earned it.",
        "Interest, dividends, business income, gains by holding period and deductions are never netted together.",
        ("IRC 702(a), 702(b)", _LII_USC + "702"),
        ("Treas. Reg. 1.702-1(a)", _LII_CFR + "1.702-1")),
    "705": _law(
        "The fund's basis in Carwash LLC",
        "A partner's basis in a partnership goes up with its share of income and down with distributions.",
        "The fund's book value for Carwash LLC is cost plus income reported less cash received.",
        ("IRC 705(a)", _LII_USC + "705")),

    # ---- gains ----
    "1222": _law(
        "Long-term means more than one year",
        "Gain on a capital asset held more than one year is long-term capital gain.",
        "The engine refuses sales held one year or less, because version 1 has no short-term gains.",
        ("IRC 1222(3)", _LII_USC + "1222")),
    "holding": _law(
        "Counting the holding period",
        "Start counting the day after the purchase, and count the day of the sale.",
        "Bought January 1, 2024 and sold December 31, 2026 is not more than three years. It is one day short of a full "
        "three years and two days short of 'more than' three.",
        ("IRS Publication 544, chapter 4, Holding period", "https://www.irs.gov/publications/p544")),

    # ---- Schedule K-1 boxes ----
    "K1": _law(
        "Schedule K-1 boxes",
        "The partnership reports each partner's share of each item in a numbered box of Schedule K-1.",
        "Box numbers follow the 2026 form. The final 2026 instructions were not posted when this was checked, so the "
        "codes come from the 2026 draft instructions and were compared with the final 2025 instructions. The same boxes and "
        "codes are shown for earlier years, except that box 19 uses code F only from 2025 and box 13 uses code ZZ for "
        "individuals only from 2026.",
        ("2026 Schedule K-1 (Form 1065)", "https://www.irs.gov/pub/irs-pdf/f1065sk1.pdf"),
        ("2026 draft Partner's Instructions for Schedule K-1", _K1_INSTR),
        ("2025 Partner's Instructions for Schedule K-1", _K1_INSTR_2025)),
    "K1-1": _law(
        "Box 1: business income from a lower partnership",
        "Ordinary income from another partnership is entered on Form 1065, page 1, line 4, and becomes part of ordinary "
        "business income on line 23, which is reported in box 1.",
        "Carwash LLC is the only source of box 1 income. The fund's own investing is not a trade or business.",
        ("Form 1065 (2026), lines 4 and 23", "https://www.irs.gov/pub/irs-pdf/f1065.pdf"),
        ("Instructions for Form 1065 (2025), line 4 and Schedule K line 1", _1065_INSTR)),
    "K1-5": _law(
        "Boxes 5 and 6: interest and dividends",
        "Taxable portfolio interest goes in box 5, ordinary dividends in box 6a, and the qualified part again in box 6b.",
        "All dividends are assumed to be qualified dividends from US corporations.",
        ("Instructions for Form 1065 (2025), Schedule K lines 5, 6a, 6b", _1065_INSTR)),
    "K1-9a": _law(
        "Box 9a: long-term capital gain",
        "Net long-term capital gain from portfolio property goes in box 9a. The box does not separate gains held one "
        "to three years from gains held longer.",
        "The holding-period split is given to the general partner on Worksheet A.",
        ("Instructions for Form 1065 (2025), Schedule K line 9a", _1065_INSTR)),
    "K1-13AE": _law(
        "Box 13, code AE: portfolio deductions",
        "The 2023 to 2025 instructions use code AE for portfolio deductions that individuals could once deduct above a 2% floor. "
        "The drafts for 2026 drop that wording. They describe code AE only for partners other than individuals, who may "
        "deduct amounts clearly and directly allocable to portfolio income.",
        "Management fees and fund expenses are both reported here because the fund is treated as an investor. Every partner has "
        "code AE through 2025. For 2026 only the partners that are not individuals do. The 2026 instructions are a draft, so "
        "this should be rechecked when the final version is out.",
        ("Draft Instructions for Form 1065 (2026), Dec. 14, 2026, line 13e, code AE", _1065_DRAFT),
        ("2026 draft Partner's Instructions, box 13, code AE", _K1_INSTR),
        ("Instructions for Form 1065 (2025), line 13e, code AE", _1065_INSTR),
        ("2025 Partner's Instructions, box 13, code AE", _K1_INSTR_2025)),
    "K1-13ZZ": _law(
        "Box 13, code ZZ: an individual's share of portfolio deductions",
        "Code ZZ is for any other information a partner needs to prepare a tax return. Section 212 expenses must be stated "
        "separately to each partner, even when they are not deductible. They still reduce the partner's basis.",
        "Used from 2026 for each partner that is an individual for tax, including one that owns its interest through a "
        "disregarded LLC. The draft describes code AE only for \"partners other than individuals\" and does not say where an "
        "individual's share goes. Code L was not used because the draft says it does not apply to Form 1040 filers. This should be "
        "rechecked when the final 2026 instructions are out.",
        ("Draft Instructions for Form 1065 (2026), Dec. 14, 2026, line 13e, codes AE and ZZ", _1065_DRAFT),
        ("2026 draft Partner's Instructions, box 13, codes L, AE and ZZ", _K1_INSTR),
        ("Treas. Reg. 1.702-1(a)(8)(i)", _LII_CFR + "1.702-1"),
        ("IRC 705(a)(2)", _LII_USC + "705"),
        ("California 2025 Instructions for Schedule CA (540), lines 19 through 22",
         "https://www.ftb.ca.gov/forms/2025/2025-540-ca-instructions.html")),
    "67h": _law(
        "Individuals cannot deduct investment fees",
        "No miscellaneous itemized deduction is allowed for tax years beginning after 2017. Public Law 119-21 removed "
        "the 2025 end date and moved the rule from section 67(g) to 67(h).",
        "An individual's box 13 amount is shown, with a note that it gives no regular-tax deduction.",
        ("IRC 67(h), as amended by Pub. L. 119-21, sec. 70110", _LII_USC + "67"),
        ("IRC 212", _LII_USC + "212")),
    "SE": _law(
        "Box 14, code A: self-employment earnings",
        "An individual's self-employment earnings include the share of a partnership's trade or business income. A "
        "limited partner's share is excluded, other than guaranteed payments for services. In 2026 two appeals courts "
        "held that a state-law label is not enough: a partner with a significant role in running the business is not a limited partner.",
        "Shown for the general partner because it is a disregarded LLC of an individual who is a general partner. "
        "The limited partner individual shows none, and is assumed to have no role in running the fund.",
        ("IRC 1402(a), 1402(a)(13)", _LII_USC + "1402"),
        ("Soroban Capital Partners LP v. Commissioner, No. 25-2079 (2d Cir. Sept. 17, 2026)",
         "https://ww3.ca2.uscourts.gov/decisions/OPN/25-2079_opn.pdf"),
        ("K Alain, L.L.L.P. v. Commissioner, No. 24-60240 (5th Cir. Aug. 12, 2026), replacing Sirius Solutions, 165 F.4th 374",
         "https://www.ca5.uscourts.gov/opinions/pub/24/24-60240-CV1.pdf"),
        ("Instructions for Form 1065 (2025), line 14a", _1065_INSTR)),
    "K1-19": _law(
        "Box 19, code A: cash distributions",
        "Cash paid to the partner goes in box 19 with code A, unless another code applies. Since 2025 the Form 1065 instructions "
        "keep code A for partners not providing services to the partnership.",
        "Used for the four limited partners in every year, and for the general partner through 2024. Tax withheld for the foreign "
        "investor is included, because the law treats it as distributed.",
        ("Draft Instructions for Form 1065 (2026), Dec. 14, 2026, lines 19a and 19b, code A", _1065_DRAFT),
        ("2026 draft Partner's Instructions, box 19, code A", _K1_INSTR),
        ("Instructions for Form 1065 (2024), line 19a", "https://www.irs.gov/pub/irs-prior/i1065--2024.pdf")),
    "K1-19F": _law(
        "Box 19, code F: cash distributed to a partner that performs services",
        "Since the 2025 form, code F reports any cash distributed to a partner that performed services for the partnership and was "
        "allocated income, when the partnership treated the payment as a distribution to a partner. Code A excludes it.",
        "Used from 2025 for all of the general partner's cash, because the general partner manages the fund. That includes cash on "
        "its own 2%. The partner instructions can be read more narrowly, as cash paid for the services, so a statement shows the carried "
        "interest and the own 2% separately. The instructions do not name carried interest. This should be rechecked when the final "
        "2026 instructions are out.",
        ("Draft Instructions for Form 1065 (2026), Dec. 14, 2026, lines 19a and 19b, codes A, F and G", _1065_DRAFT),
        ("Instructions for Form 1065 (2025), line 19, codes A, F and G", _1065_INSTR),
        ("2026 draft Partner's Instructions, box 19, codes A, F and G", _K1_INSTR)),
    "K1-20A": _law(
        "Box 20, code A: investment income",
        "Investment income is reported so partners can figure the investment interest limit on Form 4952.",
        "Interest plus dividends. The fund has no interest expense of its own.",
        ("2026 draft Partner's Instructions, box 20, code A", _K1_INSTR)),
    "K1-L": _law(
        "Item L: tax-basis capital",
        "Item L shows beginning capital, contributions, current-year net income or loss, distributions and ending "
        "capital on the tax basis.",
        "Equal to book capital here because no property is contributed or revalued.",
        ("Instructions for Form 1065 (2025), Item L", _1065_INSTR)),

    # ---- tax-exempt partner ----
    "512c": _law(
        "A tax-exempt partner looks through the partnership",
        "If a partnership carries on a business unrelated to the exempt purpose, the exempt partner includes its share "
        "of that business income, less directly connected deductions, whether or not paid out.",
        "The endowment's share of Carwash LLC income is unrelated business taxable income (UBTI), box 20 code V.",
        ("IRC 512(c)(1)", _LII_USC + "512"),
        ("Treas. Reg. 1.512(c)-1", _LII_CFR + "1.512(c)-1"),
        ("2026 draft Partner's Instructions, box 20, code V", _K1_INSTR)),
    "512b": _law(
        "What stays out of UBTI",
        "Dividends, interest and gains from selling investment property are excluded, along with the deductions "
        "connected to them. A $1,000 specific deduction applies at the partner's own level.",
        "No debt is allowed in this model, so the debt-financed income rules of section 514 do not come up.",
        ("IRC 512(b)(1), (5), (12)", _LII_USC + "512"),
        ("IRC 514", _LII_USC + "514")),

    # ---- foreign partner ----
    "875": _law(
        "A foreign partner is in business if the partnership is",
        "A foreign partner is treated as engaged in a US trade or business when the partnership is engaged in one.",
        "Carwash LLC's business is attributed to the fund and then to the foreign investor, so that share is "
        "effectively connected income (ECI).",
        ("IRC 875(1)", _LII_USC + "875")),
    "864b": _law(
        "Investing for your own account is not a US business",
        "Trading in stocks or securities for one's own account is not a US trade or business, except for dealers.",
        "Gains on Software Co. and Bakery Co. are not ECI. The model assumes neither is a US real property holding "
        "corporation (section 897). It also assumes the manager does no more than manage investments. In YA Global the Tax Court "
        "treated a manager as the fund's agent, so the fund was in a US business and owed withholding tax for its foreign partners.",
        ("IRC 864(b)(2)(A)(ii)", _LII_USC + "864"),
        ("YA Global Investments, LP v. Commissioner, 161 T.C. No. 11 (Nov. 15, 2023), copy hosted by a law firm",
         "https://www.foley.com/wp-content/uploads/2023/11/161-tc-no-11-YA-Global.pdf")),
    "1446": _law(
        "The partnership withholds on a foreign partner's business income",
        "A partnership pays withholding tax on the effectively connected taxable income allocable to foreign partners: "
        "21% for a corporation and 37% for others. Unconnected deductions do not reduce the base.",
        "Applied to the foreign investor's share of Carwash LLC income. The management fee and fund expenses are "
        "treated as unconnected, so they do not reduce it.",
        ("IRC 1446(a)-(c)", _LII_USC + "1446"),
        ("Treas. Reg. 1.1446-2(a), (b)(1)", _LII_CFR + "1.1446-2"),
        ("Instructions for Forms 8804, 8805 and 8813 (12/2026)", _8804_INSTR)),
    "1446-tier": _law(
        "The domestic fund withholds, not Carwash LLC",
        "When a domestic partnership owns the interest, the lower partnership does not have to withhold, even if the "
        "upper partnership has foreign partners, unless a look-through election is made.",
        "The fund is the withholding partnership. No election is modeled.",
        ("Treas. Reg. 1.1446-5(a), (e)", _LII_CFR + "1.1446-5")),
    "1446d": _law(
        "Withheld tax counts as cash paid to the partner",
        "The partner gets a credit for the tax, and the payment is treated as a distribution of money. Installments are "
        "treated as advances taken into account at the end of the partnership's year.",
        "Included in box 19 and in Item L distributions. Reported to the partner on Form 8805, line 10.",
        ("IRC 1446(d)", _LII_USC + "1446"),
        ("Treas. Reg. 1.1446-3(d)(2)(v)", _LII_CFR + "1.1446-3")),
    "1441": _law(
        "30% withholding on US dividends",
        "US-source dividends paid to foreign persons are taxed at 30% unless a treaty lowers the rate, and a US "
        "partnership must withhold on a foreign partner's share. Bank deposit interest is exempt.",
        "Applied to the foreign investor's share of dividends at the full 30%. No treaty rate is modeled. The fund pays out its cash every December 31, "
        "so the share is taxed in the year it is allocated. This is separate from section 1446.",
        ("IRC 1441(a), 1441(c)(10)", _LII_USC + "1441"),
        ("IRC 881(a)(1), 881(d) (corporations)", _LII_USC + "881"),
        ("IRC 871(a)(1)(A), 871(i)(2)(A) (individuals)", _LII_USC + "871"),
        ("Treas. Reg. 1.1441-5(b)(2)(i)(A)", _LII_CFR + "1.1441-5")),

    # ---- carried interest ----
    "1061": _law(
        "Three years for carried interest",
        "Long-term gain on a carried interest is treated as short-term unless the property was held more than three "
        "years. Congress did not change this rule in Public Law 119-21.",
        "The model assumes the carried interest is an applicable partnership interest (API) held by a US individual.",
        ("IRC 1061(a)", _LII_USC + "1061"),
        ("Treas. Reg. 1.1061-4(a), (b)(1)-(3)", _LII_CFR + "1.1061-4")),
    "1061-A": _law(
        "Worksheet A: what the fund tells the carried interest holder",
        "The fund attaches Worksheet A to the K-1 of a carried interest holder. It shows the one-year and three-year "
        "share amounts.",
        "Reported in box 20 with code AM. The IRS FAQ page still lists the older code AH; Publication 541 and the 2025 "
        "and 2026 instructions use AM.",
        ("IRS Section 1061 Worksheet A (rev. 1-10-22)", _WS_A),
        ("IRS Publication 541 (12/2025), Section 1061 Reporting Instructions", "https://www.irs.gov/publications/p541"),
        ("Treas. Reg. 1.1061-6(b)(1)", _LII_CFR + "1.1061-6")),
    "1061-B": _law(
        "Worksheet B: what the owner reports",
        "The owner subtracts the three-year gain amount from the one-year gain amount. The difference moves from "
        "long-term to short-term on Form 8949.",
        "Completed for the individual who owns the general partner. No other carried interests and no sales of the "
        "interest itself are modeled, so lines 2, 5 and 8 are zero.",
        ("IRS Section 1061 Worksheet B", _WS_B),
        ("IRS Section 1061 Reporting Guidance FAQs, Q2-Q4", _FAQ_1061)),
    "1061-cap": _law(
        "The general partner's own investment is outside the three-year rule",
        "Gain on capital the general partner invested itself is excluded if the allocation is made in a similar way to "
        "unrelated investors holding at least 5% of capital. Not bearing the fee or the carried interest does not by "
        "itself break the exception.",
        "Gain on the 2% investment is removed on Worksheet A, line 3. The agreement and books must identify it.",
        ("Treas. Reg. 1.1061-3(c)(3)(ii), (c)(3)(iv)", _LII_CFR + "1.1061-3")),
    "1061-de": _law(
        "A disregarded LLC is ignored for section 1061",
        "Entities disregarded as separate from their owners are disregarded for the section 1061 regulations.",
        "The individual who owns the general partner LLC is treated as the owner taxpayer.",
        ("Treas. Reg. 1.1061-2(a)(1)(v)", _LII_CFR + "1.1061-2")),
    "rates": _law(
        "Top federal rates used for the illustration",
        "The top individual rate is 37% for 2026, and the top rate on long-term capital gain is 20%.",
        "Used only to show what the three-year rule can cost. It ignores the 3.8% net investment income tax, which "
        "applies either way, and state tax.",
        ("IRS news release IR-2025-103 (2026 amounts)",
         "https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill"),
        ("IRC 1(h)(1)(D)", _LII_USC + "1")),

    # ---- partner-level notes ----
    "243": _law(
        "Dividends received by a corporation",
        "A corporation can generally deduct 50% of dividends from US corporations, or 65% when it owns at least 20%.",
        "A partner-level deduction. Mentioned on the corporation's K-1 page, not computed.",
        ("IRC 243(a)(1), 243(c)", _LII_USC + "243")),
    "1411": _law(
        "Net investment income tax",
        "Individuals above an income threshold pay 3.8% on net investment income.",
        "A partner-level tax. Mentioned, not computed.",
        ("IRC 1411(a)(1)", _LII_USC + "1411")),
    "884": _law(
        "Branch profits tax",
        "A foreign corporation can owe a further 30% tax on earnings treated as taken out of its US business.",
        "A partner-level tax. Mentioned, not computed.",
        ("IRC 884(a)", _LII_USC + "884")),

    # ---- refusals ----
    "704c": _law(
        "Property contributed with built-in gain",
        "When a partner contributes property worth more or less than its basis, tax items must account for the difference.",
        "Refused. The model accepts cash contributions only.",
        ("IRC 704(c)(1)(A)", _LII_USC + "704"),
        ("Treas. Reg. 1.704-1(b)(2)(iv)(d), (f), (g)", _LII_CFR + "1.704-1")),
    "743b": _law(
        "Basis adjustments after a transfer or a distribution",
        "Partnership property keeps its basis when an interest is sold, unless a section 754 election is in effect or there "
        "is a substantial built-in loss. Then the basis is adjusted for the buyer. Section 734(b) has a similar rule for "
        "some distributions.",
        "Refused. The model computes no section 743(b) or 734(b) adjustment.",
        ("IRC 743(a), (b)", _LII_USC + "743"),
        ("IRC 734(b)", _LII_USC + "734")),
    "514": _law(
        "Debt-financed income",
        "A tax-exempt partner includes income from debt-financed property in UBTI, in the proportion that the debt used to "
        "buy it bears to its basis.",
        "Refused. The model has no debt.",
        ("IRC 514(a)(1), (c)(1)", _LII_USC + "514")),
    "864c8": _law(
        "Selling an interest in a business partnership",
        "A foreign partner's gain on a partnership interest is effectively connected to the extent the partnership's "
        "assets would produce such gain, and the buyer may have to withhold 10%.",
        "Refused. Selling Carwash LLC needs asset-level facts the model does not have.",
        ("IRC 864(c)(8)", _LII_USC + "864"),
        ("IRC 1446(f)(1)", _LII_USC + "1446")),
}
