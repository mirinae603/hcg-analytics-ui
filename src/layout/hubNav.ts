// Home's index of every screen (DESIGN.md "Home"): every screen of the menu, grouped as the menu
// groups them, plus each entry's simulated KPI pages (its `previews`, tagged Simulated), and the
// search over them that Home's "Find a screen" runs (home/HomeSearch). Built from sidebarNav's
// menu only, so a screen added to the menu is found on Home with nothing else to change.
//
// Pure (no React, relative imports only): tests/dashboard/hubNav checks it.
import type { NavGroup, NavItem, NavLeaf } from "./sidebarNav";

/** A top-level entry of the hub and the children it shows (all of them, or the ones a search
 *  matched under a head it did not match). */
export type HubCard = { item: NavItem; children: NavLeaf[] };
export type HubGroup = { key: NavGroup["key"]; label: string; cards: HubCard[] };
/** The hub as a search leaves it: its groups (none empty), the screens shown and all of them. */
export type HubView = { groups: HubGroup[]; shown: number; total: number };

/** The menu's groups as the hub lists them: every entry but Home itself, each with its children
 *  and then its simulated previews. */
export function hubGroups(menu: readonly NavGroup[]): HubGroup[] {
  return menu.map((g) => ({
    key: g.key, label: g.label,
    cards: g.items.filter((i) => i.href !== "/").map((item) => ({ item, children: [...(item.children ?? []), ...(item.previews ?? [])] })),
  })).filter((g) => g.cards.length > 0);
}

/** The word a simulated page's tag says, which the search reads too. */
export const SIMULATED_TAG = "Simulated";

/** How many screens a set of cards opens: each head and each child. */
export const screensIn = (cards: readonly HubCard[]): number => cards.reduce((n, c) => n + 1 + c.children.length, 0);

/** Lower case, accents off, "&" as "and", hyphens and slashes as spaces, one space between words. */
export function normalise(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/&/g, " and ").replace(/[-/]/g, " ").replace(/\s+/g, " ").trim();
}

/** Every word of the query is somewhere in the text. */
const hasAll = (words: readonly string[], text: string) => words.every((w) => text.includes(w));

/** The groups and cards a query keeps; a group with no card left goes. An entry matches when every
 *  word of the query is in its name, its purpose (the menu's title), its Simulated tag, its
 *  parent's name or its group's name. The most precise answer wins: a card named by the query (its name or group) with
 *  all its children; else the children that match, under their head; else, when only the head's
 *  purpose matches, the whole card. An empty query keeps everything. */
export function filterHub(groups: readonly HubGroup[], query: string): HubView {
  const total = groups.reduce((n, g) => n + screensIn(g.cards), 0);
  const words = normalise(query).split(" ").filter(Boolean);
  if (!words.length) return { groups: [...groups], shown: total, total };
  const kept: HubGroup[] = [];
  for (const g of groups) {
    const cards: HubCard[] = [];
    for (const c of g.cards) {
      if (hasAll(words, normalise(`${c.item.name} ${g.label}`))) { cards.push(c); continue; }
      const kids = c.children.filter((k) => hasAll(words, normalise([k.name, k.title ?? "", k.simulated ? SIMULATED_TAG : "", c.item.name, g.label].join(" "))));
      if (kids.length) cards.push({ item: c.item, children: kids });
      else if (hasAll(words, normalise([c.item.name, c.item.title ?? "", g.label].join(" ")))) cards.push(c);
    }
    if (cards.length) kept.push({ ...g, cards });
  }
  return { groups: kept, shown: kept.reduce((n, g) => n + screensIn(g.cards), 0), total };
}

/** The words a child row adds after its name: the menu's title, unless it only repeats the name
 *  ("Fill Rate · Fill Rate") or wraps it in a few more words ("Stock Value · Current Stock Value").
 *  Hidden purposes are still searched. */
export function purposeOf(entry: Pick<NavLeaf, "name" | "title">): string | null {
  if (!entry.title) return null;
  const name = normalise(entry.name), title = normalise(entry.title);
  if (title === name) return null;
  if (title.includes(name) && title.length - name.length <= 12) return null;
  return entry.title;
}
