"use client";
// The 404 page (DESIGN.md "Sign-in, sign-up and 404"): the sign-in card with one line and the way
// home. Every unknown address lands here, the template's old demo routes included. A client
// component because it dresses its link with buttonClass, which lives in the client Button module.
import Link from "next/link";
import { TbArrowLeft } from "react-icons/tb";
import LogoCard from "@/components/hcg/LogoCard";
import { buttonClass } from "@/components/hcg/Button";

export default function NotFound() {
  return (
    <LogoCard title="Page not found" intro="This page doesn't exist. It may have moved, or the link is out of date.">
      <Link href="/" className={`${buttonClass("primary")} w-full`}>
        <TbArrowLeft size={16} aria-hidden="true" />
        Back to home
      </Link>
    </LogoCard>
  );
}
