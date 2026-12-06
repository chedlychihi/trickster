// Fakes for the slots-follow-machine tests (docs/specs/slots-follow-machine.md, part 1): a fake machine, a private lock
// folder with a plain root, live idle holders and the shared sample file. The machine's own load and CPU affinity are
// never read or set. Choices of these tests, not fixed by the spec: `machine(root, { read, wait, heavySlots })` returns
// { free, count, usable, total, busy, line } (busy null when unknown); `read()` returns { usable, cpus } (cpus as
// os.cpus()); `wait` is the sample's ms; the env TRICKSTER_SAMPLE_MS is that wait for code that gets no option (default
// 2000); `machine.json` has `at` in epoch ms.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { cpuClock, share } = require("./fake-cpu");

const rm = (dir) => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } };
const restore = (key, value) => { if (value === undefined) delete process.env[key]; else process.env[key] = value; };

/** os as `state` ({ usable, total, busy }, changed by the test at any time) reports it; the sample wait is 0 ms */
function fakeOs(t, state) {
  const clock = cpuClock(() => state.total, () => share(state.busy));
  t.mock.method(os, "availableParallelism", () => state.usable);
  t.mock.method(os, "cpus", clock);
  const saved = process.env.TRICKSTER_SAMPLE_MS;
  process.env.TRICKSTER_SAMPLE_MS = "0";
  t.after(() => restore("TRICKSTER_SAMPLE_MS", saved));
  return state;
}

/** a `read` for machine(): usable from `state`, cpus advancing by `step()` per call (default: the busy share of state) */
function readOf(state, step = () => share(state.busy)) {
  const clock = cpuClock(() => state.total, step);
  return () => ({ usable: state.usable, cpus: clock() });
}

/** a live idle process holding heavy-<n>.json of `dir` (no start saved: it counts as live); `stop()` ends it */
function holder(t, dir, n, row = {}, children = []) {
  const idle = spawn(process.execPath, ["-e", "setTimeout(() => {}, 120000)"], { shell: false, windowsHide: true, stdio: "ignore" });
  const stop = () => { try { idle.kill("SIGKILL"); } catch { /* gone */ } };
  children.push(idle); t.after(stop);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `heavy-${n}.json`), JSON.stringify({ pid: idle.pid, job: "codex-run", story: n, startedAt: "2026-12-02T10:00:00.000Z", ...row }));
  return { stop, pid: idle.pid };
}

/** a private lock folder (TRICKSTER_LOCKS_DIR) and a plain, non-git root; every holder started is stopped on cleanup */
function locks(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é machine "));
  const saved = process.env.TRICKSTER_LOCKS_DIR;
  process.env.TRICKSTER_LOCKS_DIR = dir;
  const root = path.join(dir, "root");
  fs.mkdirSync(root);
  const children = [];
  t.after(() => { for (const child of children) { try { child.kill("SIGKILL"); } catch { /* gone */ } } restore("TRICKSTER_LOCKS_DIR", saved); rm(dir); });
  const file = path.join(dir, "machine.json");
  return { dir, root, file,
    sample: () => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; } },
    text: () => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null),
    slots: () => fs.readdirSync(dir).filter((name) => /^heavy-\d+\.json$/.test(name)).sort(),
    put: (over = {}) => fs.writeFileSync(file, JSON.stringify({ at: Date.now() - 60000, usable: 20, total: 20, busy: 10, holders: 0, ...over })),
    holder: (n, row = {}) => holder(t, dir, n, row, children) };
}

/** `env` for a real CLI run on a free fake machine (20/20 CPUs, 10% busy, no sample wait): the real machine's load never decides a slot */
function freeEnv(env = process.env) {
  const fake = path.join(__dirname, "fake-cpu.js").replace(/\\/g, "/");
  return { ...env, NODE_OPTIONS: `${env.NODE_OPTIONS || ""} --require "${fake}"`.trim(), FAKE_CPUS: "20/20", FAKE_BUSY: "10", TRICKSTER_SAMPLE_MS: "0" };
}

module.exports = { freeEnv, fakeOs, readOf, locks, holder, rm };
