/**
 * Spotting an expense filed under the wrong category, from what its note (and,
 * for company expenses, the vendor) says. The forms show the hint in red
 * before saving, and the Approvals list shows it so an admin can move the
 * claim. Rules are plain keyword checks: cheap, predictable, and easy to add
 * to when a new kind of mistake turns up.
 */

export interface CategoryHint {
  /** The category it most likely belongs in; null when it is not an expense at all. */
  suggest: string | null;
  message: string;
}

interface Rule {
  words: RegExp;
  suggest: string | null;
  why: string;
}

const CLEANING = /duster|scrub|ezee|\bsurf\b|acid|glove|mask|phenyl|harpic|colin|lizol|\bmop|chemical|chemcal|detergent|bleach|jhadu|wiper|sponge|towel|brush/i;

/** Staff claims: RAPIDO | OTHER_TRAVEL | OFFICE | MATERIALS | PHONE | FOOD | REPAIRS | MISCELLANEOUS. */
const STAFF_RULES: Rule[] = [
  { words: /salary/i, suggest: null, why: "A salary or salary advance is not an expense. Record it in Payroll (or Advances), not here." },
  { words: /deduct|helmet/i, suggest: null, why: "Money taken back from a hero's pay is not a company cost. Record it as a deduction in Payroll." },
  { words: CLEANING, suggest: "MATERIALS", why: "Dusters, scrubbers, Ezee, acid, gloves and the like are cleaning materials." },
  { words: /recharge|\bsim\b|wifi|wi-fi|broadband|mobile bill|phone bill/i, suggest: "PHONE", why: "Phone recharges, SIM cards and WiFi go under Phone recharge / SIM." },
  { words: /rapido|bike taxi/i, suggest: "RAPIDO", why: "A Rapido ride goes under Rapido / bike taxi, with its booking." },
  { words: /\bauto\b|\bcab\b|\bbus\b|\bola\b|\buber\b|rickshaw|parcel|percel|porter|site visit|to office|cx loc|without bike|transfer|fuel|petrol|diesel/i, suggest: "OTHER_TRAVEL", why: "Fares, deliveries and fuel go under Auto / cab / bus." },
  { words: /repair|servic|mistri/i, suggest: "REPAIRS", why: "Repairing a machine or the office goes under Repairs." },
  { words: /food|samosa|sweet|cake|snack|\btea\b|chai|nashta|lunch|dinner|biscuit|welcome|ceremony|party/i, suggest: "FOOD", why: "Food and refreshments for staff go under Food & refreshments." },
  { words: /water|stationer|extension|\bpen\b|register|printout|xerox|tape|tissue|diary|diaries/i, suggest: "OFFICE", why: "Things bought for the office go under For office." },
];

/** A hint for a staff claim, or null when its category looks right. */
export function staffCategoryHint(category: string | undefined, note: string | null | undefined): CategoryHint | null {
  const text = (note ?? "").trim();
  if (!category || !text) return null;
  for (const rule of STAFF_RULES) {
    if (!rule.words.test(text)) continue;
    if (rule.suggest === null) return { suggest: null, message: rule.why };
    if (rule.suggest === category) return null;
    // Travel words inside a materials or repair claim ("acid from shop by rapido") do not move it.
    if ((rule.suggest === "RAPIDO" || rule.suggest === "OTHER_TRAVEL") && category !== "MISCELLANEOUS" && category !== "OFFICE") return null;
    // A Rapido ride is not "other travel" and the other way round only when nothing else matched.
    if (rule.suggest === "OTHER_TRAVEL" && category === "RAPIDO") return null;
    return { suggest: rule.suggest, message: rule.why };
  }
  return null;
}

/** Company expense categories (company-expense.rules.ts in the backend). */
const COMPANY_RULES: Rule[] = [
  { words: /salary|wages|payroll/i, suggest: null, why: "Salaries go through Payroll, not here." },
  { words: /platform fee|gateway|zoho payment|razorpay|phonepe|paytm|transaction fee|transaction charge|settlement|bank charge|\bmdr\b/i, suggest: "BANK_CHARGES", why: "Payment gateway and transaction fees (Zoho Payments, Razorpay, PhonePe) go under Bank charges, not software." },
  { words: /repair|servicing|maintenance|mistri|plumber|electrician/i, suggest: "REPAIRS", why: "Repairs go under Repairs & maintenance." },
  { words: /vacuum|vaccum|machine|compressor|pressure washer|\bpump\b|drill|ladder|equipment/i, suggest: "EQUIPMENT", why: "A machine or tool that lasts for years is an asset: Machines & equipment." },
  { words: CLEANING, suggest: "CHEMICALS", why: "Cleaning supplies go under Chemicals & cleaning material." },
  { words: /\brent\b|kiraya/i, suggest: "RENT", why: "Office or godown rent goes under Rent." },
  { words: /electric|bijli|power bill/i, suggest: "ELECTRICITY", why: "Electricity bills go under Electricity." },
  { words: /facebook|\bmeta\b|instagram|google ads|adwords|\bads?\b|pamphlet|banner|hoarding|marketing/i, suggest: "ADVERTISING", why: "Ads and promotion go under Ads & marketing." },
  { words: /\bca\b|chartered|legal|advocate|lawyer|consult|audit|gst filing|bcc/i, suggest: "PROFESSIONAL", why: "CA, legal and consultant fees go under CA / legal / consultant fees." },
  { words: /petrol|diesel|\bfuel\b|\bcng\b/i, suggest: "FUEL", why: "Fuel goes under Fuel & vehicle." },
  { words: /wifi|wi-fi|broadband|airtel|\bjio\b|recharge|\bsim\b|telephone|mobile bill/i, suggest: "PHONE_INTERNET", why: "WiFi, phone and recharges go under WiFi, phone & recharge." },
  { words: /software|hosting|domain|server|digitalocean|\baws\b|zoho|subscription|\bapp\b/i, suggest: "TECH", why: "Software and hosting go under Software, app & tech." },
];

/** A hint for a company expense, from its note and vendor, or null when it looks right. */
export function companyCategoryHint(category: string | undefined, note: string | null | undefined, vendor: string | null | undefined): CategoryHint | null {
  const text = `${note ?? ""} ${vendor ?? ""}`.trim();
  if (!category || !text) return null;
  for (const rule of COMPANY_RULES) {
    if (!rule.words.test(text)) continue;
    if (rule.suggest === null) return { suggest: null, message: rule.why };
    if (rule.suggest === category) return null;
    return { suggest: rule.suggest, message: rule.why };
  }
  return null;
}
