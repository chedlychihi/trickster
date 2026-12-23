// #1258 rules (docs/specs/section-by-kind.md, Test plan "Rules"; Spec values 1, 2, 7). The names these tests pin:
//   hooks/band/work.mjs   refsOf(startText, description) -> ["#1256", "PR 634"]; storyOf(refs, titles, prs) -> "1256" | null
//   hooks/band/usual.mjs  usualMin(runsMs) -> whole minutes | null; remember(usual, name, ms, now) -> the next `usual`
//   rows.mjs rowsOf(entries, now, usual), draw.mjs render view.usual, chips.mjs chip({ ..., progress: 0..1 })
//   a command's entry: job = its description ("" without one), command = its own text
const test = require("node:test");
const assert = require("node:assert/strict");
const { M, NOW, load, entry, ended, textOf, textsOf, rowLines, idsOf, buttonsOf } = require("../helpers/band-view");

const T = { timeout: 120000 };
const runs = (...min) => ({ runs: min.map((m) => m * M), at: NOW });
const drawn = async (list, view) => (await load("draw.mjs")).render(list, NOW, { surface: "terminal", width: 115, ...view });
const command = (id, more = {}) => entry({ id, role: undefined, job: "", story: null, model: undefined, backgroundTaskId: `b-${id}`, ...more });

test("a start text names its story as story #n, a branch name, a pull request or a bare number, in that order", T, async () => {
  const { refsOf } = await load("work.mjs");
  assert.deepEqual(refsOf("Job card on story #1256", ""), ["#1256"]);
  assert.deepEqual(refsOf("Build it on feature/a-1258-section-kinds", ""), ["#1258"]);
  assert.deepEqual(refsOf("see #9 first\nbranch fix/b-7-x, PR 634, story #5", ""), ["#5", "#7", "PR 634", "#9"]);
  assert.deepEqual(refsOf("Review it", "Read #12"), ["#12"]);
  assert.deepEqual(refsOf("Do the job\nlike #99 did", ""), [], "a bare number counts in the first line only");
});

test('"PR #634", "PR 634" and a /pull/634 link are the pull request, never story 634', T, async () => {
  const { refsOf } = await load("work.mjs");
  for (const text of ["Review PR #634", "Review PR 634", "Review https://github.com/o/r/pull/634"]) assert.deepEqual(refsOf(text, ""), ["PR 634"], text);
});

test("the first reference that is a story of this project counts, else none", T, async () => {
  const { storyOf } = await load("work.mjs");
  const titles = { 12: "Twelve", 1256: "The step" }, prs = { 634: "12" };
  assert.equal(storyOf(["#1256", "#12"], titles, prs), "1256");
  assert.equal(storyOf(["#999", "PR 634"], titles, prs), "12");
  assert.equal(storyOf(["#999"], titles, prs), null, "no story of this project");
  assert.equal(storyOf(["PR 7"], titles, prs), null, "a pull request of two stories is not in prs");
  assert.equal(storyOf([], titles, prs), null);
});

test("usual is the median of the runs in whole minutes, the longer of the middle two, unknown under 60 s", T, async () => {
  const { usualMin } = await load("usual.mjs");
  const of = (...min) => usualMin(min.map((m) => m * M));
  assert.deepEqual([of(10), of(20, 4, 10), of(10, 20), of(1, 2, 8, 9), of(1.5)], [10, 10, 20, 8, 2]);
  assert.deepEqual([usualMin([]), usualMin([40000]), usualMin([59999])], [null, null, null]);
});

test("the last five runs are kept, at most 60 names, 30 of them commands, and the longest unused name goes first", T, async () => {
  const { remember } = await load("usual.mjs");
  let usual = {};
  for (let i = 1; i <= 6; i++) usual = remember(usual, "builder", i * M, i);
  assert.deepEqual(usual.builder, { runs: [2 * M, 3 * M, 4 * M, 5 * M, 6 * M], at: 6 });
  for (let i = 0; i < 59; i++) usual = remember(usual, `role${i}`, M, 100 + i);
  usual = remember(usual, "builder", M, 200);
  usual = remember(usual, "new", M, 201);
  assert.equal(Object.keys(usual).length, 60);
  assert.ok(usual.builder && usual.new && !usual.role0);
  // one-off commands cannot push the roles out
  for (let i = 0; i < 80; i++) usual = remember(usual, `cmd:${i}`, M, 300 + i);
  const names = Object.keys(usual);
  assert.equal(names.length, 60);
  assert.equal(names.filter((one) => one.startsWith("cmd:")).length, 30);
  assert.ok(usual.builder && usual["cmd:79"] && !usual["cmd:49"]);
});

