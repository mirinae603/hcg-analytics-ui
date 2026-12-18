// Which of the dashboards' shared filters each tab applies, and, for one it does not, why. The
// filter strip reads it to draw a locked chip (dashed, with a lock, the reason as its title), and
// apiParams reads it to leave that filter out of the request, so a filter is never sent to a
// figure it cannot narrow and never silently ignored. The API answers the same way for a caller
// that does send one (it lists it in scope.not_applied with the same words; backend
// app/api/formulary.py WHY_*, purchase_insights.purchase_not_applied).
//
// Pure (no React, relative imports only): the node tests check the matrix row by row.

/** The shared filters, in the strip's order. "year" and "month" are one choice (the months of the
 *  years picked) and always apply together. "item", "manufacturer" and "generic" are the search
 *  filters (material-level, so they apply where the MNC group does). */
export type FilterKey =
  | "year" | "month" | "region" | "unit" | "type" | "segment" | "payer" | "payerGroup" | "status" | "mnc"
  | "item" | "manufacturer" | "generic";

/** A filter on one tab: applied (`only`: the values this tab can take, the others shown disabled
 *  with `whyNot`), or not applied, with the reason and what the locked chip shows instead. For
 *  "payerGroup", `only` lists the payers (buckets) whose groups the tab takes: the scheme views'
 *  GOV, Cash & TPA's two. */
export type Rule =
  | { applies: true; only?: readonly string[]; whyNot?: string }
  | { applies: false; why: string; shows: string };

export type Applicability = Record<FilterKey, Rule>;

// The tabs, as the pages name them (each page's own View type is one of these).
export type FormularyView = "overview" | "consumption" | "mnc" | "doctors" | "items" | "scheme" | "rules";
export type SpendTab = "summary" | "scheme" | "cash" | "oof" | "prices" | "generic" | "duplicates";

/** Why a filter does not apply, in plain words (the locked chips' titles). */
export const WHY = {
  statusCompliance: "Compliance is always Formulary ÷ (Formulary + Out of formulary), HCG's rule, whatever status is picked. The status filter applies on Consumption, MNC products and Items.",
  statusDoctors: "Each doctor's row shows formulary, non-formulary and out-of-formulary spend side by side. Pick a status on Items or Consumption.",
  statusScheme: "Scheme brands are restricted and preferred formulary classes by definition.",
  statusRules: "Each brand rule names its own formulary classes.",
  mncNotItems: "These figures are kept per unit and month, not per item, so the MNC filter cannot narrow them. It applies on Consumption, MNC products and Items.",
  mncRules: "Brand rules are HCG's class rules. The MNC filter applies on Consumption, MNC products and Items.",
  consumablesCompliance: "Compliance covers drugs only (Onco and Non-Onco). Consumables are on the Consumption and MNC products tabs.",
  consumablesItems: "Items lists drugs. Consumables are on the Consumption and MNC products tabs.",
  consumablesPurchases: "HCG's out-of-formulary, price and generic reports are on drug purchases; consumables are counted in Scheme brands and Cash & TPA.",
  consumablesDuplicates: "Duplicate molecules compares drugs by strength and form; consumables have neither.",
  patientPurchases: "Purchases are not linked to a patient, so the Patient type filter does not apply here.",
  payerPurchases: "Purchases are not linked to a patient, so the Payer filter does not apply here.",
  payerScheme: "Scheme brand views count GOV-billed spend only; the Payer filter does not apply here.",
  payerRules: "Each brand rule names its own payers (e.g. scheme patients only); the Payer filter does not apply here.",
  payerSpendScheme: "HCG's scheme rules are for scheme (GOV) patients, so these views count GOV-billed lines only.",
  payerSpendSummary: "Scheme (with HCG's Attis and Healthium slices) counts scheme (GOV) patients; Cash & TPA counts cash and TPA patients; out of formulary counts purchases, which have no payer. Pick a payer in the Cash & TPA section.",
  payerGroupNeedsPayer: "Payer groups narrow the payers picked: pick one or more payers (Cash, TPA, GOV or Not in payer master), not all of them, and their groups are offered here.",
  payerGroupOneGroup: "Cash and Not in payer master are one group each; pick TPA or GOV to choose among their payer groups.",
  payerGroupPurchases: "Purchases are not linked to a patient, so the Payer group filter does not apply here.",
  payerGroupRules: "Each brand rule names its own payers; the Payer group filter does not apply here.",
  payerGroupSummary: "Pick a payer group in the Scheme brands or Cash & TPA section.",
  searchNotItems: "These figures are kept per unit and month, not per item. Pick items, manufacturers or molecules on Consumption, MNC products or Items — Items shows their compliance.",
  searchRules: "Brand rules are HCG's class rules. Item, manufacturer and molecule picks apply on Consumption, MNC products and Items.",
  statusSpend: "HCG's spend analysis splits by payer (Cash, TPA, GOV), not by formulary status.",
  itemSpendBrand: "On Spend Analysis the Brand filter picks an item (with what switching it would add).",
} as const;

