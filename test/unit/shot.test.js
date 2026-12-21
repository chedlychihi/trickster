// Journey shot (#287, spec 28-11): `trickster shot <url> <out.png> [--width]` pictures a page with the installed Chrome or
// Edge, headless (--headless=new), with an absolute temp profile removed after, the browser stopped by its pid; no
// browser: a clear refusal. Full page (owner 28-11): a first headless pass measures the page's height over DevTools
// (--remote-debugging-pipe), the picture's window gets it (at most 20000 px); --height forces one. Never a real browser: TRICKSTER_BROWSER names a fake (test/helpers/fake-browser.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");
const { browserCommand, takeShot } = require("../../scripts/lib/browser");
const { fakeBrowser, PNG } = require("../helpers/fake-browser");
const { until } = require("../helpers/dashboard-live");
// a stopped process may still be ending under load: poll with a deadline, never check at once (#64)
async function stopped(fake) {
  for (const { pid } of fake.calls()) await until(() => !alive(pid), 30000).catch(() => {});
  for (const { pid } of fake.calls()) assert.equal(alive(pid), false, `browser ${pid} stopped`);
}

const BIN = path.join(ROOT, "bin", "trickster.js");
const NO_BROWSER = "No Chrome or Edge found: screenshots are skipped; install one or set ui.browser";
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; } };

function tempDir(t, name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `trickster shot é ${name} `));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return dir;
}

/** A work folder, its own temp folder (TEMP/TMP/TMPDIR) and the fake browser; the fake's pids are killed after */
function setup(t, options) {
  const work = tempDir(t, "work"), tmp = tempDir(t, "temp"), fakes = tempDir(t, "fake");
  const fake = fakeBrowser(fakes, options);
  t.after(fake.kill);
  const env = { ...process.env, TRICKSTER_BROWSER: fake.file, TEMP: tmp, TMP: tmp, TMPDIR: tmp };
  return { work, tmp, fake, env };
}
const MAX_HEIGHT = 20000;
/** The run that took the picture (the one with --screenshot) */
const pictureCall = (fake) => fake.calls().find((call) => fake.flag(call, "screenshot"));
const shot = (cwd, env, args) => spawnSync(process.execPath, [BIN, "shot", ...args], { cwd, env, encoding: "utf8", windowsHide: true, timeout: 30000 });

test("shot: pictures the url headless (--headless=new) into the out png, at the asked width", { timeout: 60000 }, (t) => {
  const { work, env, fake } = setup(t);
  const run = shot(work, env, ["http://127.0.0.1:9/board", "board.png", "--width", "800"]);
  assert.equal(run.status, 0, run.stderr + run.stdout);
  const out = path.join(work, "board.png");
  assert.deepEqual(fs.readFileSync(out).subarray(0, 8), PNG);
  const call = pictureCall(fake);
  assert.ok(call.args.includes("--headless=new"), call.args.join(" "));
  assert.ok(call.args.includes("http://127.0.0.1:9/board"), call.args.join(" "));
  assert.match(fake.flag(call, "window-size") || "", /^800,\d+$/);
  const target = fake.flag(call, "screenshot");
  assert.ok(path.isAbsolute(target), target);
  assert.equal(fs.realpathSync.native(target), fs.realpathSync.native(out));
});

test("shot: the browser's profile is an absolute folder in the temp folder, removed after", { timeout: 60000 }, (t) => {
  const { work, tmp, env, fake } = setup(t);
  const root = path.join(tmp, "own root"); // trickster's own temp root (#920), here inside this test's temp folder
  const run = shot(work, { ...env, TRICKSTER_TEST_ROOT: root }, ["http://127.0.0.1:9/", "page.png"]);
  assert.equal(run.status, 0, run.stderr + run.stdout);
  const profile = fake.flag(fake.calls()[0], "user-data-dir");
  assert.ok(profile && path.isAbsolute(profile), `an absolute --user-data-dir (${profile})`);
  let near = profile;
  while (!fs.existsSync(near)) near = path.dirname(near);
  const inside = path.relative(fs.realpathSync.native(tmp), fs.realpathSync.native(near));
  assert.ok(!inside.startsWith("..") && !path.isAbsolute(inside), `${profile} is in the temp folder ${tmp}`);
  assert.equal(fs.existsSync(profile), false, "the profile is removed");
  assert.deepEqual(fs.readdirSync(tmp), ["own root"], "nothing left in the temp folder");
  assert.deepEqual(fs.readdirSync(root).flatMap((key) => fs.readdirSync(path.join(root, key))), [], "no run folder left");
});

test("shot: a browser still running after its picture is stopped by its pid", { timeout: 60000 }, async (t) => {
  const { work, env, fake } = setup(t, { hang: true });
  const run = shot(work, env, ["http://127.0.0.1:9/", "page.png"]);
  assert.equal(run.status, 0, `shot ends once the picture is written (${run.signal || run.status}) ${run.stderr}`);
  assert.deepEqual(fs.readFileSync(path.join(work, "page.png")).subarray(0, 8), PNG);
  await stopped(fake);
});

test("shot: the picture's window is as tall as the page, measured first at the asked width (full page)", { timeout: 60000 }, async (t) => {
  const { work, env, fake } = setup(t, { height: 2400 });
  const run = shot(work, env, ["http://127.0.0.1:9/board", "board.png", "--width", "800"]);
  assert.equal(run.status, 0, run.stderr + run.stdout);
  const [measure, picture] = fake.calls();
  assert.ok(measure.args.includes("--remote-debugging-pipe") && measure.args.includes("--headless=new"), measure.args.join(" "));
  assert.equal(fake.flag(measure, "screenshot"), undefined, "the measuring pass takes no picture");
  const sent = fake.messages();
  assert.ok(sent.some((one) => one.method === "Page.navigate" && one.params.url === "http://127.0.0.1:9/board"), JSON.stringify(sent));
  assert.ok(sent.some((one) => one.method === "Emulation.setDeviceMetricsOverride" && one.params.width === 800), "measured at the asked width");
  assert.equal(fake.flag(picture, "window-size"), "800,2400");
  await stopped(fake);
});

