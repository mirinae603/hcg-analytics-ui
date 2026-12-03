"use client";
import { useState } from "react";

/** `value`, held at what it last was while `hold` is set. A tab that keeps its last answer on
 *  screen while a new one loads holds the words describing that answer's selection with it, so
 *  the words beside the figures are always theirs, never the request still in flight. */
export function useHeld<T>(value: T, hold: boolean): T {
  const [held, setHeld] = useState(value);
  // Updating state while rendering is React's documented way to follow a prop: it re-renders at
  // once, before anything is painted.
  if (!hold && !Object.is(held, value)) setHeld(value);
  return hold ? held : value;
}
