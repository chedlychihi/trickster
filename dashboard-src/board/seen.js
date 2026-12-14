// When the owner last looked (docs/specs/new-dashboard.md, value 5): this browser keeps the time the page was last alive, per project, in
// localStorage and sends it nowhere. `base` is that time as this page found it ("since you left"); 0 on the first visit, when "since you
// left" is not offered. The time is kept when the page opens, each minute and when it closes.
export function createSeen(project) {
  const key = `trickster-seen:${project}`;
  let base = 0;
  try { base = Number(localStorage.getItem(key)) || 0; } catch { /* no storage: nothing is kept, and "since you left" is not offered */ }
  const touch = () => { try { localStorage.setItem(key, String(Date.now())); } catch { /* the time lasts until the page closes */ } };
  touch();
  return { base, touch };
}
