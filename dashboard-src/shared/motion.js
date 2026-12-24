// The one set of movements (docs/specs/board-follow-ups-motion.md): every screen takes a movement from here and brings no time or curve of
// its own (scripts/dashboard/tokens.js names them). A moving element carries data-motion with the words of what it does; motion.css plays
// Mark, Done, Value, Panel and Window, this file Open, Place, Slide and the way out of what left. Nothing waits for a movement.
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import "./stay.js";

const KEY = "trickster-motion"; // "1" or "0" once the user set it: kept in this browser
const HOLD = 1000; // the words go after the longest movement (t-mark) is over; no movement's time
const MANY = 6; // more cards or rows changing place at once: no gliding, only Mark
const root = () => document.documentElement;

const kept = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const system = () => window.matchMedia?.("(prefers-reduced-motion: reduce)");
let chosen = null; // without storage the choice lasts until the page closes
export const motionOn = () => { const set = chosen ?? kept(); return set !== null ? set === "1" : !system()?.matches; };
const show = () => root().toggleAttribute("data-motion-off", !motionOn());
const moves = () => motionOn() && !document.hidden;

/** The View menu's switch: [on, flip] */
export function useMotionSwitch() {
  const [, draw] = useState(0);
  useEffect(() => { const again = () => { show(); draw((n) => n + 1); }; const at = system(); at?.addEventListener("change", again); return () => at?.removeEventListener("change", again); }, []);
  const on = motionOn();
  return [on, () => {
    chosen = on ? "0" : "1";
    try { localStorage.setItem(KEY, chosen); } catch { /* no storage */ }
    show();
    if (on) document.getAnimations?.().forEach((one) => { try { one.finish(); } catch { /* one without an end stays stopped by the sheet */ } });
    draw((n) => n + 1);
  }];
}
show();

const timers = new WeakMap();
/** Says what an element does now ("done", "value", "slide", "mark", ...); false when nothing may move */
export function move(el, words) {
  if (!el || !moves()) return false;
  el.removeAttribute("data-motion");
  void el.offsetWidth; // the same movement again starts again
  el.setAttribute("data-motion", words);
  clearTimeout(timers.get(el));
  timers.set(el, setTimeout(() => el.removeAttribute("data-motion"), HOLD));
  return true;
}

const token = (name) => getComputedStyle(root()).getPropertyValue(`--${name}`).trim();
const how = (time) => ({ duration: parseFloat(token(time)) * 1000, easing: token("ease") });

/** Moves the element of `ref` once each time `value` changes while the page is open; never at its first drawing */
function useChange(value, word, only = () => true) {
  const ref = useRef(null), was = useRef(value);
  useLayoutEffect(() => { if (was.current === value) return; was.current = value; if (only(value)) move(ref.current, word); }, [value]);
  return ref;
}
/** Done: a check mark grows once when `done` turns true. `<i ref={useDone(done)}>` */
export const useDone = (done) => useChange(done, "done", Boolean);
/** Value: a count fades to the new one (never a time). `<em ref={useValue(n)}>` */
export const useValue = (value) => useChange(value, "value");
/** Slide: `<div data-slides ref={useSlide(at)}>`, its children side by side, each the frame's width */
export function useSlide(at) {
  const ref = useChange(at, "slide"); // before --at changes, so the change glides
  useLayoutEffect(() => { ref.current?.style.setProperty("--at", at); }, [at]);
  return ref;
}
/** At the first and the last picture the strip gives way towards `way` (-1 or 1) and comes back */
export function give(el, way) {
  if (!el?.animate || !moves()) return;
  el.animate([{ translate: "0" }, { translate: `${way * -14}px` }, { translate: "0" }], how("t-place"));
}

/** Open: the box of `ref` glides from its old height to its new one when `key` changes (open or closed, grey lines or stories) */
export function useOpen(key) {
  const ref = useRef(null), was = useRef(key), from = useRef(null);
  if (was.current !== key && ref.current && moves()) from.current = ref.current.getBoundingClientRect().height; // before the drawing
  useLayoutEffect(() => {
    if (was.current === key) return;
    was.current = key;
    const el = ref.current;
    if (!move(el, "open") || !el.animate) return;
    el.getAnimations().forEach((one) => one.id === "open" && one.cancel());
    const to = el.getBoundingClientRect().height;
    el.animate([{ height: `${from.current}px`, overflow: "clip" }, { height: `${to}px`, overflow: "clip" }], { ...how("t-open"), id: "open" });
  }, [key]);
  return ref;
}

const GONE = ["id", "data-card", "data-idea", "data-done-card", "data-line"];
/** A copy that only plays: nothing can touch it and no look-up of the page finds it */
function copyOf(el) {
  const copy = el.cloneNode(true);
  for (const one of [copy, ...copy.querySelectorAll("*")]) for (const name of GONE) one.removeAttribute(name);
  copy.setAttribute("inert", "");
  copy.setAttribute("aria-hidden", "true");
  copy.style.pointerEvents = "none";
  return copy;
}

