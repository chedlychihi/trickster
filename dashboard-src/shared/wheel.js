// Who has the wheel on the board, and the marks a box of rows carries (docs/specs/one-list-behaviour-parts.md, D1 and D2): the page scrolls;
// a list scrolls by itself only after a click or a Tab into it, one box at a time. The mark decides, never the focus.
import { useLayoutEffect } from "preact/hooks";
import { watch } from "./measured.js";

const OWN = "data-wheel-own";
const OVER = '[data-look],[data-dialog],[role="menu"],[role="separator"]';
const flag = (box, name, on) => { if (box.hasAttribute(name) !== on) box.toggleAttribute(name, on); };

/** `data-wheel`: holds more than it shows. `data-more-below`: rows are below. And the two numbers of the painted bar of a resting box */
export function mark(box) {
  if (!box) return;
  if (!box.scrollTop && box.hasAttribute("data-more-below")) box.removeAttribute("data-more-below"); // measured without the fade: its own strip must not count as more below
  const more = box.scrollHeight - box.clientHeight, holds = more > 1, had = box.hasAttribute("data-wheel"), top = box.scrollTop || 0;
  flag(box, "data-wheel", holds);
  flag(box, "data-more-below", holds && more - top > 1);
  // a sticky fade stops at the content's edge: the padding it has to cross to reach the box's edge
  if (holds && more - top > 1) box.style.setProperty("--under", getComputedStyle(box).paddingBottom || "0px");
  if (!holds) flag(box, OWN, false);
  if (holds && !box.hasAttribute("tabindex")) { box.setAttribute("tabindex", "0"); box.setAttribute("data-wheel-tab", ""); }
  else if (!holds && box.hasAttribute("data-wheel-tab")) { box.removeAttribute("tabindex"); box.removeAttribute("data-wheel-tab"); }
  if (holds && !box.hasAttribute(OWN)) {
    box.style.setProperty("--bar-size", `${100 * box.clientHeight / box.scrollHeight}%`);
    box.style.setProperty("--bar-at", `${Math.min(100, 100 * top / more)}%`);
  } else if (had) { box.style.removeProperty("--bar-size"); box.style.removeProperty("--bar-at"); }
}

/** The wheel goes to `box`, or back to the page; a box that shows all it holds takes none */
export function give(box) {
  for (const one of document.querySelectorAll(`[${OWN}]`)) if (one !== box) { one.removeAttribute(OWN); mark(one); }
  if (box?.hasAttribute("data-wheel")) { flag(box, OWN, true); mark(box); }
}

/** A box with a largest height ends after its last whole row that fits; a row taller than the box leaves it at its largest */
function whole(box, rows) {
  const top = box.scrollTop || 0;
  box.style.maxHeight = "";
  const cap = box.clientHeight;
  if (cap && box.scrollHeight > cap) {
    const pad = parseFloat(getComputedStyle(box).paddingBottom) || 0, from = box.getBoundingClientRect().top - (box.scrollTop || 0);
    const at = rows.map((row) => row.getBoundingClientRect());
    // the padding stays only as far as it shows nothing: up to where the next row starts (log lines touch, cards have a gap)
    const fits = at.map((one, i) => one.bottom - from + Math.min(pad, Math.max(0, i + 1 < at.length ? at[i + 1].top - one.bottom : pad))).filter((end) => end <= cap + .5);
    if (fits.length) box.style.maxHeight = `${Math.max(...fits)}px`;
  }
  box.scrollTop = top;
}

/** Keeps the marks of the box in `ref` as it, its rows and the window change; `rows`: the selector of a fixed-height box's rows; `then`:
 *  what the owner counts from the new height */
export function useWheel(ref, rows, then) {
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return undefined;
    const drawn = () => [...box.querySelectorAll(rows)];
    const fit = () => { flag(box, "data-more-below", false); whole(box, drawn()); mark(box); then?.(); };
    fit();
    const unwatch = watch(drawn(), fit);
    globalThis.addEventListener?.("resize", fit);
    return () => { unwatch?.(); globalThis.removeEventListener?.("resize", fit); };
  });
}

// while something lies over the page, its clicks and Esc are its own (a menu that is closed, or a look that is leaving, does not lie there)
const live = (sel) => [...document.querySelectorAll(sel)].some((one) => !one.closest("[hidden],[inert]"));
const over = () => live('[data-look],[data-dialog],[role="menu"],[data-dragging]');
const boxOf = (el) => el?.closest?.("[data-wheel]") || null;
const on = (type, run) => globalThis.document?.addEventListener(type, run, true);
let tab = false;
// the focus ring is for a list reached by Tab: a click followed by an arrow key or Esc would draw it too
const unring = (not) => { for (const one of document.querySelectorAll("[data-wheel-ring]")) if (one !== not) one.removeAttribute("data-wheel-ring"); };
on("pointerdown", (event) => {
  tab = false;
  unring();
  if (!event.target.closest?.(OVER) && !live("[data-dialog]")) give(boxOf(event.target));
});
on("keydown", (event) => {
  tab = event.key === "Tab";
  if (event.key === "Escape") unring();
  if (event.key === "Escape" && !over()) give(null);
});
on("keyup", () => { tab = false; });
on("focusin", (event) => {
  const box = boxOf(event.target);
  if (tab) { unring(box); if (box) flag(box, "data-wheel-ring", true); }
  if (tab && !over()) give(box);
});
on("focusout", (event) => {
  if (tab) unring(boxOf(event.relatedTarget));
  if (tab && !event.relatedTarget && !over()) give(null);
});
on("scroll", (event) => { if (event.target.hasAttribute?.("data-wheel")) mark(event.target); });
