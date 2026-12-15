'use client'

import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from '@headlessui/react'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { TbBuildingHospital, TbBuildings, TbChevronDown } from 'react-icons/tb'
import { CHIP_LABEL_CLASS, CHIP_VALUE_CLASS, chipClass } from '@/components/portfolio/ledger/chip'
import { buttonClass } from '@/components/hcg/Button'
import { useRegion, displayRegion } from '@/context/RegionContext'
import { byKey } from '@/lib/kpiRegistry'
import { DASHBOARD_API_BASE_URL } from '@/utils/config'

type Plant = { id: number; name: string; code: string; avatar: string; domains: string[] }

// Which data domain the current page belongs to — so we only offer plants that
// actually have data for it (a corporate office has no inventory, etc.).
const FC_PATHS = ['/salesQuantityForecast', '/cashFlowForecast', '/stockReplenishmentForecast']
function sectionDomain(pathname: string): string | null {
  if (pathname.startsWith('/kpi/')) return byKey(pathname.split('/')[2] || '')?.portfolio ?? null
  if (pathname.startsWith('/inventory')) return 'inventory'
  if (pathname.startsWith('/procurement')) return 'procurement'
  if (pathname.startsWith('/consumption')) return 'consumption'
  if (pathname.startsWith('/forecasting') || FC_PATHS.includes(pathname)) return 'forecasting'
  if (pathname.startsWith('/formulary')) return 'formulary'   // HIS pharmacy sales hospitals
  if (pathname.startsWith('/spend')) return 'formulary'       // same HIS sales, same hospitals
  return null   // executive summary etc. → show every plant
}

// Inline hospital icon — no external image (the old icons8 URL was blocked). Ink on the ledger
// tint: the hospital picker wears the filter chips' look, not a blue of its own.
function PlantIcon({ code, size = 22 }: { code?: string; size?: number }) {
  const isAll = !code || code === 'ALL'
  const Icon = isAll ? TbBuildings : TbBuildingHospital
  return (
    <span aria-hidden="true" className="flex shrink-0 items-center justify-center rounded-mark bg-surface-tint text-ink" style={{ width: size, height: size }}>
      <Icon size={Math.round(size * 0.62)} />
    </span>
  )
}

const ALL_PLANTS: Plant = { id: -1, name: 'All Plants', code: 'ALL', avatar: '', domains: [] }

