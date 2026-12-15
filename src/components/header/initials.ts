// The letters on the user's disc in the header (UserDropdown): first and last name's first
// letters, else the email's first letter, upper case. tests/dashboard/notice checks it.
export type Named = { firstName?: string | null; lastName?: string | null; email?: string | null };

export function initialsOf(u: Named | null | undefined): string {
  if (!u) return "";
  const letters = [u.firstName, u.lastName].map((s) => (s ?? "").trim()[0] ?? "").join("");
  return (letters || (u.email ?? "").trim()[0] || "").toUpperCase();
}
