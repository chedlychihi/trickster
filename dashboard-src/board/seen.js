// When the owner last looked (docs/specs/done-section.md, value 3): this browser keeps { base, at } per project in localStorage and sends
// it only to this dashboard. `base`: you last looked, 0 on a first visit; `at`: the page was last alive. A page loaded 30 minutes
// after `at` starts a new visit. The time is kept when the page opens, each minute and when it closes.
const QUIET = 30 * 60000;

export function createSeen(project) {
  const key = `trickster-seen:${project}`;
  let base = 0;
  try {
    const kept = JSON.parse(localStorage.getItem(key)); // an older number, or a broken value: no earlier visit
    base = Number(Date.now() - kept?.at > QUIET ? kept.at : kept?.base) || 0;
  } catch { /* no storage: nothing is kept */ }
  const touch = () => { try { localStorage.setItem(key, JSON.stringify({ base, at: Date.now() })); } catch { /* the time lasts until the page closes */ } };
  touch();
  return { base, touch };
}
