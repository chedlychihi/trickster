// #1207 (docs/specs/section-spacing.md): the columns of the agent rows in the app, against measured letter widths.
import { test } from "node:test";
import assert from "node:assert/strict";
import { render } from "../../hooks/band/draw.mjs";
import { chip, chipWidth } from "../../hooks/band/chips.mjs";

const NOW = 1_800_000_000_000, DIGIT = chipWidth("0");
const agent = (id, job, status = "running") => ({ id, role: "trickster:builder", job, story: "#1186", status, started: NOW - 720_000, ended: status === "failed" ? NOW - 60_000 : undefined });
const row = (list, width) => render(list, NOW, { surface: "desktop", width }).lines[0].parts;
const cells = (text) => chipWidth(text) / DIGIT;
// #1258: the parts are found by what they are: the title is bold, the progress starts with the state or the time
const titleOf = (parts) => parts.find((p) => p.bold);
const progressOf = (parts) => parts.find((p) => /^(Standing by|Failed|\d+ min)/.test(p.text));

test("the state's words are whole in the progress column, whatever the state", { timeout: 120000 }, () => {
  for (const status of ["running", "waiting", "failed"]) {
    const part = progressOf(row([agent("a", "Docs", status)], 95));
    assert.ok(part && !part.text.includes("…") && (part.w === undefined || part.w >= cells(part.text)), `${status}: ${JSON.stringify(part)}`);
  }
});

test("a long title is whole while the row has room for it", { timeout: 120000 }, () => {
  const title = "Other old tests onto the new model of the list";
  const part = titleOf(row([agent("a", title)], 130));
  assert.equal(part.text, title);
  assert.ok(part.w >= cells(title));
});

test("a short title still gets 32 cells, so title and progress stand apart as on the sheet", { timeout: 120000 }, () => {
  assert.equal(titleOf(row([agent("a", "Docs")], 110)).w, 32);
});

test("the story's number stands quiet after the title and fits", { timeout: 120000 }, () => {
  const parts = row([agent("a", "Docs")], 130);
  const story = parts.find((p) => p.text === "#1186");
  assert.ok(story.dim && (story.w === undefined || story.w >= 6), JSON.stringify(story)); // the app cut it at 5: "#" is wider than a digit
  assert.ok(parts.indexOf(story) > parts.indexOf(titleOf(parts)));
});

test("at the sheet's 520 px a short title is whole beside the longest time", { timeout: 120000 }, () => {
  const title = titleOf(row([agent("a", "Small findings", "waiting"), agent("b", "Docs"), { ...agent("c", "Docs"), role: "trickster:card-reviewer" }], 70));
  assert.equal(title.text, "Small findings");
  assert.ok(title.w >= cells(title.text) * 1.04, String(title.w));
});

test("a title too long is cut to its column, and the row stays inside the frame", { timeout: 120000 }, () => {
  for (const width of [65, 95, 130]) {
    const parts = row([agent("a", "A very long title ".repeat(12)), agent("b", "Docs", "failed")], width);
    const title = titleOf(parts);
    assert.ok(title.text.length > 3, title.text);
    assert.ok(cells(title.text) <= title.w, `${width}: ${title.text}`);
    assert.ok(parts.reduce((sum, p) => sum + (p.w ?? 0) + 1, -1) <= width - 3, `${width}`);
  }
});