test("a store value that cannot be read counts as empty", T, async () => {
  const { remember } = await load("usual.mjs");
  for (const bad of [undefined, null, "garbage", 5]) assert.deepEqual(remember(bad, "builder", M, 1), { builder: { runs: [M], at: 1 } }, String(bad));
  assert.deepEqual(remember({ builder: 5 }, "builder", M, 1).builder, { runs: [M], at: 1 });
  const { rowsOf } = await load("rows.mjs");
  for (const bad of ["garbage", null, { builder: { runs: "x" } }]) assert.equal(rowsOf([entry()], NOW, bad)[0].usual, null, JSON.stringify(bad));
});

test("after a reload an ended agent without a known end shows no length", T, async () => {
  const { rowsOf } = await load("rows.mjs");
  for (const status of ["failed", "killed"]) {
    const [row] = rowsOf([entry({ status, started: NOW - 30 * M, ended: null })], NOW);
    assert.deepEqual([row.took, row.time], [null, ""], status);
  }
});

test("with a row opened, what it pushes off stands on the next page", T, async () => {
  const { pageOf } = await load("pages.mjs");
  const all = Array.from({ length: 8 }, (_, i) => ({ id: `a${i}`, kind: "agent", state: "run" }));
  const open = "a1", seen = new Set();
  let page = pageOf(all, { open });
  for (let at = 0; at < page.pages; at++) for (const item of pageOf(all, { open, page: at }).items) seen.add(item.row.id);
  assert.deepEqual([...seen].sort(), all.map((r) => r.id));
});

test("taking long: more than twice the usual and than each remembered run, from three runs on", T, async () => {
  const { rowsOf } = await load("rows.mjs");
  const state = (min, ...remembered) => rowsOf([entry({ started: NOW - min * M })], NOW, { builder: runs(...remembered) })[0].state;
  assert.deepEqual([state(20.9, 10, 10, 10), state(21, 10, 10, 10)], ["run", "long"]);
  assert.equal(state(22, 10, 10, 25.9), "run", "not above the longest run, rounded down");
  assert.equal(state(26, 10, 10, 25.9), "long");
  assert.equal(state(30, 10, 10), "run", "two runs are too few");
  assert.equal(rowsOf([entry()], NOW, { builder: { runs: [40000, 40000, 40000], at: NOW } })[0].usual, null);
});

test("order: agents first, then commands; in each failed before standing by before working", T, async () => {
  const { rowsOf } = await load("rows.mjs");
  const list = [command("c-run", { job: "dev" }), command("c-failed", { job: "test", status: "failed", ended: NOW }), entry({ id: "a-run" }),
    entry({ id: "a-wait", status: "waiting" }), ended("a-failed", "trickster:retro", 5, "failed", M)];
  assert.deepEqual(rowsOf(list, NOW).map((r) => r.id), ["a-failed", "a-wait", "a-run", "c-failed", "c-run"]);
});

test("five rows stand without a paging button; six give four rows and the button", T, async () => {
  const list = (n) => Array.from({ length: n }, (_, i) => entry({ id: `a${i}`, started: NOW - (20 - i) * M }));
  const five = await drawn(list(5), {}), six = await drawn(list(6), {});
  assert.deepEqual([idsOf(five).length, buttonsOf(five).length, five.lines.length], [5, 0, 5]);
  assert.deepEqual([idsOf(six).length, buttonsOf(six).length, six.lines.length], [4, 1, 5]);
});

test("the progress column is never cut: 15 min of 10, 65 of 45 and 50 of 70, at 760 and 520 px", T, async () => {
  const { chipWidth } = await load("chips.mjs");
  const cases = [["builder", 10, 15, /^15 min, usually 10$/, /^15 min$/], ["researcher", 45, 65, /^1 h 05, usually 45$/, /^1 h 05$/],
    ["retro", 70, 50, /^50 of about 70 min$/, /^50 of 70 min$/]];
  for (const [role, usual, took, wide, narrow] of cases) {
    const list = [entry({ role: `trickster:${role}`, job: "A very long title ".repeat(8), started: NOW - took * M })];
    for (const [width, words] of [[95, wide], [65, narrow]]) {
      const parts = rowLines(await drawn(list, { surface: "desktop", width, usual: { [role]: runs(usual) } }))[0].parts;
      const part = parts.find((p) => words.test(p.text));
      assert.ok(part, `${role} ${width}: ${parts.map((p) => p.text).join(" | ")}`);
      assert.ok(part.w === undefined || part.w >= chipWidth(part.text) / chipWidth("0"), `${role} ${width}: ${part.w}`);
    }
    const opened = await drawn(list, { surface: "desktop", width: 65, open: "a1", usual: { [role]: runs(usual) } });
    if (took > usual) assert.match(textsOf(opened).join(" "), new RegExp(`usually ${usual}`), `${role}: the opened line says it`);
  }
});

