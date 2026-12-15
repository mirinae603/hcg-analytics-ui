'use client'
// The material types (GET /meta/categories) for the pages' "Type" chip (hooks/useMaterialType), and
// which registry KPIs can be cut by one. The per-card category chip that lived here was retired in
// v10 slice 4d: every page now offers one Type chip in its filter row, kept in the address bar,
// where every figure on the page moves with it (DESIGN.md "Filter strip and chips"). The rules
// for which types a page offers are lib/categoryChoice.
import { useCallback, useEffect, useState } from 'react'
import { DASHBOARD_API_BASE_URL } from '@/utils/config'
import type { CardDomain, CategoryCoverage, CategoryOption } from '@/lib/categoryChoice'

export type { CardDomain, CategoryCoverage, CategoryOption }

// One request for the session, shared by every Type chip on the page. The list is a static
// snapshot on the backend, so caching it for the session cannot go stale.
export type OptionsStatus = 'loading' | 'ready' | 'error'

let OPTIONS_PROMISE: Promise<CategoryOption[]> | null = null

function loadOptions(): Promise<CategoryOption[]> {
  if (!OPTIONS_PROMISE) {
    OPTIONS_PROMISE = fetch(`${DASHBOARD_API_BASE_URL}/meta/categories`)
      .then((r) => {
        if (!r.ok) throw new Error(`meta/categories ${r.status}`)
        return r.json()
      })
      .then((j) => {
        const cats = Array.isArray(j?.categories) ? (j.categories as CategoryOption[]) : []
        // An empty list is a failure too: the control would open onto nothing and the
        // reader would be left prodding a dead chip.
        if (!cats.length) throw new Error('meta/categories returned no categories')
        return cats
      })
      .catch((e) => {
        // Do not memoise a failure — a transient error would otherwise disable every
        // category control for the rest of the session, and Retry could never recover.
        OPTIONS_PROMISE = null
        throw e
      })
  }
  return OPTIONS_PROMISE
}

/** Reset hook for tests, Retry, and a hard data refresh. */
export function resetCategoryOptions() {
  OPTIONS_PROMISE = null
}



/**
 * Registry KPI keys whose `/kpi/{key}` endpoints really honour `?Category=`.
 *
 * This is the generic drill-down page's version of "does this card have a control" —
 * it renders one chart for whichever KPI it was routed to, so it cannot decide at
 * author time. Mirrors `respects_category` on GET /drill/matrix, which the backend
 * computes from the data rather than declaring; every entry was confirmed by curling
 * the endpoint with and without the param and diffing the response.
 *
 * The procurement entries below are served by a REGRAIN, not by a column: the
 * aggregates were cut past material grain (kpi_vendor_volume is plant x vendor,
 * kpi_fill_rate is one row per plant), so the backend rebuilds the request from
 * fact_po / fact_grn at material grain. That is invisible from the response, which is
 * exactly why this list and GET /meta/category-support exist.
 *
 * The absentees: kpi_consumption_by_department is plant x cost-centre x month with no
 * rebuild, and vendor-lead-time REFUSES the cut outright (400) because re-applying its
 * `gr_lines >= 3` median gate inside a bucket changes the vendor population it counts.
 * Note also that a `category` column is not evidence of support — kpi_purchase_value
 * carries the PO SPEND taxonomy, 1,360 values like "BARBOUR SUTURE", which is a
 * different dimension that happens to share the name.
 */
export const CATEGORY_CAPABLE_KPIS = new Set([
  'current-stock-value', 'inventory-aging', 'aging-distribution', 'days-on-hand',
  'inventory-health-score', 'non-moving-inventory', 'inventory-risk', 'stock-change',
  'near-expiry', 'inventory-turnover-ratio', 'inventory-valuation',
  'unit-sold-per-sku',
  'stock-radar', 'aging-risk-forecast', 'fulfillment-rate',
  'reorder-priority', 'replenishment',
  // Procurement. Every one of these was curled with and without the param and diffed;
  // `vendor-lead-time` is deliberately absent (it answers 400, not a filtered number).
  'purchase-value', 'monthly-purchase-value', 'procurement-variance',
  'vendor-volume-contribution', 'purchase-by-location', 'procurement-cycle-time',
  'fill-rate', 'vendor-volume-vs-margin',
])

/**
 * Which of those KPIs are PROCUREMENT, i.e. measured in purchase orders rather than in
 * stock on hand. Only the generic drill-down page needs this — every bespoke page names
 * its own domain — but it matters: on the stock domain Unclassified is hidden for
 * holding Rs 0.00 of stock, and on procurement it is the largest bucket there is.
 */
export const PROCUREMENT_KPIS = new Set([
  'purchase-value', 'monthly-purchase-value', 'procurement-variance',
  'vendor-volume-contribution', 'purchase-by-location', 'procurement-cycle-time',
  'fill-rate', 'vendor-volume-vs-margin',
])


/** The material types from `/meta/categories` (one request for the session), whether they have
 *  landed, and `retry`, which throws away a failed answer so every control recovers together. */
export function useCategoryOptions(): { options: CategoryOption[]; status: OptionsStatus; retry: () => void } {
  const [options, setOptions] = useState<CategoryOption[]>([])
  const [status, setStatus] = useState<OptionsStatus>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    setStatus((s) => (s === 'error' ? 'loading' : s))
    loadOptions().then(
      (o) => { if (alive) { setOptions(o); setStatus('ready') } },
      () => { if (alive) { setOptions([]); setStatus('error') } },
    )
    return () => { alive = false }
  }, [attempt])

  const retry = useCallback(() => { resetCategoryOptions(); setAttempt((n) => n + 1) }, [])
  return { options, status, retry }
}