test("the opened line of the compact view says title, number, state and how long, and stays inside the section", { timeout: 120000 }, () => {
  for (const width of [102, 70]) {
    const line = render([agent("a", "Ship and merge", "failed")], NOW, { surface: "desktop", width, compact: true, open: "label:a" }).lines.at(-1);
    const text = line.parts.map((p) => p.text).join(" ");
    assert.match(text, /Failed \d\d:\d\d Ran 11 min.*Ask why Dismiss$/, `${width}: ${text}`);
    if (width === 102) assert.match(text, /^Ship and merge #1186 /);
    assert.ok((line.indent ?? 0) + line.parts.filter((p) => !p.end).reduce((sum, p) => sum + (p.w ?? cells(p.text)) + 1, 0) + 17 <= width, `${width}`);
  }
});

test("a very long job text is cut before it is measured: a draw stays fast in both views", { timeout: 120000 }, () => {
  const list = [agent("a", "word ".repeat(1200), "failed"), agent("b", "Docs")];
  for (const view of [{}, { compact: true, open: "label:a" }]) {
    const start = performance.now();
    const { lines } = render(list, NOW, { surface: "desktop", width: 95, ...view });
    assert.ok(performance.now() - start < 1000, `${JSON.stringify(view)}: ${Math.round(performance.now() - start)} ms`);
    assert.ok(lines.flatMap((line) => line.parts).some((p) => p.bold && /^word word.*…$/.test(p.text)), "still cut to its column");
  }
});

test("in a terminal the longest title leaves its story number whole", { timeout: 120000 }, () => {
  for (const width of [115, 75]) {
    const parts = render([agent("a", "A title that fills the column ".repeat(4))], NOW, { surface: "terminal", width }).lines[0].parts;
    const title = titleOf(parts), story = parts.find((p) => p.text === "#1186");
    assert.ok(title.w + story.room >= [...title.text].length + 1 + story.text.length, `${width}: ${title.w} + ${story.room}`);
  }
});

// widths plus gaps, as the lines are laid out: a `join` part stands inside the column of the one before it
const lineWide = (parts, terminal) => parts.reduce((sum, p, i) => {
  if (p.join) return sum;
  const button = () => (terminal ? [...p.text].length + 4 : chip({ words: p.text }).width / 7.4);
  const own = p.w ?? (p.button ? button() : terminal ? [...p.text].length : cells(p.text));
  return sum + (i ? 1 : 0) + own + (parts[i + 1]?.join ? parts[i + 1].room : 0);
}, 0);
const LONG = "A title of sixty letters that no column of the section holds!";
const bare = (id, job, status) => ({ ...agent(id, job, status), story: null });
const command = (id, job, status = "running") => ({ ...bare(id, job, status), role: undefined, backgroundTaskId: id });
const late = (id, job) => ({ ...agent(id, job), role: "trickster:security-reviewer", started: NOW - 65 * 60_000 });
const usual = { "security-reviewer": { runs: [45 * 60_000, 45 * 60_000, 45 * 60_000], at: 1 } };
const LISTS = {
  numbered: [agent("a", LONG), agent("b", "Docs", "failed"), bare("c", LONG), command("d", LONG), late("e", LONG)],
  bare: [bare("a", LONG), bare("b", "Docs", "waiting"), command("c", LONG), command("d", "Docs", "failed")],
  failures: [...["a", "b", "c", "d", "e"].map((id) => agent(id, LONG, "failed")), command("f", LONG, "failed"), command("g", LONG, "failed")],
  crowd: [...Array.from({ length: 12 }, (_, i) => agent(`a${i}`, LONG)), late("s", LONG), command("t", LONG)],
};
const VIEWS = [{}, { open: "a" }, { open: "d" }, { open: "group" }, { open: "group", page: 1 }, { page: 1 },
  { compact: true }, { compact: true, open: "label:a" }, { compact: true, open: "label:d" }, { compact: true, open: "label:more" }, { compact: true, open: "label:group" }];

test("no line is wider than its place, and the time column stands still", { timeout: 120000 }, () => {
  for (const [surface, width] of [["desktop", 101], ["desktop", 69], ["terminal", 115], ["terminal", 75]]) {
    const terminal = surface === "terminal", columns = new Set();
    for (const [name, list] of Object.entries(LISTS)) for (const view of VIEWS) {
      const where = `${surface} ${width} ${name} ${JSON.stringify(view)}`;
      // the compact view has no frame; its chips wrap by their own measure
      const place = width - (view.compact ? 0 : terminal ? 4 : 3);
      for (const line of render(list, NOW, { surface, width, usual, ...view }).lines.filter((one) => !one.labels)) {
        const over = lineWide(line.parts, terminal) - place;
        assert.ok(over < 1e-6, `${where} ${line.key}: ${over.toFixed(2)} too wide`);
        const ends = line.parts.filter((p) => p.end && p.w);
        // a narrow section gives "Standing by N min" more room rather than cut every title for it
        const rare = (width === 69 || width === 75) && list.some((one) => one.status === "waiting");
        if (ends.length && !rare) columns.add(ends.reduce((n, p) => n + p.w + 1, -1).toFixed(2));
        // the words stay whole in their column: the app's letters are up to 4 % wider than the table's
        for (const p of line.parts.filter((one) => one.w && one.text && !one.join)) {
          const room = p.end && p.slot ? p.w - p.slot - 1 : p.w - (p.svg ? 2.9 : 0);
          const need = terminal ? [...p.text].length : cells(p.text) * (p.bold || p.end ? 1.04 : 1);
          assert.ok(need <= room + 1e-6, `${where} ${line.key}: "${p.text}" needs ${need.toFixed(2)} of ${room.toFixed(2)}`);
        }
      }
    }
    assert.equal(columns.size, 1, `${surface} ${width}: the time column is ${[...columns]}`);
  }
});

test("an opened chip keeps what it says about the run: the title gives way first", { timeout: 120000 }, () => {
  const line = render([agent("a", LONG, "failed")], NOW, { surface: "desktop", width: 69, compact: true, open: "label:a" }).lines.at(-1);
  assert.ok(line.parts.some((p) => p.text === "Ran 11 min"), line.parts.map((p) => p.text).join(" | "));
});
