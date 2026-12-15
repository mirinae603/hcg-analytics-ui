"use client";
// The app's buttons (DESIGN.md "Buttons"): primary (one per view: Export, Apply, Sign in), secondary
// (the outlined one), ghost (Back, Cancel), icon (a 32px square, always with an aria-label) and the
// squared link button that moves to another tab or opens the full table. All 4px corners; the
// primary is charcoal, so the magenta accent stays rare. buttonClass dresses a link (a
// Next <Link>) as one of them; TEXT_LINK is a link inside a sentence ("New here? Create an account").
import React from "react";
import { TbArrowRight } from "react-icons/tb";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "icon" | "link-pill";
export type ButtonSize = "md" | "sm";

const BASE = "inline-flex items-center justify-center gap-1.5 whitespace-nowrap font-semibold transition-[background-color,color,border-color] duration-[120ms] ease-hcg"
  + " focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "rounded-control px-3.5 text-body-sm bg-primary text-surface hover:bg-primary-hover disabled:bg-surface-tint disabled:text-faint",
  secondary: "rounded-control px-3.5 text-body-sm bg-surface text-ink border border-rule-strong hover:bg-surface-tint disabled:text-faint disabled:border-rule",
  ghost: "rounded-control px-2.5 text-body-sm text-ink hover:bg-surface-tint disabled:text-faint",
  icon: "rounded-control text-sub hover:bg-surface-tint hover:text-ink disabled:text-faint",
  "link-pill": "h-[30px] rounded-control px-3 text-meta border border-rule-strong text-ink hover:bg-surface-tint disabled:text-faint",
};

const SIZE: Record<ButtonSize, string> = { md: "h-9", sm: "h-8" };

/** The classes of a button of `variant`: 36px tall (`md`) or 32px (`sm`); an icon button is a
 *  32px square, the link button 30px. */
export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "md"): string {
  const box = variant === "icon" ? "w-8 h-8" : variant === "link-pill" ? "" : variant === "ghost" ? SIZE.sm : SIZE[size];
  return `${BASE} ${VARIANT[variant]} ${box}`;
}

/** A link inside running text: accent-deep (6.12:1 on white), underlined by a 1px line 3px under
 *  the words so colour is not the only cue; accent-hover on hover; the accent focus ring. */
export const TEXT_LINK = "rounded-mark font-semibold text-accent-deep underline decoration-1 underline-offset-[3px]"
  + " hover:text-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

type Common = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "type"> & { size?: ButtonSize; type?: "button" | "submit" };
type Props =
  | (Common & { variant?: Exclude<ButtonVariant, "icon">; icon?: React.ReactNode })
  /** An icon button is its glyph alone, so it must be named. */
  | (Common & { variant: "icon"; "aria-label": string; icon: React.ReactNode; children?: never });

export default function Button({ variant = "secondary", size = "md", icon, className = "", children, type = "button", ...rest }: Props) {
  return (
    <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...rest}>
      {icon}
      {children}
      {variant === "link-pill" && <TbArrowRight size={13} aria-hidden="true" />}
    </button>
  );
}
