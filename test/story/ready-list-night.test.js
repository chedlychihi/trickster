// #1415 (docs/specs/night-by-the-hour.md): `story orchestrate --ready` with the usual night, the hours of a night run, and
// a risky story by day. Throwaway projects; the time of day is openStore's `now`. The other rows: ready-list.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { storyProject } = require("../helpers/story-mgmt");
const { seedState, entry, ghEnv } = require("../helpers/switch");
const { readySpec } = require("../helpers/spec-ready");
const { openStore } = require("../../scripts/story/store");
const { addStory } = require("../../scripts/story/stories");
const { appendFact } = require("../../scripts/story/facts");
const { refOf } = require("../../scripts/story/clone");
const { lines } = require("../../scripts/story/ready-list");
const { trustDir } = require("../../scripts/lib/main-checkout");

const T = { timeout: 120000 };
const HOUR = 3600000;

function world(t) {
  const env = {};
  const p = storyProject(t, {}, env);
  Object.assign(env, ghEnv(p.dir));
  return p;
}
/** `count` docs stories whose first round is answered, added in one write; → their numbers */
function add(p, count) {
  const mark = { at: new Date().toISOString(), by: "claude", type: "decision", kind: "decision", source: "é", text: "é", firstRound: true };
  const store = openStore(p.main);
  const before = new Set(store.read().items.map((item) => item.id));
  const done = store.change((list) => {
    let next = list;
    for (let n = 0; n < count; n += 1) next = addStory(next, { title: `Story ${before.size + n + 1} é`, kind: "docs" }).list;
    return { status: 200, list: { ...next, items: next.items.map((item) => (before.has(item.id) ? item : { ...item, log: [mark] })) } };
  });
  assert.equal(done.error, undefined);
  return store.read().items.map((item) => item.id).filter((id) => !before.has(id));
}
/** `count` stories merged at hh:00 on the day `days` before the day of `now` */
function merged(p, now, days, count, hh = 3) {
  const at = new Date(now);
  at.setDate(at.getDate() - days);
  at.setHours(hh, 0, 0, 0);
  const clone = openStore(p.main).clone();
  for (const id of add(p, count)) appendFact(path.join(p.state, "facts.jsonl"), { story: refOf(id, clone), kind: "merged", by: "ship", data: { pr: id } }, at.getTime());
}
/** `count` ready stories above the line, added before any merged one */
function ready(p, count) {
  add(p, count);
  p.ok("line", "after", String(count));
}
const listed = (p, now) => lines(openStore(p.main, { now: () => now }));

test("--ready says before the counts what a usual night merges: the middle of the last 5 days with a merge before the morning, today left out", T, (t) => {
  const p = world(t);
  const now = new Date().setHours(14, 0, 0, 0);
  ready(p, 2);
  [[1, 4], [3, 5], [4, 3], [5, 2], [6, 1], [7, 9], [8, 9]].forEach(([days, count]) => merged(p, now, days, count));
  merged(p, now, 2, 10, 15); // after the morning: day 2 is no night
  merged(p, now, 0, 8); // today
  const out = listed(p, now);
  assert.equal(out.at(-2), "A usual night merges 3: 2 ready, 1 short", out.join("\n"));
});

test("--ready takes 12 for a usual night when none was measured, and says so", T, (t) => {
  const p = world(t);
  ready(p, 2);
  const out = listed(p, Date.now());
  assert.equal(out.at(-2), "A usual night merges 12 (default: no night measured): 2 ready, 10 short", out.join("\n"));
});

test("--ready gives hours and spares only while a night run is on", T, (t) => {
  const p = world(t);
  const night = entry("12:00");
  const end = new Date(night.at).setHours(12, 0, 0, 0);
  const now = (end > Date.parse(night.at) ? end : end + 24 * HOUR) - 6 * HOUR; // 06:00 of the night's last day
  ready(p, 4);
  merged(p, now, 1, 3);
  merged(p, now, 2, 4); // usual: 3.5 rounds down to 3, so one story every 4 hours of 00:00 to 12:00
  seedState(trustDir(p.main), { nightRun: night });
  const on = listed(p, now);
  assert.match(on[0], /\bready\b.*done about 10:00.*no spec needed/, on.join("\n"));
  for (const row of on.slice(1, 4)) assert.match(row, /\bready\b.*\bspare\b/, on.join("\n"));
  assert.equal(on.at(-2), "A usual night merges 3: 4 ready, 0 short", on.join("\n"));
  seedState(trustDir(p.main), {});
  const off = listed(p, now);
  assert.doesNotMatch(off.join("\n"), /done about|\bspare\b/);
  assert.equal(off.at(-2), on.at(-2), "the usual-night line stays by day");
});

test("--ready by day reads a risky story by its spec: agreed is ready, without a yes it asks, never left out", T, (t) => {
  const p = world(t);
  for (const title of ["Agreed é", "No yes é", "No spec é"]) p.ok("add", title, "--kind", "feature");
  p.ok("line", "after", "3");
  const spec = readySpec(p, 1, { parts: { Touches: "- `src/s1.js`" } });
  readySpec(p, 2, { owner: null, parts: { Touches: "- `src/s2.js`" } });
  const read = openStore(p.main).record({ story: 1, kind: "critiqued", data: { branch: spec.branch, commit: spec.sha, spec: spec.file, pass: "builder", findings: 0 } });
  assert.equal(read.error, undefined);
  const done = openStore(p.main).change((list) => ({ status: 200, list: { ...list, items: list.items.map((item) => ({ ...item, route: { path: "risky" } })) } }));
  assert.equal(done.error, undefined);
  const out = listed(p, Date.now());
  assert.match(out[0], /: ready$/, out.join("\n"));
  assert.match(out[1], /needs your answer: .*docs\/specs\/ready-2\.md/, out.join("\n"));
  assert.match(out[2], /needs your answer: questions wait for you/, out.join("\n"));
  assert.doesNotMatch(out.join("\n"), /left out/);
});

test("the start check is for each story right before its build: first what can go, then what merged since; a cut is asked", T, () => {
  const line = fs.readFileSync(path.join(ROOT, "skills", "orchestrate", "plan.md"), "utf8").split("\n").find((one) => one.startsWith("- Start check")) || "";
  assert.doesNotMatch(line, /next three/);
  assert.match(line, /right before[\s\S]*\bcan go\b[\s\S]*merged since/);
  assert.match(line, /\bcut\b[^.;]*\bask|\bask[^.;]*\bcut\b/);
});
