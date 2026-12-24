// The picture window (docs/specs/board-follow-ups.md, value 6): over the board, one size for all pictures of a story, the picture whole
// and never larger than it is. Esc, Close and a click beside it close only this window.
import { useState } from "preact/hooks";
import { Window } from "./Window.jsx";
import { Icon } from "./Icon.jsx";
import { PictureStrip } from "./PictureStrip.jsx";

export function PictureWindow({ pictures, start, onClose }) {
  const [at, setAt] = useState(start), shown = Math.min(at, pictures.length - 1), picture = pictures[shown];
  const keys = (event) => {
    const way = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!way) return;
    event.preventDefault();
    setAt(Math.max(0, Math.min(pictures.length - 1, shown + way)));
  };
  return (
    <Window picture label={picture.name} onClose={onClose}>
      <div class="pw" tabindex={-1} onKeyDown={keys}>
        <div class="pw-bar"><b title={picture.name}>{picture.name}</b><span>{shown + 1} of {pictures.length}</span><button type="button" class="btn" onClick={onClose}><Icon name="x" size={14} />Close <kbd>Esc</kbd></button></div>
        <PictureStrip pictures={pictures} at={shown} onAt={setAt} />
      </div>
    </Window>
  );
}
