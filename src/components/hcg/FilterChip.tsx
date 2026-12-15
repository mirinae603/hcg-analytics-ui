"use client";
// The parts every filter chip shares (the look is ledger/chip): the locked chip, the data source
// chip, the × a narrowed chip clears with, and the chevron. The × is a sibling of the chip's own button (a button may
// not hold another), laid over the chip's right end.
import React, { useId } from "react";
import { TbChevronDown, TbInfoCircle, TbLock, TbX } from "react-icons/tb";
import { CHIP_END_CLASS, CHIP_LABEL_CLASS, CHIP_VALUE_CLASS, NOTE_CHIP_CLASS, chipClass } from "@/components/portfolio/ledger/chip";
import { AnchoredPopover, useAnchored } from "./InfoPopover";

/** A chip that is not a choice but says something on a tap, in a one-line popover (also its
 *  description for a screen reader): a locked filter, or where the figures come from. */
function ReasonChip({ label, shows, why, srPrefix, locked }: { label: string; shows: string; why: string; srPrefix: string; locked: boolean }) {
  const whyId = useId();
  const popId = useId();
  const pop = useAnchored<HTMLButtonElement>();
  const Icon = locked ? TbLock : TbInfoCircle;
  return (
    <>
      <button ref={pop.ref} type="button" onClick={pop.toggle} aria-expanded={pop.open} aria-controls={pop.open ? popId : undefined}
        aria-describedby={whyId} className={locked ? chipClass("locked") : NOTE_CHIP_CLASS}>
        <span className={CHIP_LABEL_CLASS}>{label}</span>
        <span className={`${locked ? CHIP_VALUE_CLASS.locked : CHIP_VALUE_CLASS.default} max-w-[14rem] truncate`}>{shows}</span>
        <span id={whyId} className="sr-only">{srPrefix}{why}</span>
        <span aria-hidden="true" className={`${CHIP_END_CLASS} pointer-events-none text-sub`}><Icon size={13} /></span>
      </button>
      <AnchoredPopover id={popId} at={pop.at} opener={pop.ref} onClose={pop.close}>{why}</AnchoredPopover>
    </>
  );
}

/** A filter the open tab does not apply: dashed, with a lock. It is a button: a click or a tap
 *  says why in a one-line popover (the reason is also its description for a screen reader). */
export function LockedChip({ label, shows, why }: { label: string; shows: string; why: string }) {
  return <ReasonChip label={label} shows={shows} why={why} srPrefix="Fixed on this tab: " locked />;
}

/** Where the figures come from ("Data  Sales"), leading a strip whose source changes from tab to
 *  tab; a tap says what that source holds, and so why some chips are locked. */
export function SourceChip({ label = "Data", shows, why }: { label?: string; shows: string; why: string }) {
  return <ReasonChip label={label} shows={shows} why={why} srPrefix="" locked={false} />;
}

/** The chevron at a chip's right end, turned up while its panel is open. */
export function ChipChevron({ open = false }: { open?: boolean }) {
  return (
    <span aria-hidden="true" className={`${CHIP_END_CLASS} pointer-events-none text-sub`}>
      <TbChevronDown size={14} className={`transition-transform duration-[180ms] ease-hcg ${open ? "rotate-180" : ""}`} />
    </span>
  );
}

/** A chip with, when it is narrowed, the × that puts the filter back to the page's default. */
export function ClearableChip({ label, narrowed, onClear, children }: {
  /** The filter's name, for the ×'s accessible name: "Clear Unit". */
  label: string;
  narrowed: boolean;
  onClear?: () => void;
  /** The chip itself. */
  children: React.ReactNode;
}) {
  return (
    <span className="relative inline-flex flex-shrink-0 max-w-full">
      {children}
      {narrowed && onClear && (
        <button type="button" onClick={onClear} aria-label={`Clear ${label}`}
          className={`${CHIP_END_CLASS} text-accent-deep transition-colors duration-[120ms] ease-hcg hover:bg-surface hover:text-accent-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent`}>
          <TbX size={14} aria-hidden="true" />
        </button>
      )}
    </span>
  );
}
