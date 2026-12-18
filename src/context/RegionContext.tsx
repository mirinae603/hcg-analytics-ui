// src/context/RegionContext.tsx
'use client'
import { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import { useDashboardUnits } from '@/context/DashboardUnitsContext'

export interface Region {
  id: number
  name: string
  avatar: string
  code?: string
}

interface RegionContextType {
  selectedRegion: Region
  setSelectedRegion: (region: Region) => void
}

export const defaultRegion: Region = {
 id: 0, name: 'All Plants', code: 'ALL', avatar: '',
}

// The value above ("All Plants") is a functional sentinel — it's sent as-is in every
// `Plant=` query param and the backend matches it literally to mean "no filter, show
// everything." Renaming it would silently break that default view on every page. Display
// code should never render `region.name`/`selectedRegion.name` directly — call this
// instead, so the SCREEN says "Hospital" (per the client's terminology ask) while the
// value that actually goes over the wire stays byte-identical to what the backend expects.
export const displayRegion = (name?: string | null) =>
  name === 'All Plants' ? 'All Hospitals' : (name ?? 'All Hospitals')

const RegionContext = createContext<RegionContextType | undefined>(undefined)

export const RegionProvider = ({ children }: { children: ReactNode }) => {
  const [selectedRegion, setRegion] = useState<Region>(defaultRegion)

  // Restore the last-selected plant so a refresh / shared deep-link keeps context.
  useEffect(() => {
    try {
      const saved = localStorage.getItem('selectedRegion')
      if (saved) setRegion(JSON.parse(saved))
    } catch { /* noop */ }
  }, [])

  const setSelectedRegion = (region: Region) => {
    setRegion(region)
    try { localStorage.setItem('selectedRegion', JSON.stringify(region)) } catch { /* noop */ }
  }

  return (
    <RegionContext.Provider value={{ selectedRegion, setSelectedRegion }}>
      {children}
    </RegionContext.Provider>
  )
}

export const useRegion = () => {
  const context = useContext(RegionContext)
  if (!context) {
    throw new Error('useRegion must be used within RegionProvider')
  }
  return context
}

/** What a hospital row on a card does. On a dashboard (DashboardUnitsContext) it adds that unit to
 *  the page's own Unit filter, or takes it out when it is picked already (the last one out is
 *  every unit again). Elsewhere it selects that hospital in the header selector, or goes back to
 *  all hospitals when the row is the one already selected: by SAP plant code + SAP name, the pair
 *  the backend resolves (an HIS name there would mean "all"). */
export const useSelectHospital = () => {
  const { setSelectedRegion } = useRegion()
  const units = useDashboardUnits()
  return (h: { plant: string; name: string; selected?: boolean }) => {
    if (units) units.toggle(h.plant)
    else setSelectedRegion(h.selected ? defaultRegion : { id: 0, name: h.name, code: h.plant, avatar: '' })
  }
}
