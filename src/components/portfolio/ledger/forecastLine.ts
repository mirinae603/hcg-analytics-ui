// What a forecast-versus-actual chart draws (DESIGN.md charts; v10 slice 4d): the months that
// happened as an ink line, the model's figures as a coral line (solid over the months that
// happened, dashed beyond today), and the best–worst range of the months ahead as a coral band.
// "Today" is the last month with an actual figure; the dashed part starts there, so the forecast
// visibly leaves from what really happened.
//
// Pure (no React): tests/dashboard/consumptionForecasting loads it.

export type ForecastPoint = {
  key: string;
  /** "Sep-26". */
  label: string;
  /** What really happened; null for a month ahead. */
  actual: number | null;
  /** The model's figure; null where it has none. */
  forecast: number | null;
  /** The best–worst range of a month ahead. */
  lower?: number | null;
  upper?: number | null;
};

/** One point of a line: its month's index and its value. */
export type LinePoint = { i: number; v: number };

export type ForecastLayout = {
  /** The actual line, broken where a month has no figure. */
  actual: LinePoint[][];
  /** The model's figures over the months that happened (solid). */
  fitted: LinePoint[][];
  /** The months ahead (dashed), led by today's point so the line leaves from it. */
  ahead: LinePoint[];
  /** The range of the months ahead, led by today's point (a band that opens from it). */
  band: { i: number; lo: number; hi: number }[];
  /** The index of today (the last actual month); -1 when nothing has happened yet. */
  today: number;
  /** The largest figure drawn: the scale's end. */
  max: number;
};

const num = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);

/** Consecutive runs of the points that have a value. */
function runs(points: ForecastPoint[], pick: (p: ForecastPoint, i: number) => number | null | undefined): LinePoint[][] {
  const out: LinePoint[][] = [];
  let run: LinePoint[] = [];
  points.forEach((p, i) => {
    const v = pick(p, i);
    if (num(v)) run.push({ i, v });
    else if (run.length) { out.push(run); run = []; }
  });
  if (run.length) out.push(run);
  return out;
}

export function forecastLayout(points: ForecastPoint[]): ForecastLayout {
  let today = -1;
  points.forEach((p, i) => { if (num(p.actual)) today = i; });
  const actual = runs(points, (p) => p.actual);
  const fitted = runs(points, (p, i) => (i <= today ? p.forecast : null));
  const future = points.map((p, i) => ({ p, i })).filter(({ p, i }) => i > today && num(p.forecast));
  const anchor = today >= 0 ? (points[today].actual as number) : null;
  const ahead: LinePoint[] = [
    ...(anchor != null && future.length ? [{ i: today, v: anchor }] : []),
    ...future.map(({ p, i }) => ({ i, v: p.forecast as number })),
  ];
  const ranged = future.filter(({ p }) => num(p.lower) && num(p.upper));
  const band = [
    ...(anchor != null && ranged.length ? [{ i: today, lo: anchor, hi: anchor }] : []),
    ...ranged.map(({ p, i }) => ({ i, lo: p.lower as number, hi: p.upper as number })),
  ];
  const all = points.flatMap((p) => [p.actual, p.forecast, p.upper]).filter(num);
  return { actual, fitted, ahead, band, today, max: all.length ? Math.max(...all) : 0 };
}

/** The change from the last actual month to the first month ahead, %; null without both. */
export function nextChangePct(points: ForecastPoint[]): number | null {
  const { today } = forecastLayout(points);
  const next = points.find((p, i) => i > today && num(p.forecast));
  const last = today >= 0 ? points[today].actual : null;
  return next && num(last) && last > 0 ? (((next.forecast as number) - last) / last) * 100 : null;
}
