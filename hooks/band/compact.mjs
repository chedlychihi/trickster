// The compact view (#1197, Spec value 4): one line of labels under the button row, trouble by name and the rest as a count;
// a pressed label opens one line below. Lines and parts as draw.mjs makes them.
import { STATE_WORDS, timeText } from "./sentences.mjs";

const NAMES = { failed: "failed", long: "taking long", wait: "standing by", run: "working", stopped: "stopped", done: "done" };
const TROUBLE = { failed: ["✗", "error"], long: ["!", "warning"] };

/** rows and running background tasks (rowsOf) -> the lines; `open` is "label:failed", "label:long" or "label:more"; `chips`: an app draws labels as buttons */
export function compactLines(rows, tasks, titleOf, { open = "", wide = false, chips = false, whyButton }) {
  const label = (state, text, color) => ({ key: `label:${state}`, text, color, press: { open: `label:${state}` }, button: chips || open === `label:${state}`, lit: open === `label:${state}` });
  const trouble = Object.keys(TROUBLE).map((state) => [state, rows.filter((r) => r.state === state)]).filter(([, list]) => list.length);
  const labels = trouble.map(([state, list]) => {
    const [mark, color] = TROUBLE[state];
    return label(state, `${mark} ${list.length > 1 ? `${list.length} ${NAMES[state]}` : `${STATE_WORDS[state]}: ${titleOf(list[0])}`}`, color);
  });
  const rest = rows.filter((r) => !TROUBLE[r.state]);
  const count = [rest.length && `${rest.length} ${labels.length ? "more" : rest.length === 1 ? "agent" : "agents"}`, tasks.length && `${tasks.length} background`].filter(Boolean).join(", ");
  if (count) labels.push(label("more", count));

  const lines = [{ key: "labels", parts: labels }];
  const shown = trouble.find(([state]) => open === `label:${state}`);
  if (shown) {
    const [state, list] = shown;
    const dismiss = (key, text, ids) => ({ key, text, press: { dismiss: ids }, button: true, end: true });
    const one = list[0];
    const parts = list.length > 1
      ? [{ text: list.map(titleOf).join(", ") }, ...(state === "failed" ? [dismiss("dismiss-all", "Dismiss all", list.map((r) => r.id))] : [])]
      : [{ text: STATE_WORDS[state], color: TROUBLE[state][1] }, ...(wide ? [{ text: titleOf(one), bold: true }] : []), { text: one.role.name }, { text: timeText(one, true), dim: true },
        ...(state === "failed" ? [whyButton(one), dismiss(`dismiss:${one.id}`, "Dismiss", [one.id])] : [])];
    lines.push({ key: "open", parts });
  } else if (open === "label:more") {
    const groups = Object.entries(NAMES).map(([state, name]) => [name, rest.filter((r) => r.state === state)]);
    const words = [...groups, ["background", tasks]].filter(([, list]) => list.length).map(([name, list]) => `${list.length} ${name}: ${list.map(titleOf).join(", ")}`);
    if (words.length) lines.push({ key: "open", parts: [{ text: words.join(", "), dim: true }] });
  }
  return labels.length ? lines : [];
}
