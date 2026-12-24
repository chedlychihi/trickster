// Where the story stands (docs/specs/story-window-checks.md, value 1; #1186): the board's columns from Spec to Merge as named stages, a
// project's own too, and who works on it, only while someone does.
import { Icon } from "../shared/Icon.jsx";
import { stageWord } from "../shared/words.js";
import { workersOf } from "../board/card-model.js";

const BEFORE = ["inbox", "ideas", "todo", "done"];

export function Stage({ stage, state, id, held, tone }) {
  const columns = (state.meta.columns || []).filter((one) => !BEFORE.includes(one.id));
  const at = columns.findIndex((one) => one.id === stage), workers = workersOf(state.meta, id);
  if (!state.ready) return <div class="stage-line" aria-hidden="true" />; // its room, while the board is still read
  if (at < 0 && !workers.length) return null;
  return <div class="stage-line">
    {at >= 0 && <ol class="stages" data-win-stages data-held={held ? "" : undefined} style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
      {columns.map((one, n) => <li key={one.id} data-stage-step={one.id} aria-current={n === at ? "step" : undefined} data-tone={held ? undefined : n < at ? "done" : n === at ? tone || (workers.length ? "work" : "now") : undefined}>
        <i /><span>{stageWord(one)}</span></li>)}
    </ol>}
    {workers.length > 0 && <ul class="workers">{workers.map((one, n) => <li key={n} data-holder data-role-tone={one.tone}><span class="wtile"><Icon name={one.tone === "violet" ? "shield" : "wrench"} size={14} /></span><span><b>{one.role}</b><small>{one.time}</small></span></li>)}</ul>}
  </div>;
}
