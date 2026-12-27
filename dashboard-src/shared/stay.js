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
globalThis.document?.addEventListener("click", (event) => {
  const head = event.target.closest?.(".row-line summary,.row-line [aria-expanded],[data-agent] [aria-expanded],[data-list-foot] button");
  if (!head?.getBoundingClientRect) return;
  stop();
  const top = head.getBoundingClientRect().top, mine = turn, until = Date.now() + LONG;
  requestAnimationFrame(() => keep(head, top, until, mine));
}, true);
for (const type of ["wheel", "touchstart", "keydown"]) globalThis.document?.addEventListener(type, stop, { capture: true, passive: true });
