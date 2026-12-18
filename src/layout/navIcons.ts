// The icon of every menu entry, by sidebarNav IconKey (a page's own name, or a KPI's key): the menu,
// the header's trail, Home's cards and its "Find a screen" draw the same icon for the same screen.
import type { IconType } from "react-icons";
import {
  TbPackage, TbShoppingCart, TbReportMedical, TbTelescope, TbStack2, TbHourglass, TbCalendarTime, TbArrowsExchange, TbChartDonut, TbHeartbeat,
  TbBan, TbAlertTriangle, TbClockExclamation, TbRotateClockwise2, TbReportMoney,
  TbCoin, TbReceipt, TbTrendingDown, TbBuildingFactory2, TbMapPin, TbClockHour4, TbTruckDelivery, TbProgressCheck,
  TbPill, TbBuildingHospital, TbTargetArrow, TbRadar2, TbChartDots3, TbChartLine, TbCashBanknote, TbReload,
  TbHome, TbMessage2, TbShieldCheck, TbClipboardList, TbStethoscope, TbBuildingBank, TbCoinRupee,
  TbReplace, TbListCheck, TbTags, TbPills, TbPresentationAnalytics, TbDownload, TbHistory, TbLayoutDashboard,
  TbChartBar, TbVaccine, TbCopy, TbAtom2, TbBuildingWarehouse, TbArrowBackUp, TbClockCheck, TbAdjustmentsHorizontal,
  TbCalendarStats,
} from "react-icons/tb";

/** The menu's icons by sidebarNav IconKey: pages by name, KPI pages by their KPI key. */
export const NAV_ICONS: Record<string, IconType> = {
  formulary: TbClipboardList, spend: TbCoinRupee, revenue: TbReportMoney,
  overview: TbLayoutDashboard, consumption: TbChartBar, mnc: TbVaccine, doctors: TbStethoscope, items: TbPill,
  scheme: TbBuildingBank, rules: TbListCheck, cash: TbCoinRupee, oof: TbReplace, prices: TbTags, generic: TbPills,
  duplicates: TbCopy, molecules: TbAtom2,
  home: TbHome, executive: TbPresentationAnalytics, ai: TbMessage2, inventory: TbPackage, procurement: TbShoppingCart,
  consumptionRevenue: TbReportMedical, history: TbHistory, forecasting: TbTelescope, demand: TbChartLine,
  cashflow: TbCashBanknote, replenish: TbReload, exports: TbDownload, admin: TbShieldCheck,
  "current-stock-value": TbStack2, "inventory-aging": TbHourglass, "days-on-hand": TbCalendarTime,
  "stock-change": TbArrowsExchange, "aging-distribution": TbChartDonut, "inventory-health-score": TbHeartbeat,
  "non-moving-inventory": TbBan, "inventory-risk": TbAlertTriangle, "near-expiry": TbClockExclamation,
  "inventory-turnover-ratio": TbRotateClockwise2, "inventory-valuation": TbReportMoney,
  "purchase-value": TbCoin, "monthly-purchase-value": TbReceipt, "procurement-variance": TbTrendingDown,
  "vendor-volume-contribution": TbBuildingFactory2, "purchase-by-location": TbMapPin,
  "procurement-cycle-time": TbClockHour4, "vendor-lead-time": TbTruckDelivery, "fill-rate": TbProgressCheck,
  "unit-sold-per-sku": TbPill, "consumption-by-department": TbBuildingHospital,
  "fulfillment-rate": TbTargetArrow, "stock-radar": TbRadar2, "aging-risk-forecast": TbChartDots3,
  // Simulated KPI pages (found by Home's "Find a screen").
  "holding-cost": TbBuildingWarehouse, "return-rate": TbArrowBackUp, "vendor-sla-compliance": TbClockCheck,
  "reorder-accuracy": TbAdjustmentsHorizontal, "seasonal-forecast": TbCalendarStats,
};
export const iconOf = (key: string): IconType => NAV_ICONS[key] ?? TbChartDots3;

