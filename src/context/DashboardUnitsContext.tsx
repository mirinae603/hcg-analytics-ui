"use client";
// The Unit filter of the dashboard on screen, for the hospital rows of its cards. On the three
// dashboards (Formulary Compliance, Spend Analysis, IP & OP Revenue) a click on a hospital row
// adds that unit to the page's own Unit filter, or takes it out (RegionContext useSelectHospital
// asks here first); everywhere else there is no provider and the row sets the header's hospital
// picker, as it always did.
import { createContext, useContext } from "react";

export type DashboardUnits = {
  /** Adds the unit to the page's Unit filter, or takes it out when it is in it already. */
  toggle: (plant: string) => void;
};

const DashboardUnitsContext = createContext<DashboardUnits | null>(null);

export const DashboardUnitsProvider = DashboardUnitsContext.Provider;

/** The dashboard's Unit filter, or null outside a dashboard. */
export const useDashboardUnits = () => useContext(DashboardUnitsContext);
