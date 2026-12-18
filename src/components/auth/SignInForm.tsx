"use client";
// Sign-in (DESIGN.md "Sign-in, sign-up and 404"): HCG's card, labelled fields, a show-password
// button, one primary button. Empty or malformed fields are named under the field before anything
// is sent; the server's refusal (wrong password, account pending approval) shows above the button.
import Link from "next/link";
import React, { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { DASHBOARD_API_BASE_URL } from "@/utils/config";
import { APP_NAME } from "@/lib/appName";
import LogoCard from "@/components/hcg/LogoCard";
import Button, { TEXT_LINK } from "@/components/hcg/Button";
import { FormMessage, PasswordField, TextField } from "@/components/hcg/TextField";
import { checkSignIn, firstInvalid, NETWORK_MESSAGE, serverMessage, type FieldErrors, type SignInFields } from "./authForm";

const ORDER = ["email", "password"] as const;

export default function SignInForm() {
  const { login } = useAuth();
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<FieldErrors<keyof SignInFields>>({});
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const fields: SignInFields = { email: String(data.get("email") ?? ""), password: String(data.get("password") ?? "") };
    const found = checkSignIn(fields);
    setErrors(found);
    setError("");
    const first = firstInvalid(ORDER, found);
    if (first) {
      (form.elements.namedItem(first) as HTMLInputElement | null)?.focus();
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${DASHBOARD_API_BASE_URL}/signin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      if (response.ok) {
        const body = await response.json();
        login(body.token, body.user);
      } else {
        setError(serverMessage(await response.json().catch(() => null), "Sign-in didn't work. Try again."));
      }
    } catch {
      setError(NETWORK_MESSAGE);
    } finally {
      setLoading(false);
    }
  };

  return (
    <LogoCard title={`Sign in to the ${APP_NAME}`}>
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <TextField id="email" name="email" type="email" label="Email address" autoComplete="email" inputMode="email"
          autoCapitalize="none" spellCheck={false} error={errors.email} />
        <PasswordField id="password" name="password" label="Password" autoComplete="current-password" error={errors.password} />
        {error && <FormMessage kind="error">{error}</FormMessage>}
        <Button type="submit" variant="primary" disabled={loading} className="w-full">
          {loading ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      <p className="mt-6 text-body text-sub">
        New here? <Link href="/signup" className={TEXT_LINK}>Create an account</Link>
      </p>
    </LogoCard>
  );
}
