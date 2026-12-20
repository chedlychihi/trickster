// An icon: one of the drawings the server's page keeps once (scripts/dashboard/html.js, iconSprite) or a stage's glyph, pointed at with
// <use>; a few small ones are drawn here as paths (never as markup from data). `name` is a fixed word of the page, never a story's text.
const OWN = { bulb: ["M9 18h6", "M10 22h4", "M15 14c.2-1 .7-1.7 1.5-2.5A6 6 0 1 0 7.5 11.5c.8.8 1.3 1.5 1.5 2.5z"], star: ["m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2-6.2 3.2L7 14.2 2 9.3l6.9-1z"], box: ["m9 11 3 3L22 4", "M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"], retro: ["M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8", "M3 3v5h5"], link: ["M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71", "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"], flag: ["M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z", "M4 22v-7"], alert: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", "M12 8v5", "M12 16h.01"], right: ["m9 18 6-6-6-6"], search: ["m21 21-4.3-4.3", "M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16z"], copy: ["M8 8h12v12H8z", "M4 16V4h12"], activity: ["M3 12h4l3-8 4 16 3-8h4"], target: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"], list: ["M9 6h12", "M9 12h12", "M9 18h12", "M4 6h.01", "M4 12h.01", "M4 18h.01"], done: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", "m8 12 3 3 5-6"] };

export const Icon = ({ name, size = 16 }) => (OWN[name]
  ? <svg class="ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{OWN[name].map((d) => <path key={d} d={d} />)}</svg>
  : <svg class="ico" width={size} height={size} aria-hidden="true"><use href={`#ico-${name}`} /></svg>);

/** A stage's drawing (the circle that fills as the story goes on); the server's sprite holds the core stages */
export const Glyph = ({ stage }) => <svg class="stage-glyph" width="16" height="16" aria-hidden="true"><use href={`#glyph-${stage}`} /></svg>;
