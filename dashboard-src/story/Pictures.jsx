import { useState } from "preact/hooks";
import { Head } from "../shared/Head.jsx";

const source = (picture) => `/api/pictures/${encodeURIComponent(picture.name)}`;
export function Pictures({ pictures = [] }) {
  const [selected, select] = useState(0);
  if (!pictures.length) return null;
  const index = Math.min(selected, pictures.length - 1), picture = pictures[index];
  const move = (offset) => select((index + offset + pictures.length) % pictures.length);
  return <section class="story-card" data-pictures><Head title="Pictures" count={`${index + 1} of ${pictures.length}`} />
    <div class="story-pictures"><figure data-picture><a href={source(picture)} target="_blank" rel="noopener"><img src={source(picture)} alt={picture.label || "Story picture"} /></a><figcaption><b>{picture.label || picture.name}</b><button type="button" class="btn" aria-label="Previous picture" onClick={() => move(-1)}>‹</button><button type="button" class="btn" aria-label="Next picture" onClick={() => move(1)}>›</button></figcaption></figure>
      <div class="story-thumbnails">{pictures.map((one, n) => <button key={one.name} type="button" aria-label={`Picture ${n + 1}: ${one.label || one.name}`} aria-pressed={n === index} onClick={() => select(n)}><img src={source(one)} alt="" /></button>)}</div>
    </div>
  </section>;
}
