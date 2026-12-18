// HCG Supply Chain Analytics backend (FastAPI, parquet-backed).
// Override per-environment via NEXT_PUBLIC_DASHBOARD_API; defaults to local backend.
const DASHBOARD_API_BASE_URL =
  process.env.NEXT_PUBLIC_DASHBOARD_API?.trim() || "http://localhost:8000";

export { DASHBOARD_API_BASE_URL };
