/**
 * The decisions a sheet makes about closing, as plain functions so they can be tested. The rule behind them is the design
 * system's first principle about input: never lose it. A tap on the dimmed area or a swipe down closes a sheet only while
 * nothing has been typed into it.
 */

export interface CloseState {
  /** The caller says the form has changes that are not typed into a box. */
  dirty: boolean;
  /** Something was typed or picked inside the sheet. */
  touched: boolean;
  /** False for a sheet that is only a picker or a search: nothing in it is worth protecting. */
  guard: boolean;
}

/** Closed by tapping outside it? Only an untouched sheet closes that way. */
export function closesOnBackdrop(state: CloseState): boolean {
  if (!state.guard) return true;
  return !state.dirty && !state.touched;
}

/** How far (px) a downward drag must go, or how fast (px per ms), to count as a swipe away. */
export const SWIPE_DISTANCE = 110;
export const SWIPE_SPEED = 0.6;

/** What to do when a drag down ends: close, or spring back. A sheet with typed input always springs back. */
export function swipeOutcome(drag: { dy: number; speed: number }, state: CloseState): "close" | "snap" {
  if (!closesOnBackdrop(state)) return "snap";
  return drag.dy >= SWIPE_DISTANCE || (drag.dy > 24 && drag.speed >= SWIPE_SPEED) ? "close" : "snap";
}

/** Input types that hold something a person typed or chose. Buttons and search boxes do not count. */
const ENTRY_INPUT_TYPES = new Set(["text", "number", "tel", "email", "url", "password", "date", "datetime-local", "month", "time", "week", "color", "file", "checkbox", "radio", "range"]);

/** The few things we read from a DOM element, so this file needs no DOM types. */
export interface ElementLike {
  tagName: string;
  type?: string;
  isContentEditable?: boolean;
}

/** True for an element a person types or picks into. */
export function isEntryElement(el: ElementLike | null): boolean {
  if (!el) return false;
  if (el.tagName === "TEXTAREA" || el.tagName === "SELECT") return true;
  if (el.tagName === "INPUT") return ENTRY_INPUT_TYPES.has(el.type ?? "text");
  return el.isContentEditable === true;
}
