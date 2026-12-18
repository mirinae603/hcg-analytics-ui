// Sign-in, sign-up and the 404 page (DESIGN.md "Sign-in, sign-up and 404"; v10 slice 4e): HCG's
// card, every input named by its label, a real show-password button after the password in tab
// order, the autocomplete hints, plain checks before sending and plain words when the server says
// no. Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkSignIn, checkSignUp, firstInvalid, serverMessage } from "../../src/components/auth/authForm.ts";

const read = (p) => readFileSync(new URL(`../../src/${p}`, import.meta.url), "utf8");
const signIn = read("components/auth/SignInForm.tsx");
const signUp = read("components/auth/SignUpForm.tsx");
const field = read("components/hcg/TextField.tsx");
const card = read("components/hcg/LogoCard.tsx");
const notFound = read("app/not-found.tsx");

/** The fields a form draws: [component, id, label, autoComplete] in source order. */
function fields(src) {
  return [...src.matchAll(/<(TextField|PasswordField)\b([^>]*?)\/>/gs)].map(([, kind, attrs]) => ({
    kind,
    id: attrs.match(/\bid="([^"]+)"/)?.[1],
    name: attrs.match(/\bname="([^"]+)"/)?.[1],
    label: attrs.match(/\blabel="([^"]+)"/)?.[1],
    autoComplete: attrs.match(/\bautoComplete="([^"]+)"/)?.[1],
  }));
}

test("the field links its label and its error to the input", () => {
  assert.match(field, /<label htmlFor=\{id\}/);
  assert.match(field, /<input id=\{id\}/);
  assert.match(field, /aria-describedby=\{error \? errorId\(id\) : undefined\}/);
  assert.match(field, /<p id=\{errorId\(id\)\}[^>]*text-bad-ink/);
  // The show-password button comes after the input, so Tab goes password → show password.
  assert.ok(field.indexOf("<input id={id}") < field.indexOf("{trailing &&"));
  assert.match(field, /aria-label="Show password" aria-pressed=\{shown\}/);
  assert.match(field, /<Button variant="icon"/, "a real button, not a span with onClick");
});

test("every input on sign-in and sign-up has an id, a label and an autocomplete hint", () => {
  const want = {
    signIn: [["TextField", "email", "email"], ["PasswordField", "password", "current-password"]],
    signUp: [["TextField", "firstName", "given-name"], ["TextField", "lastName", "family-name"],
      ["TextField", "email", "email"], ["PasswordField", "password", "new-password"]],
  };
  for (const [form, src] of [["signIn", signIn], ["signUp", signUp]]) {
    const got = fields(src);
    assert.deepEqual(got.map((f) => [f.kind, f.id, f.autoComplete]), want[form], form);
    for (const f of got) {
      assert.ok(f.label, `${form} ${f.id} has a label`);
      assert.equal(f.name, f.id, `${form} ${f.id}: the name the form reads is its id`);
    }
    // Tab order: the fields, then the one submit button.
    assert.ok(src.lastIndexOf("<PasswordField") < src.indexOf('type="submit" variant="primary"'), form);
    assert.match(src, /noValidate/, `${form} shows its own errors under the fields`);
  }
});

test("the forms say nothing the product does not do, in HCG's colours only", () => {
  for (const src of [signIn, signUp, card, notFound]) {
    assert.doesNotMatch(src, /Forgot password|Back to dashboard|Remember me|BidEasy|Bidezy/i);
    assert.doesNotMatch(src, /\b(?:bg|text|border|ring|from|to|via)-(?:blue|red|slate|gray)-\d/);
    assert.doesNotMatch(src, /#[0-9a-fA-F]{3,8}\b/);
    assert.doesNotMatch(src, /@\/icons|components\/form\/|components\/ui\//);
  }
  assert.match(signIn, /title=\{`Sign in to the \$\{APP_NAME\}`\}/);
});

test("sign-in, sign-up and the 404 are one card: the HCG logo and a display heading", () => {
  assert.match(card, /\/images\/logo\/hcg-logo\.svg/);
  assert.match(card, /<h1 className="[^"]*text-display/);
  // Round 3: a white page, the card framed by a 1px rule with 4px corners and no shadow.
  assert.match(card, /<main id="main" className="[^"]*bg-surface/);
  assert.match(card, /rounded-card border border-rule bg-surface p-6 sm:p-8/);
  assert.doesNotMatch(card, /shadow-|bg-canvas/);
  for (const src of [signIn, signUp, notFound]) assert.match(src, /<LogoCard /);
  assert.match(notFound, /title="Page not found"/);
  assert.match(notFound, /buttonClass\("primary"\)/);
  assert.match(notFound, /Back to home/);
});

test("a field is checked before anything is sent", () => {
  assert.deepEqual(Object.keys(checkSignIn({ email: "", password: "" })), ["email", "password"]);
  assert.equal(checkSignIn({ email: "name@", password: "x" }).email, "Enter a full email address, such as name@example.com.");
  assert.deepEqual(checkSignIn({ email: "name@example.com", password: "x" }), {});
  const up = checkSignUp({ firstName: "  ", lastName: "", email: "a@b.co", password: "" });
  assert.deepEqual(Object.keys(up), ["firstName", "lastName", "password"]);
  assert.deepEqual(checkSignUp({ firstName: "Asha", lastName: "R", email: "a@b.co", password: "x" }), {});
  assert.equal(firstInvalid(["firstName", "lastName", "email", "password"], up), "firstName");
  assert.equal(firstInvalid(["email", "password"], {}), undefined);
});

test("the server's refusal reads as one plain line", () => {
  assert.equal(serverMessage({ detail: "Invalid email or password" }, "x"), "Invalid email or password");
  assert.equal(serverMessage({ detail: [{ loc: ["body", "email"], msg: "value is not a valid email address" }] }, "x"), "Enter a valid email address.");
  assert.equal(serverMessage({ detail: [{ loc: ["body", "password"], msg: "Field required" }] }, "x"), "Field required");
  assert.equal(serverMessage(null, "Sign-in didn't work. Try again."), "Sign-in didn't work. Try again.");
  assert.equal(serverMessage({ detail: { odd: true } }, "fallback"), "fallback");
});
