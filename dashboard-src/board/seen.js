// The visit (docs/specs/done-section.md, value 3): this browser keeps { base, at } per project in localStorage, for all its tabs, and
// sends it only to this dashboard. `base`: you last looked, 0 on a first visit; `at`: the last pointer, key or focus on the Board.
// The first activity after 30 quiet minutes starts a new visit. A page opened on a story's address (`onStory`) counts once it is closed.
const QUIET = 30 * 60000;
const ACTIVITY = ["pointermove", "pointerdown", "keydown", "focus"];

export function createSeen(project, onStory) {
  const key = `trickster-seen:${project}`;
  // an older number, a broken value or no storage: no earlier visit
  const kept = () => { try { const one = JSON.parse(localStorage.getItem(key)); return one?.at > 0 ? one : null; } catch { return null; } };
  const baseOf = (one) => Number(Date.now() - one.at > QUIET ? one.at : one.base) || 0;
  const first = kept();
  let base = first ? baseOf(first) : 0, held = onStory(), last = 0, tell = () => {};
  const touch = () => {
    held = held && onStory();
    const now = Date.now();
    if (held || now - last < 1000) return; // a moving pointer writes once a second
    last = now;
    const one = kept(), next = one ? baseOf(one) : base;
    try { localStorage.setItem(key, JSON.stringify({ base: next, at: now })); } catch { /* the visit lasts until the page closes */ }
    if (next !== base) { base = next; tell(base); }
  };
  touch();
  return {
    get base() { return base; },
    /** `changed(base)` when a new visit starts, here or in another tab */
    watch(changed) { tell = changed; for (const type of ACTIVITY) window.addEventListener(type, touch, true); },
  };
}
