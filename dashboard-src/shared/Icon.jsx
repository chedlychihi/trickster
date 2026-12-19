// An icon: one of the drawings the server's page keeps once (scripts/dashboard/html.js, iconSprite) or a stage's glyph, pointed at with
// <use>; a few small ones are drawn here as paths (never as markup from data). `name` is a fixed word of the page, never a story's text.
const OWN = { alert: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", "M12 8v5", "M12 16h.01"], right: ["m9 18 6-6-6-6"], search: ["m21 21-4.3-4.3", "M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16z"], copy: ["M8 8h12v12H8z", "M4 16V4h12"], activity: ["M3 12h4l3-8 4 16 3-8h4"], target: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"], list: ["M9 6h12", "M9 12h12", "M9 18h12", "M4 6h.01", "M4 12h.01", "M4 18h.01"], done: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", "m8 12 3 3 5-6"] };

export const Icon = ({ name, size = 16 }) => (OWN[name]
  ? <svg class="ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{OWN[name].map((d) => <path key={d} d={d} />)}</svg>
  : <svg class="ico" width={size} height={size} aria-hidden="true"><use href={`#ico-${name}`} /></svg>);

/** A stage's drawing (the circle that fills as the story goes on); the server's sprite holds the core stages */
export const Glyph = ({ stage }) => <svg class="stage-glyph" width="16" height="16" aria-hidden="true"><use href={`#glyph-${stage}`} /></svg>;
