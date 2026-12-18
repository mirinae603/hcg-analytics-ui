// Admin's accounts: the shape GET /admin/users and /admin/pending-users answer with, and how an
// account is said on the page (its name, its role and its status as a badge's word and tone).
//
// Pure (no React): tests/dashboard/adminAccounts checks it.
import type { BadgeTone } from "../hcg/Badge";

export type AccountStatus = "pending" | "approved" | "rejected";
export type AdminUser = {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  role: "admin" | "member";
  status: AccountStatus;
};

/** "User A", or the email when the account has no name. */
export function fullName(u: Pick<AdminUser, "firstName" | "lastName" | "email">): string {
  return `${u.firstName} ${u.lastName}`.trim() || u.email;
}

/** The role in words. */
export const roleWord = (u: Pick<AdminUser, "role">): string => (u.role === "admin" ? "Admin" : "Member");

/** A status's badge: approved is good, pending waits (watch), rejected is bad. */
export const STATUS_BADGE: Record<AccountStatus, { tone: BadgeTone; word: string }> = {
  approved: { tone: "good", word: "Approved" },
  pending: { tone: "watch", word: "Pending" },
  rejected: { tone: "bad", word: "Rejected" },
};

/** What the page says once an approval or a rejection went through. */
export function actionDone(u: Pick<AdminUser, "firstName" | "lastName" | "email">, action: "approve" | "reject"): string {
  return action === "approve" ? `${fullName(u)} has been approved and can now sign in.` : `${fullName(u)}'s request has been rejected.`;
}
