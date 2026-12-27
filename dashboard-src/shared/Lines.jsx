// The lines view (docs/specs/board-look.md, "Open check and lines view"): one dark surface with its head line, then the lines; without
// lines the head line stands alone. A running log is followed; after a scroll up it stays until "Newest lines". Every line is a text node.
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { useWheel } from "./wheel.js";

const kindOf = (line, at, test) => (test && at === 0 ? "f" : /^\s*(?:✔|✓|ok \d)/.test(line) ? "p" : test && /^\s/.test(line) ? "d" : undefined);

export function Lines({ say, acts, lines = [], test = false, running = false }) {
  const box = useRef(null), [up, setUp] = useState(false);
  const toNewest = () => { const el = box.current; if (el) el.scrollTop = el.scrollHeight; setUp(false); };
  useWheel(box, ".ln"); // before the follow below: a followed log stands at its end
  useLayoutEffect(() => { if (running && !up && box.current) box.current.scrollTop = box.current.scrollHeight; }, [running, up, lines]);
  return <div class="term">
    <div class="th" data-alone={lines.length ? undefined : ""}><span class="say">{say}</span><span class="acts">{acts}</span></div>
    {lines.length > 0 && <div class="lns" ref={box} tabindex="0" onScroll={(event) => { const el = event.currentTarget; if (running) setUp(el.scrollHeight - el.scrollTop - el.clientHeight > 4); }}>
      {lines.map((line, at) => <div class="ln" data-kind={kindOf(line, at, test)} key={at}>{kindOf(line, at, test) === "d" ? line.trimStart() : line}</div>)}
    </div>}
    {running && up && <button type="button" class="btn newest" data-small onClick={toNewest}>Newest lines</button>}
  </div>;
}
