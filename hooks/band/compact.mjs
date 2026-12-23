// The compact view (#1197, Spec value 4): one line of labels under the button row, trouble by name and the rest as a count;
// a pressed label opens one line below. Lines and parts as draw.mjs makes them.
import { cut } from "./rows.mjs";
import { STATE_WORDS, timeText } from "./sentences.mjs";

const NAMES = { failed: "failed", long: "taking long", wait: "standing by", run: "working", stopped: "stopped", done: "done" };
const TROUBLE = { failed: ["✗", "error"], long: ["!", "warning"] };

const size = (text) => [...text].length;
/** The names in `room` cells: whole, else each cut to an equal share, else none */
const named = (names, room) => {
  const all = names.join(", "), share = Math.floor((room + 2) / names.length) - 2;
  return size(all) <= room ? all : share < 6 ? "" : names.map((name) => cut(name, share)).join(", ");
};

/** rows and running background tasks (rowsOf) -> the lines; `open` is "label:failed", "label:long" or "label:more"; `chips`: an app draws labels as buttons */
export function compactLines(rows, tasks, titleOf, { open = "", wide = false, width = 80, chips = false, whyButton }) {
  const label = (state, text, color) => ({ key: `label:${state}`, text, color, press: { open: `label:${state}` }, button: chips, lit: open === `label:${state}` });
  const trouble = Object.keys(TROUBLE).map((state) => [state, rows.filter((r) => r.state === state)]).filter(([, list]) => list.length);
  const rest = rows.filter((r) => !TROUBLE[r.state]);
  const count = [rest.length && `${rest.length} ${trouble.length ? "more" : rest.length === 1 ? "agent" : "agents"}`, tasks.length && `${tasks.length} background`].filter(Boolean).join(", ");
  const textOf = (state, list, room = Infinity) => `${TROUBLE[state][0]} ${list.length > 1 ? `${list.length} ${NAMES[state]}` : `${STATE_WORDS[state]}: ${size(titleOf(list[0])) > room ? cut(titleOf(list[0]), room) : titleOf(list[0])}`}`;
  // names stay whole while the line fits, else each gets an equal share
  const whole = trouble.reduce((n, [state, list]) => n + size(textOf(state, list)) + 1, size(count)) <= width;
  const share = Math.floor((width - size(count)) / Math.max(1, trouble.length)) - 6;
  const labels = trouble.map(([state, list]) => {
    return label(state, textOf(state, list, whole ? undefined : Math.max(8, share - size(STATE_WORDS[state]) - 4)), TROUBLE[state][1]);
  });
  if (count) labels.push(label("more", count));

  const lines = [{ key: "labels", parts: labels }];
  const shown = trouble.find(([state]) => open === `label:${state}`);
  if (shown) {
    const [state, list] = shown;
    const dismiss = (key, text, ids) => ({ key, text, press: { dismiss: ids }, button: true, end: true });
    const one = list[0];
    const parts = list.length > 1
      ? [{ text: named(list.map(titleOf), width - 17) || `${list.length} ${NAMES[state]}` }, ...(state === "failed" ? [dismiss("dismiss-all", "Dismiss all", list.map((r) => r.id))] : [])]
      : [{ text: STATE_WORDS[state], color: TROUBLE[state][1] }, ...(wide ? [{ text: titleOf(one), bold: true }] : []), { text: one.role.name }, { text: timeText(one, true), dim: true },
        ...(state === "failed" ? [whyButton(one), dismiss(`dismiss:${one.id}`, "Dismiss", [one.id])] : [])];
    lines.push({ key: "open", parts });
  } else if (open === "label:more") {
    const groups = Object.entries(NAMES).map(([state, name]) => [name, rest.filter((r) => r.state === state)]);
    const some = [...groups, ["background", tasks]].filter(([, list]) => list.length);
    const room = Math.floor(width / Math.max(1, some.length)) - 2;
    const words = some.map(([name, list]) => {
      const head = `${list.length} ${name}`, names = named(list.map(titleOf), room - size(head) - 2);
      return names ? `${head}: ${names}` : head;
    });
    if (words.length) lines.push({ key: "open", parts: [{ text: words.join(", "), dim: true }] });
  }
  return labels.length ? lines : [];
}
