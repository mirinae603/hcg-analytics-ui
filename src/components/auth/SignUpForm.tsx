"use client";
// Sign-up (DESIGN.md "Sign-in, sign-up and 404"): the sign-in card's look, four labelled fields and
// a show-password button. Every field is needed; an empty one is named under it before anything is
// sent. Once the account is made the card says so and moves to sign-in, where the account waits
// for an admin's approval.
import Link from "next/link";
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DASHBOARD_API_BASE_URL } from "@/utils/config";
import LogoCard from "@/components/hcg/LogoCard";
import Button, { TEXT_LINK } from "@/components/hcg/Button";
import { FormMessage, PasswordField, TextField } from "@/components/hcg/TextField";
import { checkSignUp, firstInvalid, NETWORK_MESSAGE, serverMessage, type FieldErrors, type SignUpFields } from "./authForm";

const ORDER = ["firstName", "lastName", "email", "password"] as const;
/** How long the "account created" line shows before sign-in opens. */
const REDIRECT_MS = 2000;

export default function SignUpForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<FieldErrors<keyof SignUpFields>>({});
  const [error, setError] = useState("");
  const [created, setCreated] = useState(false);

  useEffect(() => {
    if (!created) return;
    const t = setTimeout(() => router.push("/signin"), REDIRECT_MS);
    return () => clearTimeout(t);
  }, [created, router]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const userData: SignUpFields = {
      firstName: String(data.get("firstName") ?? ""),
      lastName: String(data.get("lastName") ?? ""),
      email: String(data.get("email") ?? ""),
      password: String(data.get("password") ?? ""),
    };
    const found = checkSignUp(userData);
    setErrors(found);
    setError("");
    const first = firstInvalid(ORDER, found);
    if (first) {
      (form.elements.namedItem(first) as HTMLInputElement | null)?.focus();
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${DASHBOARD_API_BASE_URL}/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(userData),
      });
      if (response.ok) setCreated(true);
      else setError(serverMessage(await response.json().catch(() => null), "Couldn't create the account. Try again."));
    } catch {
      setError(NETWORK_MESSAGE);
    } finally {
      setLoading(false);
    }
  };

  return (
    <LogoCard title="Create an account" intro="An admin approves each new account before it can sign in.">
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-4">
          <TextField id="firstName" name="firstName" label="First name" autoComplete="given-name" error={errors.firstName} />
          <TextField id="lastName" name="lastName" label="Last name" autoComplete="family-name" error={errors.lastName} />
        </div>
        <TextField id="email" name="email" type="email" label="Email address" autoComplete="email" inputMode="email"
          autoCapitalize="none" spellCheck={false} error={errors.email} />
        <PasswordField id="password" name="password" label="Password" autoComplete="new-password" error={errors.password} />
        {error && <FormMessage kind="error">{error}</FormMessage>}
        {created && <FormMessage kind="done">Account created. Taking you to sign in…</FormMessage>}
        <Button type="submit" variant="primary" disabled={loading || created} className="w-full">
          {loading ? "Creating account…" : "Create account"}
        </Button>
      </form>
      <p className="mt-6 text-body text-sub">
        Already have an account? <Link href="/signin" className={TEXT_LINK}>Sign in</Link>
      </p>
    </LogoCard>
  );
}
