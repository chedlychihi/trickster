// #1086 (docs/specs/story-pictures.md, Spec value 4, Test plan "Journey story-pictures-end"): seven days after a story is
// done or dropped the daily upkeep removes its working pictures (list and folder) and nothing else.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { inbox, story } = require("../helpers/inbox-work");
const { daily } = require(path.join(ROOT, "scripts", "story", "daily.js"));

const DAY = 86400000;
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(12)]);

/** A story finished `days` ago (kind "done" or "wont-do"), or open with `days` null */
function ended(id, days, kind = "done") {
  if (days === null) return story(id, { kind: "feature", stage: "todo" });
  const at = new Date(Date.now() - days * DAY).toISOString();
  return story(id, { kind: "feature", stage: "done", doneAt: at, resolution: { kind, at, by: "you" } });
}

/** items with `shots[id]` = [[label, by]] stored as real files; `p.file[id][label]` is each one's path */
function board(t, items, shots, config = {}) {
  const p = inbox(t, items, { config });
  const dir = path.join(p.state, "pictures");
  fs.mkdirSync(dir, { recursive: true });
  const data = p.saved();
  p.file = {};
  let count = 0;
  for (const item of data.items) {
    p.file[item.id] = {};
    item.pictures = (shots[item.id] || []).map(([label, by = "claude", same]) => {
      const file = same || path.join(dir, `shot-${++count}.png`);
      fs.writeFileSync(file, PNG);
      p.file[item.id][label ?? "none"] = file;
      return { path: file, by, at: new Date(Date.now() - 20 * DAY).toISOString(), ...(label === null ? {} : { label }) };
    });
  }
  fs.writeFileSync(p.file.list = path.join(p.state, "stories.json"), JSON.stringify(data, null, 2));
  p.ran = () => fs.writeFileSync(path.join(p.state, "cleanup-ran.json"), JSON.stringify({ at: "2026-01-01T00:00:00.000Z" }));
  p.upkeep = (now = Date.now()) => { fs.rmSync(path.join(p.state, "upkeep-day.json"), { force: true }); return daily(p.main, { now }); };
  p.labels = (id) => p.item(id).pictures.map((one) => one.label ?? "none");
  p.there = (id, label) => fs.existsSync(p.file[id][label]);
  return p;
}

test("after seven days only the agents' working pictures go, list and folder; open, reopened and younger stories keep all", { timeout: 120000 }, (t) => {
  const kept = [["Target: cart"], ["Before: cart"], ["After: cart"], ["Lesson: keep the total é"], [null], ["draft: lower case"], ["Drafts: plural"], ["Draft: typed by the user", "you"]];
  const work = [["Draft: cart"], ["Critic: total is cut off"]];
  const p = board(t, [ended(1, 8), ended(2, 8, "wont-do"), ended(3, 3), ended(4, null), ended(5, 3)], { 1: [...kept, ...work], 2: work, 3: work, 4: work, 5: work });
  p.ran();
  p.upkeep();
  for (const id of [1, 2]) for (const [label] of work) {
    assert.ok(!p.labels(id).includes(label), `#${id} ${label} left the list`);
    assert.ok(!p.there(id, label), `#${id} ${label} left the folder`);
  }
  for (const [label] of kept) assert.ok(p.labels(1).includes(label ?? "none") && p.there(1, label ?? "none"), `${label ?? "unlabelled"} stays`);
  const whole = (id) => work.forEach(([label]) => assert.ok(p.labels(id).includes(label) && p.there(id, label), `#${id} keeps ${label}`));
  for (const id of [3, 4, 5]) whole(id);
  const reopen = p.cli(["reopen", "5", "not right yet é"]);
  assert.equal(reopen.status, 0, reopen.stderr);
  p.upkeep(Date.now() + 10 * DAY);
  whole(5);
});

test("a file another story still lists stays in the folder", { timeout: 120000 }, (t) => {
  const p = board(t, [ended(1, 8), ended(2, null)], { 1: [["Draft: shared"], ["Draft: own"]] });
  const data = p.saved();
  data.items[1].pictures = [data.items[0].pictures[0]];
  fs.writeFileSync(p.file.list, JSON.stringify(data, null, 2));
  p.ran();
  p.upkeep();
  assert.ok(!p.there(1, "Draft: own"), "the story's own working picture goes");
  assert.ok(p.there(1, "Draft: shared"), "the shared file stays");
  assert.equal(p.item(2).pictures.length, 1);
});

test("nothing goes before the clone's first cleanup nor with cleanup off", { timeout: 120000 }, (t) => {
  const p = board(t, [ended(1, 8)], { 1: [["Draft: cart"]] });
  p.upkeep();
  assert.ok(p.there(1, "Draft: cart"), "no first cleanup yet");
  p.ran();
  const config = path.join(p.main, "trickster.config.json");
  const before = fs.readFileSync(config, "utf8");
  fs.writeFileSync(config, JSON.stringify({ ...JSON.parse(before), work: { default: "normal", profiles: { normal: { cleanup: "off" } } } }));
  p.upkeep();
  assert.ok(p.there(1, "Draft: cart"), "cleanup is off");
  fs.writeFileSync(config, before);
  p.upkeep();
  assert.ok(!p.there(1, "Draft: cart"), "then it goes");
});

test("a crash after the list changed is finished by the next run; a file removed by hand breaks nothing; a linked folder stays", { timeout: 120000 }, (t) => {
  const p = board(t, [ended(1, 8), ended(2, null)], { 1: [["Draft: by hand"], ["Draft: left"]] });
  const data = p.saved();
  const left = data.items[0].pictures.pop(); // the list changed, the file is still there
  data.items[0].picturesGone = [left.path];
  const outside = path.join(p.dir, "outside é");
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, "mine.png"), PNG);
  const link = path.join(p.state, "pictures", "linked");
  fs.symlinkSync(outside, link, "junction");
  data.items[0].pictures.push({ path: path.join(link, "mine.png"), by: "claude", at: data.items[0].pictures[0].at, label: "Draft: through a link" });
  fs.writeFileSync(p.file.list, JSON.stringify(data, null, 2));
  fs.rmSync(p.file[1]["Draft: by hand"]);
  p.ran();
  p.upkeep();
  assert.ok(!fs.existsSync(left.path), "the file left over goes");
  assert.equal(p.item(1).picturesGone, undefined);
  assert.deepEqual(p.item(1).pictures, []);
  assert.ok(fs.existsSync(path.join(outside, "mine.png")), "nothing is deleted through a link");
});