test(`shot: a page taller than ${MAX_HEIGHT} px is pictured ${MAX_HEIGHT} px tall`, { timeout: 60000 }, (t) => {
  const { work, env, fake } = setup(t, { height: 50000 });
  const run = shot(work, env, ["http://127.0.0.1:9/", "page.png", "--width", "800"]);
  assert.equal(run.status, 0, run.stderr + run.stdout);
  assert.equal(fake.flag(pictureCall(fake), "window-size"), `800,${MAX_HEIGHT}`);
});

test("shot: --height forces the window height, with no measuring pass", { timeout: 60000 }, (t) => {
  const { work, env, fake } = setup(t, { height: 2400 });
  const run = shot(work, env, ["http://127.0.0.1:9/", "page.png", "--width", "800", "--height", "700"]);
  assert.equal(run.status, 0, run.stderr + run.stdout);
  assert.equal(fake.calls().length, 1, "one browser run");
  assert.equal(fake.flag(pictureCall(fake), "window-size"), "800,700");
});

test("shot: a page whose height cannot be measured is pictured 1000 px tall, with a note", { timeout: 60000 }, (t) => {
  const { work, env, fake } = setup(t, { height: 0 });
  const run = shot(work, env, ["http://127.0.0.1:9/", "page.png", "--width", "800"]);
  assert.equal(run.status, 0, run.stderr + run.stdout);
  assert.equal(fake.flag(pictureCall(fake), "window-size"), "800,1000");
  assert.match(run.stderr, /the page height was not measured \(.+\): 1000 px/);
});

test("shot: a browser that writes no picture in time is stopped and named, no picture", { timeout: 60000 }, async (t) => {
  const { work, env, fake } = setup(t, { hang: true, picture: false });
  const out = path.join(work, "page.png");
  const done = await takeShot(browserCommand(env), "http://127.0.0.1:9/", out, { height: 700, env, waitMs: 1500 });
  assert.match(done.error || "", /no picture of http:\/\/127\.0\.0\.1:9\/ within 1\.5s/);
  assert.equal(fs.existsSync(out), false);
  await stopped(fake);
});

test("shot: ui.browser names the browser; one that does not start is refused naming its path", { timeout: 60000 }, (t) => {
  const missing = path.join(tempDir(t, "nothing"), "my chrome.exe");
  const p = project(t, { config: minimalConfig({ ui: { browser: missing } }) });
  const env = { ...process.env };
  delete env.TRICKSTER_BROWSER;
  const run = shot(p.wt, env, ["http://127.0.0.1:9/", "page.png", "--height", "700"]);
  assert.notEqual(run.status, 0);
  assert.ok(run.stderr.includes(`the browser did not start (${missing})`), run.stderr);
  assert.equal(fs.existsSync(path.join(p.wt, "page.png")), false);
});

test("shot: no Chrome or Edge on the machine is refused with the way out, no picture", { timeout: 60000 }, (t) => {
  const empty = tempDir(t, "no browser"), work = tempDir(t, "work"), tmp = tempDir(t, "temp");
  // nowhere to find a browser: no PATH entry, no Program Files, no LocalAppData, no TRICKSTER_BROWSER
  const env = { PATH: empty, ProgramFiles: empty, "ProgramFiles(x86)": empty, ProgramW6432: empty, LOCALAPPDATA: empty,
    SystemRoot: process.env.SystemRoot || "", TEMP: tmp, TMP: tmp, TMPDIR: tmp };
  const run = shot(work, env, ["http://127.0.0.1:9/", "page.png"]);
  assert.notEqual(run.status, 0);
  assert.ok((run.stderr + run.stdout).includes(NO_BROWSER), run.stderr + run.stdout);
  assert.equal(fs.existsSync(path.join(work, "page.png")), false);
});

test("shot: the installed Chrome is found first, Edge when there is no Chrome", (t) => {
  const { findBrowser } = require("../../scripts/lib/browser");
  const dir = tempDir(t, "installed");
  const place = (file) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, ""); fs.chmodSync(file, 0o755); return file; };
  const win = process.platform === "win32";
  const env = win ? { PATH: dir, ProgramFiles: path.join(dir, "pf"), "ProgramFiles(x86)": path.join(dir, "pf86"), LOCALAPPDATA: path.join(dir, "local") }
    : { PATH: path.join(dir, "bin") };
  // Edge in the first folder searched, Chrome in the last: Chrome still wins
  const edge = place(win ? path.join(dir, "pf", "Microsoft", "Edge", "Application", "msedge.exe") : path.join(dir, "bin", "microsoft-edge"));
  assert.equal(fs.realpathSync.native(findBrowser(env)), fs.realpathSync.native(edge));
  const chrome = place(win ? path.join(dir, "local", "Google", "Chrome", "Application", "chrome.exe") : path.join(dir, "bin", "google-chrome"));
  assert.equal(fs.realpathSync.native(findBrowser(env)), fs.realpathSync.native(chrome));
});

test("shot: the agent-traps rule says never start a browser yourself, use trickster shot", () => {
  const text = fs.readFileSync(path.join(ROOT, "rules", "agent-traps.md"), "utf8");
  const trap = text.split("\n- ").find((line) => /never start a browser yourself/i.test(line));
  assert.ok(trap, "a trap line: never start a browser yourself");
  assert.match(trap, /trickster shot/);
  assert.match(trap, /--height/);
});
