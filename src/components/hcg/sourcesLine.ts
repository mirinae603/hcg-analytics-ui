// The right end of a shell page's PageBar (LandingShell, KpiShell): where its figures come from and
// the data's date, as one line ("HIS sales Jun–Aug 2026 · data as of 04-Sep-26"). A part not known
// yet is left out, never guessed; nothing known gives "".
//
// Pure (no React): tests/dashboard/shells checks it.

export function sourcesLine(sources: readonly (string | null | undefined)[], asOf: string | null | undefined): string {
  return [...sources, asOf ? `data as of ${asOf}` : null].filter(Boolean).join(" · ");
}
