// Which of the dashboards' shared filters each tab applies, and, for one it does not, why. The
// filter strip reads it to draw a locked chip (dashed, with a lock, the reason as its title), and
// apiParams reads it to leave that filter out of the request, so a filter is never sent to a
// figure it cannot narrow and never silently ignored. The API answers the same way for a caller
// that does send one (it lists it in scope.not_applied with the same words; backend
// app/api/formulary.py WHY_*, purchase_insights.purchase_not_applied).
//
// Pure (no React, relative imports only): the node tests check the matrix row by row.

/** The shared filters, in the strip's order. "year" and "month" are one choice (the months of the
 *  years picked) and always apply together. */
export type FilterKey = "year" | "month" | "region" | "unit" | "type" | "segment" | "payer" | "status" | "mnc";

/** A filter on one tab: applied (`only`: the values this tab can take, the others shown disabled
 *  with `whyNot`), or not applied, with the reason and what the locked chip shows instead. */
export type Rule =
  | { applies: true; only?: readonly string[]; whyNot?: string }
  | { applies: false; why: string; shows: string };

export type Applicability = Record<FilterKey, Rule>;

// The tabs, as the pages name them (each page's own View type is one of these).
export type FormularyView = "overview" | "consumption" | "mnc" | "doctors" | "items" | "scheme" | "rules";
export type SpendTab = "summary" | "scheme" | "cash" | "oof" | "prices" | "generic";

/** Why a filter does not apply, in plain words (the locked chips' titles). */
export const WHY = {
  statusCompliance: "Compliance is always Formulary ÷ (Formulary + Out of formulary), HCG's rule, whatever status is picked. The status filter applies on Consumption, MNC products and Items.",
  statusDoctors: "Each doctor's row shows formulary, non-formulary and out-of-formulary spend side by side. Pick a status on Items or Consumption.",
  statusScheme: "Scheme brands are restricted and preferred formulary classes by definition.",
  statusRules: "Each brand rule names its own formulary classes.",
  statusOof: "This section is out-of-formulary purchases only, by definition.",
  mncNotItems: "These figures are kept per unit and month, not per item, so the MNC filter cannot narrow them. It applies on Consumption, MNC products and Items.",
  mncRules: "Brand rules are HCG's class rules. The MNC filter applies on Consumption, MNC products and Items.",
  consumablesCompliance: "Compliance covers drugs only (Onco and Non-Onco). Consumables are on the Consumption and MNC products tabs.",
  consumablesItems: "Items lists drugs. Consumables are on the Consumption and MNC products tabs.",
  consumablesPurchases: "HCG's purchase scope covers drugs only.",
  patientPurchases: "Purchases are not linked to a patient, so the Patient type filter does not apply here.",
  payerPurchases: "Purchases are not linked to a patient, so the Payer filter does not apply here.",
  payerScheme: "Scheme brand views count GOV-billed spend only; the Payer filter does not apply here.",
  payerRules: "Each brand rule names its own payers (e.g. scheme patients only); the Payer filter does not apply here.",
  payerSpendScheme: "HCG's scheme rules are for scheme (GOV) patients, so these views count GOV-billed lines only.",
  payerSpendSummary: "Scheme (with HCG's Attis and Healthium slices) counts scheme (GOV) patients; Cash & TPA counts cash and TPA patients; out of formulary counts purchases, which have no payer. Pick a payer in the Cash & TPA section.",
} as const;

/** The material types a drug-only figure takes. */
export const DRUG_SEGMENTS = ["onco", "non-onco"] as const;
/** The payers the Cash & TPA section takes: HCG's cash rule, the backend's app/api/spend.py
 *  CASH_PAYERS (which its Payer= check enforces). Fixed here, not read from /spend/meta, because
 *  the rule is applied wherever a section's request is built, and not every builder has meta. */
export const CASH_PAYERS = ["CASH", "CASH(TPA)"] as const;

