// Picture steps (docs/specs/picture-steps.md, story #670), Test plan 3 and 5 for the shooter: `trickster shot <url> <out.png>
// --steps <file.json>` against the fake browser (test/helpers/fake-browser.js answers the step calls) and shoot.js, which
// takes the steps over IPC (`child.send({ steps: [stepsOfUrl0, …] })` after the start, never in argv) and answers
// { pictures: [base64|null], errors: [string|null], notes } with a failed page as null and its error.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { fakeBrowser, PNG } = require("../helpers/fake-browser");
const { until } = require("../helpers/dashboard-live");

const BIN = path.join(ROOT, "bin", "trickster.js");
const SHOOT = path.join(ROOT, "scripts", "lanes", "shoot.js");
const URL = "http://127.0.0.1:9/board";
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; } };

function tempDir(t, name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `picture steps é ${name} `));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return dir;
}
/** A work folder, its own temp folder and the fake browser (its pids are killed after) */
function setup(t, options) {
  const work = tempDir(t, "work"), tmp = tempDir(t, "temp"), fakes = tempDir(t, "fake");
  const fake = fakeBrowser(fakes, options);
  t.after(fake.kill);
  return { work, tmp, fake, env: { ...process.env, TRICKSTER_BROWSER: fake.file, TEMP: tmp, TMP: tmp, TMPDIR: tmp } };
}
const shot = (cwd, env, args) => spawnSync(process.execPath, [BIN, "shot", ...args], { cwd, env, encoding: "utf8", windowsHide: true, timeout: 30000 });
const stepsFile = (dir, content) => { const file = path.join(dir, "steps.json"); fs.writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content)); return file; };
async function stopped(fake) {
  for (const { pid } of fake.calls()) await until(() => !alive(pid), 30000).catch(() => {});
  for (const { pid } of fake.calls()) assert.equal(alive(pid), false, `browser ${pid} stopped`);
}

// ---------- 5. Refusals before a browser starts

const REFUSALS = [
  ["a missing steps file", (dir) => path.join(dir, "nowhere.json"), (file) => file],
  ["a steps file that is not JSON", (dir) => stepsFile(dir, "[{click:"), () => /JSON/],
  ["a steps file that holds no list", (dir) => stepsFile(dir, { click: "a" }), () => /must be a list/],
  ["a bad step in the file", (dir) => stepsFile(dir, [{ key: "F13" }]), () => 'steps[0]: unknown key "F13"'],
  ["a step of two kinds in the file", (dir) => stepsFile(dir, [{ click: "a" }, { click: "b", key: "Enter" }]), () => /steps\[1\]: .*exactly one/],
];
for (const [name, make, expected] of REFUSALS) {
  test(`shot --steps: refuses ${name}, exit 1, no browser started, no picture`, (t) => {
    const { work, env, fake } = setup(t);
    const file = make(work);
    const run = shot(work, env, [URL, "board.png", "--steps", file]);
    assert.equal(run.status, 1, run.stdout + run.stderr);
    const want = expected(file);
    if (want instanceof RegExp) assert.match(run.stderr, want); else assert.ok(run.stderr.includes(want), run.stderr);
    assert.deepEqual(fake.calls(), [], "the browser never started");
    assert.equal(fs.existsSync(path.join(work, "board.png")), false);
  });
}

test("shot --steps: a flag without its file is refused with the usage line, no browser started", (t) => {
  const { work, env, fake } = setup(t);
  const run = shot(work, env, [URL, "board.png", "--steps"]);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /usage: trickster shot .*--steps <file\.json>/);
  assert.deepEqual(fake.calls(), []);
});

// ---------- 3 and value 3: the picture path, a failed step

test("shot --steps: runs the steps in one DevTools session, measures the height after them, captures the picture over the pipe", async (t) => {
  const { work, tmp, env, fake } = setup(t, { height: 2400 });
  const run = shot(work, env, [URL, "board.png", "--width", "800", "--steps", stepsFile(work, [{ click: "summary" }, { waitMs: 0 }])]);
  assert.equal(run.status, 0, run.stderr + run.stdout);
  assert.equal(fake.calls().length, 1, "one browser run, no --screenshot run");
  assert.ok(fake.calls()[0].args.includes("--remote-debugging-pipe"));
  assert.equal(fake.flag(fake.calls()[0], "screenshot"), undefined);
  const sent = fake.messages();
  const at = (match, from = 0) => { const found = sent.findIndex((one, index) => index >= from && match(one)); assert.ok(found >= from, `a message after ${from}: ${JSON.stringify(sent.map((one) => one.method))}`); return found; };
  const navigate = at((one) => one.method === "Page.navigate" && one.params.url === URL);
  const lookup = at((one) => one.method === "Runtime.evaluate" && /getBoundingClientRect/.test(one.params.expression), navigate);
  const released = at((one) => one.method === "Input.dispatchMouseEvent" && one.params.type === "mouseReleased", lookup);
  const measure = at((one) => one.method === "Runtime.evaluate" && /scrollHeight/.test(one.params.expression), released);
  const metrics = at((one) => one.method === "Emulation.setDeviceMetricsOverride" && one.params.height === 2400 && one.params.width === 800, measure);
  at((one) => one.method === "Page.captureScreenshot", metrics);
  const out = fs.readFileSync(path.join(work, "board.png"));
  assert.deepEqual(out.subarray(0, 8), PNG);
  assert.match(out.subarray(8).toString(), /^captured .* h=2400$/, "the captured data is the picture");
  await stopped(fake);
  assert.deepEqual(fs.readdirSync(tmp), [], "the temp profile is removed");
});

