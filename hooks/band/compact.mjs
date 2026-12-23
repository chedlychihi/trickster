// The compact view (#1197, Spec value 4): one line of labels under the button row, two at most (trouble first, then the next
// agent by urgency), the rest as a count; a pressed label opens one line below. Lines and parts as draw.mjs makes them.
import { cut } from "./rows.mjs";
import { STATE_WORDS, timeText } from "./sentences.mjs";

const NAMES = { failed: "failed", long: "taking long", wait: "standing by", run: "working", stopped: "stopped", done: "done" };

const size = (text) => [...text].length;
/** The names in `room` cells: whole, else each cut to an equal share, else none */
const named = (names, room) => {
  const all = names.join(", "), share = Math.floor((room + 2) / names.length) - 2;
  return size(all) <= room ? all : share < 6 ? "" : names.map((name) => cut(name, share)).join(", ");
};

/** rows and running background tasks (rowsOf) -> the lines; `open` is "label:failed", "label:long", "label:<row id>" or "label:more";
 * `chips`: an app draws labels as buttons; `stateOf` and `roleOf` are the full view's own parts */
export function compactLines(rows, tasks, titleOf, { open = "", wide = false, width = 80, chips = false, whyButton, stateOf, roleOf }) {
  const label = (id, part) => ({ key: `label:${id}`, ...part, press: { open: `label:${id}` }, button: chips, lit: open === `label:${id}` });
  const trouble = ["failed", "long"].map((state) => ({ id: state, list: rows.filter((r) => r.state === state) })).filter((s) => s.list.length);
  const calm = rows.filter((r) => !["failed", "long"].includes(r.state));
  const slots = [...trouble, ...calm.map((r) => ({ id: r.id, list: [r] }))].slice(0, 2);
  const rest = calm.slice(slots.length - trouble.length);
  const count = [rest.length && `${rest.length} more`, tasks.length && `${tasks.length} background`].filter(Boolean).join(", ");
  const partOf = ({ list }, room = Infinity) => {
    const { state } = list[0], title = titleOf(list[0]);
    return stateOf(state, list.length > 1 ? `${list.length} ${NAMES[state]}` : `${STATE_WORDS[state]}: ${size(title) > room ? cut(title, room) : title}`);
  };
  // names stay whole while the line fits, else each gets an equal share; an icon takes about 3 letters
  const icon = chips ? 3 : 0;
  const whole = slots.reduce((n, slot) => n + size(partOf(slot).text) + icon + 1, size(count)) <= width;
  const share = Math.floor((width - size(count)) / Math.max(1, slots.length)) - 6 - icon;
  const labels = slots.map((slot) => label(slot.id, partOf(slot, whole ? undefined : Math.max(8, share - size(STATE_WORDS[slot.list[0].state]) - 4))));
  if (count) labels.push(label("more", { text: count }));

  const lines = [{ key: "labels", parts: labels }];
  const shown = slots.find(({ id }) => open === `label:${id}`);
  if (shown) {
    const { list } = shown, one = list[0], failed = one.state === "failed";
    const dismiss = (key, text, ids) => ({ key, text, press: { dismiss: ids }, button: true, end: true });
    if (list.length > 1) {
      const head = stateOf(one.state, `${list.length} ${NAMES[one.state]}`);
      const names = cut(list.map(titleOf).join(", "), Math.max(8, width - size(head.text) - icon - (failed ? 17 : 1)));
      lines.push({ key: "open", parts: [head, { text: names, bold: true }, ...(failed ? [dismiss("dismiss-all", "Dismiss all", list.map((r) => r.id))] : [])] });
    } else {
      const time = timeText(one, true), late = one.state === "long";
      lines.push({ key: "open", parts: [stateOf(one.state), ...(wide ? [{ text: titleOf(one), bold: true }, ...(one.story ? [{ text: one.story, dim: true }] : [])] : []), roleOf(one),
        { text: wide || one.ended === null ? time : time.replace(/^\S+/, "at"), color: late ? "warning" : undefined, dim: !late },
        ...(failed ? [whyButton(one), dismiss(`dismiss:${one.id}`, "Dismiss", [one.id])] : [])] });
    }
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
