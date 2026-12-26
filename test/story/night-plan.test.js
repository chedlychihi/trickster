// #1415 parts A and C (docs/specs/night-by-the-hour.md, journey night-plan, and -data.md): `story orchestrate --plan`, its
// knobs, the wrap-up line of `--limits` and the one spec read. Real CLI in throwaway projects at a fixed time of day.
const { counted } = require("../helpers/git-count"); // first: before any module that takes execFileSync
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");
const { seedState, cli, ghEnv } = require("../helpers/switch");
const { readySpec } = require("../helpers/spec-ready");
const { fixClock, at } = require("../helpers/fixed-clock");
const { openStore } = require("../../scripts/story/store");
const { addStory } = require("../../scripts/story/stories");
const { appendFact } = require("../../scripts/story/facts");
const { refOf } = require("../../scripts/story/clone");
const { trustDir } = require("../../scripts/lib/main-checkout");

const T = { timeout: 120000 };
const HOUR = 3600000;
const DAY = 24 * HOUR;

/** A project at hh:mm with the night run on until 12:00 (switched on 10 minutes ago) unless `on` is false */
function night(t, hh, mm = 0, { on = true } = {}) {
  const now = fixClock(t, hh, mm);
  const env = {};
  const p = storyProject(t, {}, env);
  Object.assign(env, ghEnv(p.dir));
  if (on) seedState(trustDir(p.main), { nightRun: { value: "12:00", at: new Date(now - 600000).toISOString(), by: "owner" } });
  p.plan = (...args) => p.ok("orchestrate", "--plan", ...args).replace(/\r/g, "");
  p.set = (key, value) => cli(["set", `work.profiles.night.${key}`, value], p.wt, { TRICKSTER_AGENT: "", ...env });
  return p;
}
/** Stories added in this process, each { kind: "other", ...fields }; → their numbers */
let serial = 0;
function add(p, ...stories) {
  const store = openStore(p.main);
  return stories.map(({ title = `Story ${++serial} é`, kind = "other", ...fields }) => {
    store.change((list) => addStory(list, { title, kind }));
    const id = store.read().items.find((item) => item.title === title).id;
    if (Object.keys(fields).length) store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((item) => (item.id === id ? { ...item, ...fields } : item)) } }));
    return id;
  });
}
const fact = (p, ts, data) => appendFact(path.join(p.state, "facts.jsonl"), data, ts);
const switched = (p, ts, to) => fact(p, ts, { kind: "switch-set", by: "owner", data: { by: "owner", name: "nightRun", from: "off", to } });
/** `count` merged stories inside the hours from `start` */
function merges(p, start, count, hours = 2) {
  const clone = openStore(p.main).clone();
  add(p, ...Array.from({ length: count }, () => ({ stage: "done" })))
    .forEach((id, n) => fact(p, start + ((n + 1) * hours * HOUR) / (count + 1), { story: refOf(id, clone), kind: "merged", by: "ship", data: { pr: id } }));
}
/** A night `days` ago from 22:00 to 00:00 with `count` merges */
function pastNight(p, days, count) {
  const start = at(22) - days * DAY;
  switched(p, start, "00:00");
  merges(p, start, count);
}
/** The table rows: [end time, story number, the estimate cell] */
const rows = (out) => [...out.matchAll(/^\|\s*(\d\d:\d\d)\s*\|\s*#(\d+)\b[^|]*\|\s*([^|]*?)\s*\|/gm)].map((m) => [m[1], Number(m[2]), m[3]]);
const planned = (out) => rows(out).map((row) => row[1]);
const line = (out, start) => out.split("\n").find((one) => one.startsWith(start)) || assert.fail(`no "${start}" line:\n${out}`);
const saved = (p) => ["stories.json", "facts.jsonl"].map((name) => fs.readFileSync(path.join(p.state, name), "utf8"));
const limits = (p) => p.ok("orchestrate", "--limits").replace(/\r/g, "");

test("--plan shows the window, end times by the pace, the start order, the pace range, the stock and the limits, and changes nothing", T, (t) => {
  const p = night(t, 9, 30);
  [[3, 2], [2, 4], [1, 6]].forEach(([days, count]) => pastNight(p, days, count)); // 1, 2 and 3 an hour
  const [a, b, c] = add(p, {}, {}, { size: "S" });
  p.ok("line", "after", String(c));
  const before = saved(p);
  const out = p.plan();
  assert.match(out, /^Night until 12:00, wrap up 11:30$/m, out);
  assert.deepEqual(rows(out), [["10:00", c, "default"], ["10:30", a, "default"], ["11:00", b, "default"]], out);
  assert.match(line(out, "Stock: "), /^Stock: 3 ready of 4, plus 1 spares?\b/);
  assert.equal(line(out, "Pace: "), "Pace: 1 to 3 stories an hour, usual 2 (last 3 nights)");
  assert.match(out, /^weekly stop: 85% \(modes\.usageCap\)\nnight run: until 12:00$/m, out);
  assert.deepEqual(saved(p), before);
});

test("--plan reads the last 5 past nights: a moved end is the same night, off ends one, one under an hour is skipped", T, (t) => {
  const p = night(t, 9, 30);
  pastNight(p, 8, 18); // the sixth night back: not read
  [7, 6, 5].forEach((days) => pastNight(p, days, 4));
  const moved = at(22) - 4 * DAY;
  switched(p, moved, "23:00"); switched(p, moved + HOUR / 2, "00:00"); merges(p, moved, 4);
  const stopped = at(22) - 3 * DAY;
  switched(p, stopped, "06:00"); merges(p, stopped, 4); switched(p, stopped + 2 * HOUR, "off");
  const short = at(22) - 2 * DAY;
  switched(p, short, "06:00"); merges(p, short, 6, 0.5); switched(p, short + HOUR / 2, "off");
  assert.equal(line(p.plan(), "Pace: "), "Pace: 2 to 2 stories an hour, usual 2 (last 5 nights)");
});

test("--plan with under 2 past nights counts 1 story an hour, says so and rounds the spares up", T, (t) => {
  const p = night(t, 9, 30);
  pastNight(p, 1, 6);
  const ids = add(p, {}, {}, {});
  p.ok("line", "after", String(ids[2]));
  const out = p.plan();
  assert.match(line(out, "Pace: "), /\b1 story an hour\b/);
  assert.deepEqual(rows(out).slice(0, 2).map((row) => row[0]), ["10:30", "11:30"], out);
  assert.match(line(out, "Stock: "), /^Stock: 3 ready of 2, plus 1 spares?\b/);
});

test("--plan takes tonight's pace after an hour of building with 2 merges", T, (t) => {
  const p = night(t, 9, 30, { on: false });
  const start = at(8);
  seedState(trustDir(p.main), { nightRun: { value: "12:00", at: new Date(start).toISOString(), by: "owner" } });
  switched(p, start, "12:00");
  merges(p, start, 3, 1.5); // 2 an hour
  const ids = add(p, {}, {});
  p.ok("line", "after", String(ids[1]));
  assert.deepEqual(rows(p.plan()).map((row) => row[0]), ["10:00", "10:30"]);
});

test("--plan with too few ready stories names only as many to ask about as fill the gap", T, (t) => {
  const p = night(t, 9, 30);
  const [ready, asked, unspecified, below] = add(p, {}, { needs: "a key é" }, { kind: "feature" }, {});
  p.ok("line", "after", String(unspecified));
  const set = p.set("spare", "0");
  assert.equal(set.status, 0, set.stderr);
  const stock = line(p.plan(), "Stock: ");
  assert.match(stock, /^Stock: 1 ready of 2\b.*ask about/);
  assert.deepEqual([...stock.matchAll(/#(\d+)/g)].map((m) => Number(m[1])), [asked], `not #${ready}, #${unspecified}, #${below}: ${stock}`);
});

test("--plan never lists a story with an open question in the table", T, (t) => {
  const p = night(t, 9, 30);
  const [asked, ready] = add(p, { needs: "a key é" }, {});
  p.ok("line", "after", String(ready));
  assert.deepEqual(planned(p.plan()), [ready], `#${asked} is asked about, never planned`);
});

test("--plan does not start a story longer than the time left: a smaller ready one goes first", T, (t) => {
  const p = night(t, 10, 30); // 60 minutes to the wrap-up
  const [long, small, waiter] = add(p, { size: "L" }, { size: "S" }, {});
  p.ok("set", String(waiter), "--after", String(long)); // puts the long one first in the start order
  p.ok("line", "after", String(waiter));
  const listed = planned(p.plan());
  assert.equal(listed[0], small, `${listed}`);
  assert.ok(!listed.includes(long), `#${long} is too long: ${listed}`);
});

test("the night knobs spare, wrapUp and from and --until shape the plan; wrong values are refused", T, (t) => {
  const p = night(t, 8, 0, { on: false });
  const [id] = add(p, {});
  p.ok("line", "after", String(id));
  for (const [key, value] of [["spare", "100"], ["wrapUp", "60"], ["from", "01:00"]]) { const done = p.set(key, value); assert.equal(done.status, 0, `${key}: ${done.stderr}`); }
  for (const [key, value] of [["spare", "abc"], ["wrapUp", "-1"], ["from", "25:00"]]) assert.notEqual(p.set(key, value).status, 0, `${key} ${value}`);
  const out = p.plan("--until", "11:00");
  assert.match(out, /^Night until 11:00, wrap up 10:00$/m, out);
  assert.match(line(out, "Stock: "), /^Stock: 1 ready of 2, plus 2 spares?\b/);
});

test("--limits prints the wrap-up line in the last minutes of a night, none before them or with the night off", T, (t) => {
  const p = night(t, 11, 45);
  assert.match(limits(p), /^night: wrap up from 11:30: start nothing new; merge, report, questions$/m);
  seedState(trustDir(p.main), {});
  assert.doesNotMatch(limits(p), /wrap up/, "night off");
  process.env.FIXED_NOW_MS = String(at(11)); // later children run at 11:00; the first fixClock restores it
  seedState(trustDir(p.main), { nightRun: { value: "12:00", at: new Date(at(9)).toISOString(), by: "owner" } });
  const early = limits(p);
  assert.match(early, /^night run: until 12:00$/m);
  assert.doesNotMatch(early, /wrap up/, "before the last 30 minutes");
});

test("--ready reads the specs once for all stories, its rows unchanged", T, (t) => {
  const p = storyProject(t);
  const [one, two, three] = add(p, { kind: "feature" }, { kind: "feature" }, { kind: "feature" });
  p.ok("line", "after", String(three));
  for (const id of [one, two]) readySpec(p, id, { parts: { Touches: `- \`src/s${id}.js\`` } });
  const { value, starts } = counted(() => require("../../scripts/story/ready-list").lines(openStore(p.main)));
  assert.deepEqual(value.slice(0, 3).map((row) => row.replace(/^.*\): /, "")), ["ready", "ready", "trickster writes its spec first"]);
  const reads = starts.filter((args) => args.includes("for-each-ref") && args.some((arg) => arg.includes("committerdate")));
  assert.equal(reads.length, 1, `${reads.length} reads of the branches for 3 stories`);
});