test("shot --steps: a page with steps [] keeps today's path, a measuring run then the --screenshot run", (t) => {
  const { work, env, fake } = setup(t);
  const run = shot(work, env, [URL, "board.png", "--steps", stepsFile(work, [])]);
  assert.equal(run.status, 0, run.stderr + run.stdout);
  assert.equal(fake.calls().length, 2);
  assert.ok(fake.flag(fake.calls()[1], "screenshot"));
  assert.ok(!fake.messages().some((one) => one.method === "Page.captureScreenshot"));
});

test("shot --steps: a click on a missing element exits 1 naming the step, writes no picture, stops the browser", async (t) => {
  const { work, tmp, env, fake } = setup(t, { elements: "missing" });
  const run = shot(work, env, [URL, "board.png", "--steps", stepsFile(work, [{ waitMs: 0 }, { click: "[data-x]" }])]);
  assert.equal(run.status, 1, run.stdout);
  assert.ok(run.stderr.includes('step 2 (click "[data-x]"): no element'), run.stderr);
  assert.equal(fs.existsSync(path.join(work, "board.png")), false);
  assert.ok(!fake.messages().some((one) => one.method === "Input.dispatchMouseEvent"), "no click without an element");
  await stopped(fake);
  assert.deepEqual(fs.readdirSync(tmp), []);
});

test("shot --steps: a selector the browser refuses exits 1 as an invalid selector", (t) => {
  const { work, env } = setup(t, { elements: "invalid" });
  const selector = '[x="a"]");alert(1)//';
  const run = shot(work, env, [URL, "board.png", "--steps", stepsFile(work, [{ click: selector }])]);
  assert.equal(run.status, 1);
  assert.ok(run.stderr.includes(`step 1 (click ${JSON.stringify(selector)}): invalid selector`), run.stderr);
});

// ---------- 7. shoot.js: steps over IPC, a failed page is null with its error

/** shoot.js shoot with the fake browser; sends the steps over IPC after the start; resolves its answer message */
function shootWith(t, urls, stepsPerUrl, options) {
  const { work, tmp, env, fake } = setup(t, options);
  const browser = { file: process.execPath, args: [fake.file] };
  const argv = [SHOOT, "shoot", work, "-", ...urls];
  const child = spawn(process.execPath, argv, { shell: false, windowsHide: true, stdio: ["ignore", "ignore", "ignore", "ipc"],
    env: { ...env, TRICKSTER_PARENT_PID: String(process.pid), TRICKSTER_SHOT_BROWSER: JSON.stringify(browser) } });
  t.after(() => child.kill("SIGKILL"));
  const answer = new Promise((resolve, reject) => {
    child.on("message", resolve);
    child.on("close", () => reject(new Error("shoot.js ended without an answer"))); // after its message: a settled promise ignores this
  });
  child.send({ steps: stepsPerUrl });
  return { answer, argv, fake, tmp };
}

test("shoot.js: steps arrive over IPC, never in argv; a failed page is null with its error, the others are pictured", { timeout: 60000 }, async (t) => {
  const urls = ["http://127.0.0.1:9/a", "http://127.0.0.1:9/b", "http://127.0.0.1:9/c"];
  const steps = [[], [{ click: "[data-x]" }], [{ waitMs: 0 }]];
  const { answer, argv, fake } = shootWith(t, urls, steps, { elements: "missing" });
  const message = await answer;
  assert.ok(!argv.join(" ").includes("data-x"), "no step in the argument list");
  assert.equal(message.error, undefined, JSON.stringify(message));
  assert.equal(message.pictures.length, 3);
  assert.deepEqual(Buffer.from(message.pictures[0], "base64").subarray(0, 8), PNG, "a page without steps keeps today's path");
  assert.equal(message.pictures[1], null);
  assert.equal(message.errors[1], 'step 1 (click "[data-x]"): no element');
  assert.ok(!message.errors[0] && !message.errors[2], JSON.stringify(message.errors));
  assert.match(Buffer.from(message.pictures[2], "base64").subarray(8).toString(), /^captured http:\/\/127\.0\.0\.1:9\/c h=\d+$/, "a page with steps goes over the pipe");
  await stopped(fake);
});

test("shot --steps: a page taller than the cap is cut at 20000 px and says so on stderr", (t) => {
  const { work, env } = setup(t, { height: 25000 });
  const run = shot(work, env, [URL, "board.png", "--steps", stepsFile(work, [{ waitMs: 0 }])]);
  assert.equal(run.status, 0, run.stderr + run.stdout);
  assert.match(run.stderr, /20000/);
  assert.match(fs.readFileSync(path.join(work, "board.png")).subarray(8).toString(), /h=20000$/);
});