const APPLIES: Rule = { applies: true };
const locked = (why: string, shows: string): Rule => ({ applies: false, why, shows });
const drugs = (whyNot: string): Rule => ({ applies: true, only: DRUG_SEGMENTS, whyNot });

/** True when a pick names values but none the tab's rule takes (Consumables alone on a drugs-only
 *  section): the tab then has nothing for that pick, which is never the same as every value. A
 *  filter the tab does not apply leaves it whole. */
export function leavesNothing(rule: Rule, picked: readonly string[]): boolean {
  const only = rule.applies ? rule.only : undefined;
  return !!only && picked.length > 0 && !picked.some((k) => only.includes(k));
}

/** Every filter applied: the starting point each tab overrides. */
const all = (): Applicability => ({
  year: APPLIES, month: APPLIES, region: APPLIES, unit: APPLIES, type: APPLIES,
  segment: APPLIES, payer: APPLIES, status: APPLIES, mnc: APPLIES,
});

/** Formulary Compliance: the compliance tabs are drugs only and never apply a status or an MNC
 *  group (the ratio is HCG's; their figures are kept per unit and month); Consumption, MNC
 *  products and Items are item-level and take every filter. */
export function formularyApplies(view: FormularyView): Applicability {
  switch (view) {
    case "consumption":
    case "mnc":
      return all();
    case "items":
      return { ...all(), segment: drugs(WHY.consumablesItems) };
    case "doctors":
      return { ...all(), segment: drugs(WHY.consumablesCompliance), status: locked(WHY.statusDoctors, "All, side by side"), mnc: locked(WHY.mncNotItems, "Not per item") };
    case "scheme":
      return {
        ...all(), segment: drugs(WHY.consumablesCompliance), payer: locked(WHY.payerScheme, "GOV schemes only"),
        status: locked(WHY.statusScheme, "Restricted & preferred"), mnc: locked(WHY.mncNotItems, "Not per item"),
      };
    case "rules":
      return {
        ...all(), segment: drugs(WHY.consumablesCompliance), payer: locked(WHY.payerRules, "Set by each rule"),
        status: locked(WHY.statusRules, "Set by each rule"), mnc: locked(WHY.mncRules, "Not for brand rules"),
      };
    case "overview":
    default:
      return { ...all(), segment: drugs(WHY.consumablesCompliance), status: locked(WHY.statusCompliance, "Not for compliance"), mnc: locked(WHY.mncNotItems, "Not per item") };
  }
}

/** IP & OP Revenue: every filter applies, on the Overview and on Items alike (its sales lines are
 *  item-level), so the rule takes no tab. */
export function revenueApplies(): Applicability {
  return all();
}

/** Spend Analysis: the sections read from patients' bills take every filter (Scheme is GOV
 *  patients and Cash & TPA its two payers by definition, the Summary each section's own); the
 *  purchase sections have no patient type or payer and cover drugs only, and out of formulary is
 *  out-of-formulary purchases by definition. */
export function spendApplies(section: SpendTab): Applicability {
  const purchases = (status: Rule): Applicability => ({
    ...all(), segment: drugs(WHY.consumablesPurchases), status,
    type: locked(WHY.patientPurchases, "Not for purchases"), payer: locked(WHY.payerPurchases, "Not for purchases"),
  });
  switch (section) {
    case "scheme":
      return { ...all(), payer: locked(WHY.payerSpendScheme, "Scheme patients (GOV)") };
    case "cash":
      return { ...all(), payer: { applies: true, only: CASH_PAYERS, whyNot: "Cash & TPA counts cash and insurance (TPA) patients." } };
    case "oof":
      return purchases(locked(WHY.statusOof, "Out of formulary"));
    case "prices":
    case "generic":
      return purchases(APPLIES);
    case "summary":
    default:
      return { ...all(), payer: locked(WHY.payerSpendSummary, "Each section's own") };
  }
}
