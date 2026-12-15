// The card that stands alone on the white page (DESIGN.md "Sign-in, sign-up and 404"): HCG's
// logo, a display heading, an optional line under it, then the page's content. Sign-in, sign-up
// and the 404 page are this card; they sit outside the signed-in shell, so the card is the page's
// <main>.
import React from "react";
import Image from "next/image";

const LOGO = "/images/logo/hcg-logo.svg";

export default function LogoCard({ title, intro, children }: {
  title: string;
  /** One line under the heading, in plain words. */
  intro?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main id="main" className="flex min-h-dvh items-center justify-center bg-surface px-4 py-10">
      <div className="w-full max-w-[400px] rounded-card border border-rule bg-surface p-6 sm:p-8">
        <Image src={LOGO} alt="HCG Hospitals" width={116} height={58} priority />
        <h1 className="mt-6 text-display text-ink [text-wrap:balance]">{title}</h1>
        {intro && <p className="mt-2 text-body text-sub [text-wrap:pretty]">{intro}</p>}
        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}
