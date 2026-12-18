"use client";
// The main menu: a white panel on the left with a 1px rule on its right edge (round 3, 15-12-2026:
// "pure white and one other colour"; it was HCG's SCM navy from 01-12-2026). On top "Menu", with a
// « button that collapses the menu to an icon rail (» opens it again; the header's menu button does the same). The HCG logo, the link to Home, is the header's
// (round 2, 14-12-2026), and the product's name heads the first group, so the top row repeats
// neither. Below, two groups that
// open and close: the Compliance Dashboard (its three dashboards, each with its own tabs as
// sub-items) and Other analytics (every other page of the app). The page on screen is
// highlighted, and its group and dashboard open when it is reached (the viewer can still close
// them); which ones are open is remembered per viewer (SidebarContext). Structure, matching and remembered state live in
// ./sidebarNav, which the node tests check.
//
// Colours are the design tokens (bg-surface, text-ink, text-sub, the accent for the page on screen),
// never literals here. Every control is a
// native link or button, so the keyboard works in tree order with Enter and Space. On a phone the
// menu slides in over the page (Backdrop behind it) and closes when a link is picked. Sign out is
// in the header's user menu; the footer carries only the vendor's credit line.
import React, { useEffect, useMemo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { TbChevronDown, TbChevronsLeft, TbChevronsRight, TbX } from "react-icons/tb";
import { useSidebar } from "@/context/SidebarContext";
import { useLocationSearch } from "@/hooks/useLocationSearch";
import { activeTrail, type NavGroup, type NavItem, type NavLeaf, type Trail } from "./sidebarNav";
import { iconOf } from "./navIcons";
import { useMenu } from "./useMenu";

/** The menu's top row: what the panel is. The product's name heads the first group just below. */
const MENU_TITLE = "Menu";

/** The accent's focus ring, set inside the edge so it sits on white or the tint (≥ 3.37:1). */
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent";

/** A link row (36px): the page on screen on the accent tint, its words and icon accent-deep (5.41:1)
 *  in semibold; no bar down its side, no marker dot (the tint marks it). Its trail in semibold. */
function Row({ leaf, depth, active, onTrail, onPick }: {
  leaf: NavLeaf; depth: 1 | 2; active: boolean; onTrail?: boolean; onPick: () => void;
}) {
  const Icon = iconOf(leaf.icon);
  return (
    <Link href={leaf.href} onClick={onPick} aria-current={active ? "page" : undefined} title={leaf.title ?? leaf.name}
      className={`relative flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-control pr-2.5 text-body-sm transition-colors motion-reduce:transition-none ${FOCUS} ${depth === 1 ? "pl-3" : "pl-9"} ${active ? "bg-accent-tint text-accent-deep font-semibold" : `text-ink hover:bg-surface-tint ${onTrail ? "font-semibold" : "font-medium"}`}`}>
      <Icon size={depth === 1 ? 18 : 15} strokeWidth={1.75} aria-hidden="true" className={`flex-shrink-0 ${active ? "text-accent-deep" : "text-sub"}`} />
      <span className="truncate">{leaf.name}</span>
    </Link>
  );
}

function Item({ item, trail, open, onToggle, onPick }: {
  item: NavItem; trail: Trail; open: boolean; onToggle: () => void; onPick: () => void;
}) {
  const kids = item.children ?? [];
  const listId = `menu-${item.href.replace(/[^a-z0-9]+/gi, "-")}`;
  // The item is the page itself when no child is (a portfolio's landing page).
  const self = trail.item === item.href && !trail.leaf;
  return (
    <li>
      {/* The page on screen tints the whole row, its expand button too, so the mark is not cut short. */}
      <div className={`flex items-center gap-0.5 rounded-control ${self ? "bg-accent-tint" : ""}`}>
        <Row leaf={item} depth={1} active={self} onTrail={trail.item === item.href} onPick={onPick} />
        {kids.length > 0 && (
          <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={listId} aria-label={`Show ${item.name} pages`}
            title={open ? `Hide ${item.name} pages` : `Show ${item.name} pages`}
            className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-control ${self ? "text-accent-deep hover:text-accent-hover" : "text-sub hover:bg-surface-tint hover:text-ink"} ${FOCUS}`}>
            <TbChevronDown size={15} aria-hidden="true" className={`transition-transform duration-200 motion-reduce:transition-none ${open ? "" : "-rotate-90"}`} />
          </button>
        )}
      </div>
      {kids.length > 0 && open && (
        <ul id={listId} className="mt-0.5 flex flex-col gap-0.5">
          {kids.map((c) => (
            <li key={c.href} className="flex">
              <Row leaf={c} depth={2} active={trail.leaf === c.href} onPick={onPick} />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function Group({ group, trail, openKeys, toggleOpen, onPick }: {
  group: NavGroup; trail: Trail; openKeys: string[]; toggleOpen: (k: string) => void; onPick: () => void;
}) {
  const open = openKeys.includes(group.key);
  const listId = `menu-group-${group.key}`;
  return (
    <section className="mb-2">
      <button type="button" onClick={() => toggleOpen(group.key)} aria-expanded={open} aria-controls={listId}
        className={`flex w-full items-center justify-between rounded-control px-3 py-2 text-meta font-semibold text-sub hover:text-ink ${FOCUS}`}>
        <span>{group.label}</span>
        <TbChevronDown size={14} aria-hidden="true" className={`transition-transform duration-200 motion-reduce:transition-none ${open ? "" : "-rotate-90"}`} />
      </button>
      {open && (
        <ul id={listId} className="flex flex-col gap-0.5">
          {group.items.map((it) => (
            <Item key={it.href} item={it} trail={trail}
              open={openKeys.includes(it.href)} onToggle={() => toggleOpen(it.href)} onPick={onPick} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** The collapsed desktop rail: one icon per level-two entry, the group break as a rule. */
function Rail({ menu, trail, onPick }: { menu: NavGroup[]; trail: Trail; onPick: () => void }) {
  return (
    <ul className="flex flex-col items-center gap-1">
      {menu.map((g, i) => (
        <React.Fragment key={g.key}>
          {i > 0 && <li aria-hidden="true" className="my-1.5 h-px w-8 bg-rule" />}
          {g.items.map((it) => {
            const Icon = iconOf(it.icon);
            const on = trail.item === it.href;
            return (
              <li key={it.href}>
                <Link href={it.href} onClick={onPick} title={it.name} aria-label={it.name} aria-current={on && !trail.leaf ? "page" : undefined}
                  className={`relative flex h-10 w-10 items-center justify-center rounded-control transition-colors ${FOCUS} ${on ? "bg-accent-tint text-accent-deep" : "text-sub hover:bg-surface-tint hover:text-ink"}`}>
                  <Icon size={20} aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </React.Fragment>
      ))}
    </ul>
  );
}

const AppSidebar: React.FC = () => {
  const { isCollapsed, isMobileOpen, toggleSidebar, toggleMobileSidebar, openKeys, toggleOpen, ensureOpen } = useSidebar();
  const { menu } = useMenu();
  const pathname = usePathname() ?? "/";
  const search = useLocationSearch();
  const trail = useMemo(() => activeTrail(menu, pathname, search), [menu, pathname, search]);
  // Reaching a page opens the way to it; closing it again is the viewer's.
  useEffect(() => {
    ensureOpen([trail.group, trail.item].filter((k): k is string => !!k));
  }, [trail.group, trail.item, ensureOpen]);
  // Picking a page closes the phone menu; the desktop menu stays as it is.
  const onPick = () => { if (isMobileOpen) toggleMobileSidebar(); };
  const rail = isCollapsed;

  // On a phone the open menu lies over the sticky app header (z-50, later in the page), so its
  // own title row shows and it closes from its own button; on a desktop the two never overlap.
  return (
    <aside aria-label="Main menu"
      className={`fixed top-0 left-0 z-[60] lg:z-50 flex h-screen flex-col border-r border-rule bg-surface text-ink transition-[transform,width] duration-300 ease-out motion-reduce:transition-none w-[288px] lg:w-[var(--sidebar-w,272px)] ${isMobileOpen ? "translate-x-0 shadow-overlay lg:shadow-none" : "-translate-x-full lg:translate-x-0"}`}>
      {/* "Menu" and the collapse button. The product's name is the first group's heading right
          below and the brand is the header's logo (a link to Home), so neither repeats here. */}
      {/* 52px + the rule, the header's height, so the menu's top row lines up with the HCG logo's. */}
      <div className={`flex h-[53px] flex-shrink-0 items-center gap-2.5 border-b border-rule ${rail ? "justify-center px-2" : "pl-5 pr-3"}`}>
        {!rail && (
          <span aria-hidden="true" className="min-w-0 flex-1 truncate text-section tracking-[-0.01em] text-ink">
            {MENU_TITLE}
          </span>
        )}
        <button type="button" onClick={toggleSidebar} aria-expanded={!rail} aria-label={rail ? "Expand menu" : "Collapse menu"} title={rail ? "Expand menu" : "Collapse menu"}
          className={`hidden h-8 w-8 flex-shrink-0 items-center justify-center rounded-control text-sub hover:bg-surface-tint hover:text-ink lg:flex ${FOCUS}`}>
          {rail ? <TbChevronsRight size={18} aria-hidden="true" /> : <TbChevronsLeft size={18} aria-hidden="true" />}
        </button>
        <button type="button" onClick={toggleMobileSidebar} aria-label="Close menu" title="Close menu"
          className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-control text-sub hover:bg-surface-tint hover:text-ink lg:hidden ${FOCUS}`}>
          <TbX size={18} aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Pages" className={`no-scrollbar flex-1 overflow-y-auto ${rail ? "px-3.5 py-3" : "px-2.5 py-3"}`}>
        {rail
          ? <Rail menu={menu} trail={trail} onPick={onPick} />
          : menu.map((g) => (
            <Group key={g.key} group={g} trail={trail} openKeys={openKeys} toggleOpen={toggleOpen} onPick={onPick} />
          ))}
      </nav>

      {/* The vendor's credit, once and quietly (the user's choice of 10-12-2026). */}
      {!rail && (
        <p className="flex-shrink-0 border-t border-rule px-5 py-3 text-meta text-sub">Built by Bidezy</p>
      )}
    </aside>
  );
};

export default AppSidebar;