export default function RegionFilter() {
  const { selectedRegion, setSelectedRegion } = useRegion()
  const [regions, setRegions] = useState<Plant[]>([ALL_PLANTS])
  const [query, setQuery] = useState('')
  const pathname = usePathname() || ''
  const domain = sectionDomain(pathname)

  useEffect(() => {
    fetch(`${DASHBOARD_API_BASE_URL}/meta/plants`)
      .then((r) => r.json())
      .then((d) => {
        const list: Plant[] = (d.plants || []).map((p: any, i: number) => ({
          id: i, name: p.name, code: p.code, avatar: '', domains: p.domains || [],
        }))
        if (list.length) setRegions(list.some((r) => r.code === 'ALL') ? list : [ALL_PLANTS, ...list])
      })
      .catch(() => {})
  }, [])

  // If the selected plant has no data for the section we're now on, fall back to
  // All Plants so the page never shows a confusing wall of zeros.
  useEffect(() => {
    if (!domain || selectedRegion.code === 'ALL') return
    const r = regions.find((x) => x.code === selectedRegion.code)
    if (r && r.domains.length && !r.domains.includes(domain)) setSelectedRegion(ALL_PLANTS as any)
  }, [domain, regions]) // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = regions.filter((r) => {
    if (r.code !== 'ALL' && domain && r.domains.length && !r.domains.includes(domain)) return false
    if (!query) return true
    return r.name.toLowerCase().includes(query.toLowerCase()) || r.code?.toLowerCase().includes(query.toLowerCase())
  })

  return (
    /* Clearing the query on select stops a stale filter from greeting the user next
       time they open the menu — previously it reopened still showing one result. */
    <Listbox value={selectedRegion} onChange={(r) => { setSelectedRegion(r); setQuery('') }}>
      <div className="relative mt-0">
        <ListboxButton className={`${chipClass('default')} cursor-pointer`}>
          <span className={CHIP_LABEL_CLASS}>Hospital</span>
          <span className={`${CHIP_VALUE_CLASS.default} max-w-[9rem] truncate sm:max-w-[14rem]`}>{displayRegion(selectedRegion.name)}</span>
          <span aria-hidden="true" className="absolute right-[3px] top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center text-sub"><TbChevronDown size={14} /></span>
        </ListboxButton>

        {/* `anchor` portals the panel to the top layer and flips it when it would run
            off-screen. The old `absolute z-10` sat inside the header's stacking context,
            so on short viewports the list was clipped by the header instead of flipping. */}
        <ListboxOptions
          anchor={{ to: 'bottom start', gap: 8 }}
          className="z-[70] w-[calc(100vw-2rem)] sm:w-[max(var(--button-width),20rem)] sm:max-w-[26rem]
                     max-h-[min(20rem,var(--anchor-max-height,20rem))] overflow-y-auto overscroll-contain
                     rounded-control border border-rule bg-surface pb-1 text-body-sm text-ink shadow-overlay focus:outline-none scroll-inner"
        >
          {/* z-20 is the actual bug fix. Every ListboxOption below carries `relative`,
              which paints it in the same stacking context — with no z-index here, the
              rows scrolled straight over the search field. The solid background and
              bottom rule give the scrolled list somewhere to visibly stop. */}
          <div className="sticky top-0 z-20 border-b border-line bg-surface px-2 pb-2 pt-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search hospital…"
              aria-label="Search hospital"
              className="h-9 w-full rounded-control border border-field-edge bg-surface px-2.5 text-body text-ink placeholder:text-placeholder focus:border-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
              onClick={(e) => e.stopPropagation()}
              /* Listbox owns type-ahead: without this, typing "b" jumped the selection
                 to a plant instead of filtering, and space closed the menu. */
              onKeyDown={(e) => { if (e.key !== 'Escape' && e.key !== 'Enter') e.stopPropagation() }}
            />
          </div>
          <div className="pt-1">
            {filtered.map((region) => (
              <ListboxOption key={region.id} value={region}
                className="group relative mx-1 cursor-pointer select-none rounded-control py-2.5 pl-2.5 pr-3 text-ink transition-colors hover:bg-surface-sunk data-focus:bg-surface-sunk data-selected:bg-selected data-selected:font-semibold sm:py-2">
                <div className="flex items-center gap-2.5">
                  <PlantIcon code={region.code} size={22} />
                  {/* min-w-0 lets the name truncate instead of shoving the code off the
                      panel — long names used to push "HC40" past the right edge. */}
                  <span className="block truncate min-w-0 flex-1">{displayRegion(region.name)}</span>
                  {region.code && region.code !== 'ALL' && (
                    <span className="shrink-0 text-meta text-sub tnum">{region.code}</span>
                  )}
                </div>
              </ListboxOption>
            ))}
            {/* Two different empty states. Saying "no hospital with data here" to
                someone who simply mistyped a name is misleading — it reads as a data
                gap when it is a search miss. */}
            {!filtered.length && (
              <div className="px-4 py-6 text-center">
                {query ? (
                  <>
                    <div className="text-body-sm text-sub">No hospital matches “{query}”.</div>
                    <button type="button" onClick={() => setQuery('')} className={`${buttonClass('ghost')} mt-2`}>
                      Clear search
                    </button>
                  </>
                ) : (
                  <div className="text-body-sm text-sub">No hospital has data for this section.</div>
                )}
              </div>
            )}
          </div>
        </ListboxOptions>
      </div>
    </Listbox>
  )
}
