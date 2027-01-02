// Journey usage-limits (#1417, #1491, docs/specs/one-away.md "Run limit"): modes.usageCap is the weekly stop the owner sets;
// a run of Away also has its own limit, the usage at its start plus 12.5, never past the weekly stop; a cap in the start
// phrase is that run's only. The real chat hook and CLI in throwaway projects.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { chatProject } = require("../helpers/switch-chat");
const { cli, ghEnv, seedAway } = require("../helpers/switch");

const said = (p, prompt) => { const done = p.say(prompt); assert.equal(done.status, 0, `${prompt}: ${done.stderr}`); return done.context; };
const trickster = (p, args, cwd = p.wt, env = {}) => cli(args, cwd, { TRICKSTER_AGENT: "", ...ghEnv(p.dir), ...env });
const linesOf = (run) => run.stdout.split(/\r?\n/).filter(Boolean);
/** what `story orchestrate --limits` prints, the whole of it */
const limits = (p, cwd) => { const run = trickster(p, ["story", "orchestrate", "--limits"], cwd); assert.equal(run.status, 0, run.stdout + run.stderr); return linesOf(run); };
const set = (p, ...args) => { const run = trickster(p, ["set", ...args]); assert.equal(run.status, 0, `set ${args.join(" ")}: ${run.stderr}`); };
const STOP = (value) => `weekly stop: ${value} (modes.usageCap)`;

/** the clone's own weekly stop, or undefined */
const capOf = (p) => { const file = path.join(p.trust, "settings.json"); return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8"))["modes.usageCap"]?.value : undefined; };

test("refuses `set` of a weekly stop under 50, and an agent's `set`", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  const low = trickster(p, ["set", "modes.usageCap", "49"]);
  assert.equal(low.status, 1, low.stdout);
  assert.match(low.stderr, /modes\.usageCap: a whole number from 50 to 100, or off/);
  const agent = trickster(p, ["set", "modes.usageCap", "100"], p.wt, { TRICKSTER_AGENT: "builder" });
  assert.equal(agent.status, 1, agent.stdout);
  assert.match(agent.stderr, /only the owner/);
  assert.equal(capOf(p), undefined);
});

/** what `--limits --used n` prints */
const used = (p, n) => { const run = trickster(p, ["story", "orchestrate", "--limits", ...(n === undefined ? [] : ["--used", String(n)])]); assert.equal(run.status, 0, run.stdout + run.stderr); return run.stdout; };
const runFile = (p) => path.join(p.state, "away-run.json");
const first = (p) => JSON.parse(fs.readFileSync(runFile(p), "utf8")).used;
const LIMIT = (limit, from, stop = "85%") => `run limit: ${limit}% (${from}% used at start + 12.5; weekly stop ${stop})`;

test("limits a run to the usage at its start plus 12.5, and says so in every --limits after", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  seedAway(p.main);
  assert.ok(used(p, 39).includes(LIMIT(52, 39)), used(p, 39));
  assert.ok(used(p).includes(LIMIT(52, 39)), "without --used");
  assert.equal(first(p), 39);
});

test("never passes the weekly stop: 80 used stops at 85, and at 100 with the stop off", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  seedAway(p.main);
  assert.ok(used(p, 80).includes(LIMIT(85, 80)), used(p));
  fs.rmSync(runFile(p));
  set(p, "modes.usageCap", "off");
  assert.ok(used(p, 95).includes(LIMIT(100, 95, "off")), used(p));
});

test("keeps the run's first reading, never raised; a lower one (the weekly reset) replaces it", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  seedAway(p.main);
  used(p, 39);
  assert.ok(used(p, 60).includes(LIMIT(52, 39)));
  assert.equal(first(p), 39);
  assert.ok(used(p, 2).includes(LIMIT(15, 2)), used(p));
  assert.equal(first(p), 2);
});

test("takes a new first reading for the next run: the last run's never carries over", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  said(p, "away");
  used(p, 39);
  said(p, "back");
  said(p, "away");
  assert.ok(used(p, 60).includes(LIMIT(72.5, 60)), used(p));
});

test("says once that only the weekly stop applies when the usage was never read", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  seedAway(p.main);
  assert.ok(used(p).includes("run limit: usage not read, only the weekly stop applies"), used(p));
});

test("takes a run's cap from the start phrase in place of the run limit and leaves the setting alone", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  said(p, "night run until 12:00, cap 90%");
  assert.match(used(p, 39), /run limit: 90%/);
  assert.match(used(p), /^weekly stop: 85% \(modes\.usageCap\)/m);
  assert.equal(capOf(p), undefined);
  said(p, "back");
  assert.doesNotMatch(used(p), /run limit/);
});

test("the owner turns the weekly stop off, to a number and back to the team's value, on this clone only", { timeout: 180000 }, (t) => {
  const p = chatProject(t, { modes: { usageCap: 70 } });
  const config = () => fs.readFileSync(path.join(p.main, "trickster.config.json"), "utf8");
  const committed = config();
  assert.equal(limits(p)[0], STOP("70%"), "the committed team value with no clone entry");
  set(p, "modes.usageCap", "off");
  assert.equal(limits(p)[0], STOP("off"));
  const other = path.join(p.dir, "zweiter Klön");
  gitIn(p.dir, "clone", "-q", p.main, other);
  assert.equal(limits(p, other)[0], STOP("70%"), "a second clone keeps the team's stop");
  set(p, "modes.usageCap", "60");
  assert.equal(limits(p)[0], STOP("60%"));
  set(p, "--unset", "modes.usageCap");
  assert.equal(limits(p)[0], STOP("70%"));
  assert.equal(config(), committed);
});
