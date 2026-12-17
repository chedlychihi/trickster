// Helpers of the check log tests (docs/specs/new-dashboard-data.md, #947 job B): a lane that prints in steps and waits on gate
// files the test opens (never a timed wait), a check run started in the background and stopped after the test, the record
// of the run, and the log address. The interface pinned: GET /api/checks/<id>/log/<n>?from=<byte> -> { text, next, running }.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { ROOT } = require("./project");
const { fixture, seed, put } = require("./lanes");
const { serve, ask, json, until } = require("./dashboard-live");

/** The secret shapes the scrub knows, built from parts so this repo's own scan stays quiet */
const SECRET = { key: ["sk", "-", "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6"].join(""), begin: ["-----BEGIN ", "PRIVATE ", "KEY-----"].join(""), end: ["-----END ", "PRIVATE ", "KEY-----"].join("") };

/** A project whose lane A runs `steps`: { out: text } | { gate: name } | { rep: text, times: n }; ends with `code` */
function slowLane(t, steps, { code = 0, env = {} } = {}) {
  const p = fixture(t);
  const gates = (name) => path.join(p.dir, `gate-${name}`);
  const resolved = steps.map((one) => (one.gate ? { gate: gates(one.gate) } : one));
  put(p.wt, "A.js", `const fs = require("node:fs");
const steps = ${JSON.stringify(resolved)};
const limit = Date.now() + 100000;
(async () => {
  for (const one of steps) {
    if (one.out !== undefined) process.stdout.write(one.out);
    else if (one.rep !== undefined) for (let n = 0; n < one.times; n += 1) await new Promise((done) => process.stdout.write(one.rep, done));
    else while (!fs.existsSync(one.gate) && Date.now() < limit) await new Promise((done) => setTimeout(done, 25));
  }
  process.exitCode = ${code};
})();
`);
  seed(p);
  return Object.assign(p, { open: (name) => fs.writeFileSync(gates(name), "go"), env });
}

/** The check of lane A in the background: { done: Promise<exit code>, output() }; stopped after the test */
function startCheck(t, p) {
  const child = spawn(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "check", "--lane", "A"], { cwd: p.wt, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...p.env }, timeout: 120000 });
  let text = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => { text += chunk; });
  const done = new Promise((resolve) => child.on("close", (code) => resolve(code)));
  t.after(async () => { try { child.kill("SIGKILL"); } catch { /* gone */ } await done; });
  return { child, done, output: () => text };
}

const checksDir = (p) => path.join(p.state, "checks");
const record = (p, id) => JSON.parse(fs.readFileSync(path.join(checksDir(p), `${id}.json`), "utf8"));
const logsOf = (p) => (fs.existsSync(checksDir(p)) ? fs.readdirSync(checksDir(p)).filter((name) => name.endsWith(".log")) : []);
const recordsOf = (p) => (fs.existsSync(checksDir(p)) ? fs.readdirSync(checksDir(p)).filter((name) => name.endsWith(".json")) : []);

/** Waits until lane A runs in the run's record and returns { id, n } (n: the place of lane A in the record) */
async function running(p) {
  let found;
  await until(() => {
    const name = recordsOf(p)[0];
    if (!name) return false;
    try { const run = record(p, name.slice(0, -5)); const n = run.lanes.findIndex((lane) => lane.name === "A" && lane.status === "running"); if (n >= 0) found = { id: name.slice(0, -5), n }; } catch { /* mid-write */ }
    return Boolean(found);
  }, 60000);
  return found;
}

/** The record of the finished run: { id, n, run } */
async function finished(p, started) {
  await started.done;
  const id = recordsOf(p)[0].slice(0, -5);
  const run = record(p, id);
  return { id, n: run.lanes.findIndex((lane) => lane.name === "A"), run };
}

/** One read of the log address */
async function pieceOf(dashboard, { id, n }, from = 0) { const answer = await ask(dashboard, `/api/checks/${id}/log/${n}?from=${from}`); return { status: answer.status, ...json(answer) }; }

/** Reads piece by piece until `stop(all text)` or the part ended and nothing is new; { text, next, running } of all pieces joined */
async function follow(dashboard, where, { from = 0, text = "", until: stop = () => false, ms = 60000 } = {}) {
  let next = from, all = text, live = true;
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const piece = await pieceOf(dashboard, where, next);
    if (piece.status !== 200) throw new Error(`log read answered ${piece.status}`);
    all += piece.text; next = piece.next; live = piece.running;
    if (stop(all) || (!live && !piece.text)) break;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return { text: all, next, running: live };
}

module.exports = { SECRET, slowLane, startCheck, checksDir, record, recordsOf, logsOf, running, finished, pieceOf, follow, serve, ask, json, until };
