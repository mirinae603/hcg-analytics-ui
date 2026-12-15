// What the sign-in and sign-up forms check before they send, and the words they show when the
// server says no. The server's own rules (password length, a taken email, a pending account) come
// back as its message; these checks only catch an empty field or an email that cannot be one.
// Pure, no imports: tests/dashboard/auth loads it.

export type SignInFields = { email: string; password: string };
export type SignUpFields = { firstName: string; lastName: string; email: string; password: string };
export type FieldErrors<K extends string> = Partial<Record<K, string>>;

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function emailError(email: string): string | undefined {
  if (!email.trim()) return "Enter your email address.";
  if (!EMAIL_SHAPE.test(email.trim())) return "Enter a full email address, such as name@example.com.";
  return undefined;
}

/** Drops the fields without an error, so an empty object means the form can be sent. */
function only<K extends string>(errors: Record<K, string | undefined>): FieldErrors<K> {
  return Object.fromEntries(Object.entries(errors).filter(([, v]) => v)) as FieldErrors<K>;
}

export function checkSignIn({ email, password }: SignInFields): FieldErrors<keyof SignInFields> {
  return only({ email: emailError(email), password: password ? undefined : "Enter your password." });
}

export function checkSignUp({ firstName, lastName, email, password }: SignUpFields): FieldErrors<keyof SignUpFields> {
  return only({
    firstName: firstName.trim() ? undefined : "Enter your first name.",
    lastName: lastName.trim() ? undefined : "Enter your last name.",
    email: emailError(email),
    password: password ? undefined : "Choose a password.",
  });
}

/** The first field with an error, in the order the form shows them (to move focus there). */
export function firstInvalid<K extends string>(order: readonly K[], errors: FieldErrors<K>): K | undefined {
  return order.find((k) => errors[k]);
}

type Detail = { loc?: unknown[]; msg?: unknown };

/** The words for a refused request: the server's sentence as it is, a validation list (FastAPI's
 *  422 `detail` array) as one line, an email it rejects as a plain request, else `fallback`. */
export function serverMessage(body: unknown, fallback: string): string {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail)) {
    const items = detail as Detail[];
    if (items.some((d) => Array.isArray(d?.loc) && d.loc.includes("email"))) return "Enter a valid email address.";
    const words = items.map((d) => (typeof d?.msg === "string" ? d.msg : "")).filter(Boolean);
    if (words.length) return words.join(" ");
  }
  return fallback;
}

/** When the server cannot be reached at all. */
export const NETWORK_MESSAGE = "Couldn't reach the server. Check your connection and try again.";
