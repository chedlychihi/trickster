// The row a person clicks stays where it is on the screen while another one above it closes (docs/specs/board-hotfix.md, value 1): one
// listener for every list of rows. The row's scrollers follow it until the movements are over, or until the person scrolls.
const LONG = 600; // past the open movement and a row's late lines
const FRAMES = 120; // the end also where the clock stands still (the test pages)
let turn = 0;

function keep(head, top, until, mine, left = FRAMES) {
  if (mine !== turn || head.isConnected === false) return;
  let by = head.getBoundingClientRect().top - top;
  for (let box = head.parentElement; by && box; box = box.parentElement) {
    // a resting wheel box is `overflow: hidden`, so its mark finds it; one with the wheel, and the page's own box, compute `auto`
    if (box.scrollHeight <= box.clientHeight || !((box.hasAttribute?.("data-wheel") && !box.hasAttribute("data-wheel-own")) || /auto|scroll/.test(getComputedStyle(box).overflowY))) continue;
    const was = box.scrollTop;
    box.scrollTop = was + by;
    by -= box.scrollTop - was;
  }
  if (left > 1 && Date.now() < until) requestAnimationFrame(() => keep(head, top, until, mine, left - 1));
}

const stop = () => { turn += 1; };
let clicked = 0; // until when the person's own click still moves things
globalThis.document?.addEventListener("click", (event) => {
  const head = event.target.closest?.(".row-line summary,.row-line [aria-expanded],[data-agent] [aria-expanded],[data-list-foot] button");
  if (!head?.getBoundingClientRect) return;
  stop();
  const top = head.getBoundingClientRect().top, mine = turn, until = Date.now() + LONG;
  clicked = until;
  requestAnimationFrame(() => keep(head, top, until, mine));
}, true);
for (const type of ["wheel", "touchstart", "keydown"]) globalThis.document?.addEventListener(type, stop, { capture: true, passive: true });

// A live update holds the row under the pointer, else the focused one (docs/specs/one-list-behaviour-parts.md, C): the page scrolls by what
// was added or taken above it, a list only when the row would leave its view. The store says so before anything is drawn.
const ROWS = "[data-need],[data-agent],[data-check],.pn li,.rep,.prow,.now-row,.kid,.done-r,.went-b";
let pointer = null;

function hold(row, top, page, until, mine, left = FRAMES) {
  if (mine !== turn || row.isConnected === false) { page.style.overflowAnchor = ""; return; }
  for (let box = row.parentElement; box && box !== page; box = box.parentElement) {
    const by = row.getBoundingClientRect().top - top;
    if (!by || box.scrollHeight <= box.clientHeight || !(box.hasAttribute?.("data-wheel") || /auto|scroll/.test(getComputedStyle(box).overflowY))) continue;
    const at = row.getBoundingClientRect(), view = box.getBoundingClientRect();
    box.scrollTop = (box.scrollTop || 0) + (by > 0 ? Math.max(0, Math.min(by, at.bottom - view.bottom)) : Math.min(0, Math.max(by, at.top - view.top)));
  }
  const rest = row.getBoundingClientRect().top - top;
  if (rest) page.scrollTop = (page.scrollTop || 0) + rest;
  if (left > 1 && Date.now() < until) requestAnimationFrame(() => hold(row, top, page, until, mine, left - 1));
  else page.style.overflowAnchor = "";
}

for (const type of ["pointerover", "pointermove"]) globalThis.document?.addEventListener(type, (event) => { pointer = [event.clientX, event.clientY]; }, { capture: true, passive: true });
globalThis.document?.addEventListener("pointerout", (event) => { if (!event.relatedTarget) pointer = null; }, true);
globalThis.document?.addEventListener("trickster-update", () => {
  if (Date.now() < clicked || document.querySelector("[data-dragging]")) return;
  const row = (pointer && document.elementFromPoint?.(...pointer)?.closest?.(ROWS)) || document.activeElement?.closest?.(ROWS);
  const page = row?.closest("[data-main]");
  if (!page) return;
  stop();
  const top = row.getBoundingClientRect().top, mine = turn, until = Date.now() + LONG;
  page.style.overflowAnchor = "none";
  requestAnimationFrame(() => hold(row, top, page, until, mine));
});