test('"Security reviewer" is whole and stands first at 520 px and at 80 columns', T, async () => {
  const list = [entry({ role: "trickster:security-reviewer", job: "A very long title ".repeat(8) })];
  for (const view of [{ surface: "desktop", width: 65 }, { width: 75 }]) {
    const [first] = rowLines(await drawn(list, view))[0].parts;
    assert.equal(first.text, "Security reviewer", JSON.stringify(view));
    assert.ok(first.w === undefined || first.w >= 17, String(first.w));
  }
});

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
/** The fill a rect or a text of the chip has in one scheme's CSS: its own attribute, its class's rule, else its tag's */
const fillOf = (css, tag, attrs) => {
  const own = /\bfill="(#[0-9a-f]{6})"/i.exec(attrs)?.[1], name = /\bclass="([\w-]+)"/.exec(attrs)?.[1];
  const rule = (selector) => new RegExp(`(?:^|\\}|>)\\s*${selector}\\{fill:(#[0-9a-f]{6})`, "i").exec(css)?.[1];
  return own || (name && (rule(`(?:${tag})?\\.${name}`))) || rule(tag);
};

test("a chip filled up to its progress keeps a contrast of 4.5 for its words on both of its tones, in every role colour", T, async () => {
  const { chip } = await load("chips.mjs");
  const spans = [["Builder"], ["Refuse early #1208", "words"], ["2 of 8 min", "time"]], late = [["Builder"], ["25 min, usually 10", "long"]];
  for (const tone of ["blue", "cyan", "pink", "red", "orange", "green", "yellow", "purple", "gray"]) {
    for (const words of [spans, late]) {
      const { svg } = chip({ words: words.map(([text]) => text).join(" "), spans: words, tone, height: 22, progress: 0.5 });
      const [dark, light] = /<style>([\s\S]*?)<\/style>/.exec(svg)[1].split("@media");
      const body = svg.slice(svg.indexOf("</style>"));
      for (const [scheme, css] of [["dark", dark], ["light", light.slice(light.indexOf("{") + 1)]]) {
        const grounds = [...new Set([...body.matchAll(/<rect\b([^>]*)>/g)].map((hit) => fillOf(css, "rect", hit[1])))];
        assert.equal(grounds.length, 2, `${tone} ${scheme}: the ground and the stronger tone, not ${grounds}`);
        const letters = [...body.matchAll(/<tspan\b([^>]*)>/g)].map((hit) => fillOf(css, "tspan", hit[1]) || fillOf(css, "text", ""));
        for (const ground of grounds) for (const colour of letters) assert.ok(contrast(colour, ground) >= 4.5, `${tone} ${scheme}: ${colour} on ${ground} is ${contrast(colour, ground).toFixed(2)}`);
      }
    }
  }
});

test("a command's raw text shows only in its opened line, control signs removed and cut; without a description it is Background command", T, async () => {
  const raw = `cd /c/Users/someone/scratchpad/w12\x1b[31m && npm test ${"x".repeat(400)}`;
  const list = [command("c1", { command: raw, status: "failed", ended: NOW })];
  for (const surface of ["terminal", "desktop", "vscode"]) {
    const closed = await drawn(list, { surface });
    assert.match(textOf(rowLines(closed)[0]), /Background command/, surface);
    for (const text of [...textsOf(closed), closed.alt]) assert.doesNotMatch(text, /scratchpad|x{20}/, surface);
  }
  const open = textsOf(await drawn(list, { open: "c1" })).join("\n");
  assert.match(open, /cd \/c\/Users\/someone\/scratchpad/);
  assert.doesNotMatch(open, /\x1b|x{200}/);
  const named = await drawn([command("c2", { job: "Watch the checks", command: raw })], {});
  assert.match(textOf(rowLines(named)[0]), /^Command Watch the checks /);
  assert.doesNotMatch(textsOf(named).join(" "), /scratchpad/);
});
