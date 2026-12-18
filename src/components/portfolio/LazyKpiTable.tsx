"use client";
// The server-paged table (./KpiTable), loaded with the tab that shows it: material-react-table and
// MUI are only fetched when a table is on screen. While it loads, its rows' places in the
// skeleton colour hold the table's room, so nothing jumps when it arrives.
import dynamic from "next/dynamic";

function TableSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-2 p-6">
      {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-10 rounded-control bg-skeleton motion-safe:animate-pulse" />)}
    </div>
  );
}

const LazyKpiTable = dynamic(() => import("./KpiTable"), { ssr: false, loading: () => <TableSkeleton /> });

export default LazyKpiTable;
