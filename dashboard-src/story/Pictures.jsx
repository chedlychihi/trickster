// One large picture, the board's strip (swipe, arrow keys, neighbours only); a click opens the picture window (value 5, #1186).
import { useState } from "preact/hooks";
import { PictureArrows, PictureStrip } from "../shared/PictureStrip.jsx";
import { Group } from "./Group.jsx";

export const shotsOf = (pictures = []) => pictures.map((one) => ({ src: `/api/pictures/${encodeURIComponent(one.name)}`, name: one.label || one.name }));

export function Pictures({ pictures, onOpen }) {
  const [selected, select] = useState(0);
  const shots = shotsOf(pictures);
  if (!shots.length) return null;
  const at = Math.min(selected, shots.length - 1);
  const move = (way) => select(Math.max(0, Math.min(shots.length - 1, at + way)));
  return <section class="story-card" data-pictures><Group title="Pictures" count={shots.length} />
    <figure class="story-shot" data-picture>
      <PictureStrip pictures={shots} at={at} onAt={select} onOpen={onOpen} />
      <figcaption><b>{shots[at].name}</b><span>{at + 1} of {shots.length}</span>
        <PictureArrows at={at} count={shots.length} step={move} looks={["btn", "btn"]} size={12} />
      </figcaption>
    </figure>
  </section>;
}