let left = null;
/** The way out of a panel, a window or the quick look: call it while `el` still stands (the cleanup of a layout effect) */
export function leave(el) {
  left?.remove();
  left = null;
  if (!el?.animate || !moves()) return;
  const copy = copyOf(el);
  document.body.append(copy);
  left = copy;
  const scrolled = [...el.querySelectorAll("*")];
  copy.querySelectorAll("*").forEach((one, at) => { if (scrolled[at]?.scrollTop) one.scrollTop = scrolled[at].scrollTop; });
  const panel = el.classList.contains("story-scrim"), scrim = el.classList.contains("scrim");
  const time = how(panel ? "t-open" : "t-fast");
  if (scrim) copy.animate([{ opacity: 1 }, { opacity: 0 }], { ...time, fill: "forwards" });
  const box = scrim ? copy.firstElementChild : copy;
  box.animate([{ transform: "none" }, panel ? { transform: "translateX(100%)" } : { transform: "translateY(6px)", opacity: 0 }], { ...time, fill: "forwards" }).onfinish = () => copy.remove();
}

/** Of the ids that stayed in one list, those that did not change their order: the longest run that rises in the old order */
function kepts(olds) {
  const runs = [];
  olds.forEach((at, i) => { runs[i] = [...olds.slice(0, i).reduce((best, other, j) => (other < at && runs[j].length > best.length ? runs[j] : best), []), i]; });
  return new Set(runs.reduce((best, run) => (run.length > best.length ? run : best), []));
}
const placesOf = (lists) => new Map(Object.entries(lists).flatMap(([name, ids]) => ids.map((id, at) => [String(id), { name, at }])));
const inView = (box) => box.bottom >= 0 && box.right >= 0 && box.top <= window.innerHeight && box.left <= window.innerWidth;

/** Which ids changed their place, which of them went somewhere (they are marked), and which are new */
function changes(before, now, lists, seen) {
  const changed = [], crossed = [], went = new Set(), fresh = [];
  for (const [id, place] of now) {
    const old = before.get(id);
    if (!seen.has(id)) fresh.push(id);
    if (!old) continue;
    if (old.name !== place.name) { went.add(id); crossed.push(id); }
    if (old.name !== place.name || old.at !== place.at) changed.push(id);
  }
  for (const [name, ids] of Object.entries(lists)) {
    const same = ids.map(String).filter((id) => before.get(id)?.name === name);
    const still = kepts(same.map((id) => before.get(id).at));
    same.forEach((id, i) => { if (!still.has(i)) went.add(id); });
  }
  return { changed, crossed, went, fresh };
}

/**
 * Place and Mark: `<div ref={useMoves({ building: ids, checks: ids })}>`. `lists` names each list and gives all its keys in order; `attr`
 * is the attribute that holds a key on its card or row; `enter` is what a new one does. The same keys measure nothing.
 */
export function useMoves(lists, { attr = "data-card", enter = "mark" } = {}) {
  const ref = useRef(null), last = useRef(null), plan = useRef(null), seen = useRef(new Set()), flying = useRef(new Map());
  const sign = JSON.stringify(lists);
  const find = () => new Map([...ref.current.querySelectorAll(`[${attr}]`)].map((el) => [el.getAttribute(attr), el]));
  if (last.current && last.current.sign !== sign && last.current.places.size && ref.current && moves()) {
    const now = placesOf(lists), got = changes(last.current.places, now, lists, seen.current), from = new Map();
    // past the limit, the cards that went to another list still glide while they are few; the ones they only shift do not
    const gliding = got.changed.length <= MANY ? got.changed : got.crossed.length <= MANY ? got.crossed : [];
    if (gliding.length) {
      const els = find();
      for (const id of gliding) {
        const el = els.get(id), flight = flying.current.get(id);
        if (el) from.set(id, { box: (flight?.copy || el).getBoundingClientRect(), parent: el.parentElement, height: el.animate ? el.parentElement.getBoundingClientRect().height : 0 });
      }
    }
    plan.current = { ...got, from };
  }
  useLayoutEffect(() => {
    const places = placesOf(lists), todo = plan.current;
    plan.current = null;
    last.current = { sign, places };
    for (const id of places.keys()) seen.current.add(id);
    if (!todo || !ref.current) return;
    for (const one of [...flying.current.values()]) one.stop(); // the next change goes on from where they stood
    const els = find();
    for (const id of todo.fresh) move(els.get(id), enter);
    for (const id of new Set([...todo.went, ...todo.from.keys()])) {
      const el = els.get(id), old = todo.from.get(id), box = old && el?.getBoundingClientRect();
      const glides = box && inView(old.box) && inView(box) && (old.box.left !== box.left || old.box.top !== box.top);
      const words = [glides && "place", todo.went.has(id) && "mark"].filter(Boolean).join(" ");
      if (words && move(el, words) && glides && el.animate) flying.current.set(id, glide(el, old, box, ref.current, () => flying.current.delete(id)));
    }
  });
  return ref;
}

/** From the old place to the new one; a card that changes its list travels as a copy in a layer above, its old list keeps its height */
function glide(el, old, box, layer, over) {
  const start = { transform: `translate(${old.box.left - box.left}px,${old.box.top - box.top}px)` }, end = { transform: "none" };
  const across = old.parent !== el.parentElement;
  let copy = null;
  if (across) {
    copy = copyOf(el);
    Object.assign(copy.style, { position: "fixed", zIndex: 8, margin: 0, left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    layer.append(copy);
    el.style.opacity = "0"; // not hidden: what has the focus or the pointer keeps it
    old.parent.style.minHeight = `${old.height}px`;
  }
  const run = (copy || el).animate([start, end], how("t-place"));
  const done = () => { if (across) { copy.remove(); el.style.opacity = ""; old.parent.style.minHeight = ""; } over(); };
  run.onfinish = done;
  return { copy, stop: () => { run.cancel(); done(); } };
}
