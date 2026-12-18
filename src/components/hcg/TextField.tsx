"use client";
// The text field (DESIGN.md "Inputs and fields"): a visible label above, linked by htmlFor/id; a
// 36px white input with the field-edge border and 4px corners, the accent focus ring and the border
// turning ink; an
// error under the field in bad-ink with an icon, tied to the input by aria-describedby.
// PasswordField adds the show-password button inside the field, after the input in tab order.
// FormMessage is the one line a form says about itself (a failed sign-in, an account created).
// Inputs are 16px on a phone so iOS does not zoom in on focus; 14px (body) from 640px.
import React, { useState } from "react";
import { TbAlertCircle, TbCircleCheck, TbEye, TbEyeOff } from "react-icons/tb";
import Button from "./Button";

const FIELD = "h-9 w-full rounded-control border border-field-edge bg-surface px-3 text-base text-ink sm:text-body"
  + " placeholder:text-placeholder aria-invalid:border-bad-ink focus:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "id" | "className" | "aria-invalid" | "aria-describedby">;

export type TextFieldProps = InputProps & {
  /** Ties the label, the input and its error together; also what the form focuses on an error. */
  id: string;
  label: string;
  /** The label stays in the DOM for screen readers but is not drawn: a field whose placeholder
   *  and icon already say what it is, in a row with no room for a label above (Home's "Find a
   *  screen" in the page bar). */
  hideLabel?: boolean;
  /** Shown under the field, in bad-ink, and announced with it. */
  error?: string;
  /** A control inside the field's right end (the show-password button). */
  trailing?: React.ReactNode;
  /** A decorative icon inside the field's left end (the search glass). */
  leading?: React.ReactNode;
};

export const errorId = (id: string) => `${id}-error`;

export function TextField({ id, label, hideLabel = false, error, trailing, leading, ...input }: TextFieldProps) {
  return (
    <div>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "mb-1.5 block text-meta text-sub"}>{label}</label>
      <div className="relative">
        {leading && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sub">{leading}</span>}
        <input id={id} aria-invalid={error ? true : undefined} aria-describedby={error ? errorId(id) : undefined}
          className={`${FIELD} ${trailing ? "pr-10" : ""} ${leading ? "pl-9" : ""}`} {...input} />
        {trailing && <div className="absolute inset-y-0 right-0.5 flex items-center">{trailing}</div>}
      </div>
      {error && (
        <p id={errorId(id)} className="mt-1.5 flex items-start gap-1.5 text-meta text-bad-ink">
          <TbAlertCircle size={14} aria-hidden="true" className="mt-px flex-shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}

/** A password field with a show-password button: a real button, pressed while the password shows. */
export function PasswordField(props: Omit<TextFieldProps, "type" | "trailing">) {
  const [shown, setShown] = useState(false);
  return (
    <TextField {...props} type={shown ? "text" : "password"} trailing={
      <Button variant="icon" aria-label="Show password" aria-pressed={shown} onClick={() => setShown((s) => !s)}
        icon={shown ? <TbEyeOff size={18} aria-hidden="true" /> : <TbEye size={18} aria-hidden="true" />} />
    } />
  );
}

/** What the form says about itself: an error (announced at once) or a done line (announced politely). */
export function FormMessage({ kind, children }: { kind: "error" | "done"; children: React.ReactNode }) {
  const Icon = kind === "error" ? TbAlertCircle : TbCircleCheck;
  return (
    <p role={kind === "error" ? "alert" : "status"}
      className={`flex items-start gap-2 text-body [text-wrap:pretty] ${kind === "error" ? "text-bad-ink" : "text-good"}`}>
      <Icon size={18} aria-hidden="true" className="mt-px flex-shrink-0" />
      <span>{children}</span>
    </p>
  );
}