/** The material types a drug-only figure takes. */
export const DRUG_SEGMENTS = ["onco", "non-onco"] as const;
/** The payers the scheme views count: scheme (GOV) patients, by definition. */
export const SCHEME_PAYERS = ["GOV"] as const;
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
  segment: APPLIES, payer: APPLIES, payerGroup: APPLIES, status: APPLIES, mnc: APPLIES,
  item: APPLIES, manufacturer: APPLIES, generic: APPLIES,
});

/** The three search filters, all locked for the same reason. */
const noSearch = (why: string, shows: string): Pick<Applicability, "item" | "manufacturer" | "generic"> =>
  ({ item: locked(why, shows), manufacturer: locked(why, shows), generic: locked(why, shows) });

/** Formulary Compliance: the compliance tabs are drugs only and never apply a status, an MNC
 *  group or a search pick (the ratio is HCG's; their figures are kept per unit and month);
 *  Consumption, MNC products and Items are item-level and take every filter. The payer group
 *  narrows wherever the payer does; the scheme views take GOV's groups only. */
export function formularyApplies(view: FormularyView): Applicability {
  const notItems = noSearch(WHY.searchNotItems, "Not per item");
  switch (view) {
    case "consumption":
    case "mnc":
      return all();
    case "items":
      return { ...all(), segment: drugs(WHY.consumablesItems) };
    case "doctors":
      return { ...all(), ...notItems, segment: drugs(WHY.consumablesCompliance), status: locked(WHY.statusDoctors, "All, side by side"), mnc: locked(WHY.mncNotItems, "Not per item") };
    case "scheme":
      return {
        ...all(), ...notItems, segment: drugs(WHY.consumablesCompliance), payer: locked(WHY.payerScheme, "GOV schemes only"),
        payerGroup: { applies: true, only: SCHEME_PAYERS },
        status: locked(WHY.statusScheme, "Restricted & preferred"), mnc: locked(WHY.mncNotItems, "Not per item"),
      };
    case "rules":
      return {
        ...all(), ...noSearch(WHY.searchRules, "Not for brand rules"), segment: drugs(WHY.consumablesCompliance),
        payer: locked(WHY.payerRules, "Set by each rule"), payerGroup: locked(WHY.payerGroupRules, "Set by each rule"),
        status: locked(WHY.statusRules, "Set by each rule"), mnc: locked(WHY.mncRules, "Not for brand rules"),
      };
    case "overview":
    default:
      return { ...all(), ...notItems, segment: drugs(WHY.consumablesCompliance), status: locked(WHY.statusCompliance, "Not for compliance"), mnc: locked(WHY.mncNotItems, "Not per item") };
  }
}

/** IP & OP Revenue: every filter applies, on the Overview, Items and Molecule margin alike (its
 *  sales lines are item-level), so the rule takes no tab. */
export function revenueApplies(): Applicability {
  return all();
}

/** Spend Analysis: HCG's spend analysis splits by payer, never by formulary status, so no tab
 *  takes a status; the Brand filter is its item pick. The sections read from patients' bills take
 *  every other filter, consumables included (Scheme is GOV patients and Cash & TPA its two payers
 *  by definition, with their payer groups; the Summary each section's own); the purchase sections
 *  have no patient type, payer or payer group and are HCG's drug-purchase reports. Manufacturer
 *  and molecule picks apply everywhere (purchases are matched by material too). Duplicate
 *  molecules reads patients' bills over every payer, drugs only (it compares strength and form),
 *  and has no brand switch, so the Item chip is its item pick. */
export function spendApplies(section: SpendTab): Applicability {
  const spend = (): Applicability => ({ ...all(), status: locked(WHY.statusSpend, "Not used"), item: locked(WHY.itemSpendBrand, "Use Brand") });
  switch (section) {
    case "scheme":
      return { ...spend(), payer: locked(WHY.payerSpendScheme, "Scheme patients (GOV)"), payerGroup: { applies: true, only: SCHEME_PAYERS } };
    case "cash":
      return {
        ...spend(), payer: { applies: true, only: CASH_PAYERS, whyNot: "Cash & TPA counts cash and insurance (TPA) patients." },
        payerGroup: { applies: true, only: CASH_PAYERS },
      };
    case "oof":
    case "prices":
    case "generic":
      return {
        ...spend(), segment: drugs(WHY.consumablesPurchases),
        type: locked(WHY.patientPurchases, "Not for purchases"), payer: locked(WHY.payerPurchases, "Not for purchases"),
        payerGroup: locked(WHY.payerGroupPurchases, "Not for purchases"),
      };
    case "duplicates":
      return { ...all(), segment: drugs(WHY.consumablesDuplicates), status: locked(WHY.statusSpend, "Not used") };
    case "summary":
    default:
      return { ...spend(), payer: locked(WHY.payerSpendSummary, "Each section's own"), payerGroup: locked(WHY.payerGroupSummary, "Each section's own") };
  }
}
