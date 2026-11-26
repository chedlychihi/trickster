// Target compare (docs/specs/target-compare.md, story #24): the config keys ui.reference and ui.files with the httpUrl
// rule, isScreenChange and readTargets (scripts/lib/ui-targets.js), and shoot.js's measure mode with a fake.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, execFileSync } = require("node:child_process");
const { ROOT, PIN } = require("./helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts)); // inside each test: one missing module fails its tests only
const valid = (ui) => ({ version: 1, trickster: PIN, ui });
const errorsOf = (raw) => lib("lib", "config").validateConfig(raw);
const SHOOT = path.join(ROOT, "scripts", "lanes", "shoot.js");

function tempDir(t, name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `trickster é ü ${name} `));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return dir;
}
const put = (dir, file, bytes) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), bytes); };
const sha7 = (dir, file) => execFileSync("git", ["hash-object", path.join(dir, file)], { encoding: "utf8", windowsHide: true }).trim().slice(0, 7);

// ---------- config

test("config: ui.reference { url, pages } and ui.files accepted, a remote https and a loopback http url alike", () => {
  assert.deepEqual(errorsOf(valid({ reference: { url: "https://design.example.com", pages: ["/board"] }, files: ["web/**"] })), []);
  assert.deepEqual(errorsOf(valid({ reference: { url: "http://127.0.0.1:5173" } })), []);
  assert.deepEqual(errorsOf(valid({ lookStep: true })), [], "a config without either key stays valid");
});

test("config: a reference without url, an ftp or unparsable url, pages or files not a list of strings refused naming the key", () => {
  const refused = (ui, key) => {
    const errors = errorsOf(valid(ui));
    assert.ok(errors.some((one) => one.startsWith(key) && !one.endsWith("unknown key")), `${JSON.stringify(ui)}: ${errors.join("; ")}`);
  };
  refused({ reference: { pages: ["/"] } }, "ui.reference.url");
  for (const url of ["ftp://files.example.com", "http://", "not a url"]) {
    assert.ok(errorsOf(valid({ reference: { url } })).includes("ui.reference.url: must be an http:// or https:// URL"), url);
  }
  refused({ reference: { url: "https://design.example.com", pages: "/board" } }, "ui.reference.pages");
  refused({ files: "web/**" }, "ui.files");
  refused({ files: [3] }, "ui.files");
});

// ---------- isScreenChange

test("isScreenChange: ui.files set → only its globs, Windows separators too", () => {
  const { isScreenChange } = lib("lib", "ui-targets");
  const config = { ui: { files: ["web/**"] } };
  assert.equal(isScreenChange(["web/app.js"], config), true);
  assert.equal(isScreenChange(["web\\pages\\app.js"], config), true);
  assert.equal(isScreenChange(["src/board.css"], config), false, "the default globs no longer count");
});

test("isScreenChange: no ui.files → the usual screen files; no ui → never", () => {
  const { isScreenChange } = lib("lib", "ui-targets");
  const config = { ui: { lookStep: true } };
  for (const file of ["src/board.css", "web\\pages\\index.html", "app/Card.tsx", "app/x.vue", "a.svelte", "b.scss", "c.jsx"]) assert.equal(isScreenChange([file], config), true, file);
  assert.equal(isScreenChange(["src/store.js", "README.md"], config), false);
  assert.equal(isScreenChange(["src/board.css"], {}), false);
  assert.equal(isScreenChange(["src/board.css"], { ui: null }), false);
});

// ---------- readTargets

function pictures(t) {
  const root = tempDir(t, "targets");
  put(root, "docs/specs/pictures/demo-1.png", Buffer.from("first picture"));
  put(root, "docs/specs/pictures/demo-2.png", Buffer.from("second picture"));
  const line = `Targets: \`docs/specs/pictures/demo-1.png@${sha7(root, "docs/specs/pictures/demo-1.png")}\`,\n  \`-2.png@${sha7(root, "docs/specs/pictures/demo-2.png")}\` (owner confirmed)`;
  return { root, spec: `# Demo\n\n${line}\n\nFeature: a board.\n` };
}

test("readTargets: every picture present with its confirmed SHA → the list, the -N shorthand expanded", (t) => {
  const { readTargets } = lib("lib", "ui-targets");
  const { root, spec } = pictures(t);
  const found = readTargets(spec, root);
  assert.equal(found.reason, undefined);
  assert.deepEqual(found.pictures, ["docs/specs/pictures/demo-1.png", "docs/specs/pictures/demo-2.png"]);
});

test("readTargets: no Targets line, or a picture missing → the refusal reason", (t) => {
  const { readTargets } = lib("lib", "ui-targets");
  const { root, spec } = pictures(t);
  assert.match(readTargets("# Demo\n\nPictures: `docs/specs/pictures/demo-1.png`\n", root).reason, /no Targets line/);
  fs.rmSync(path.join(root, "docs/specs/pictures/demo-2.png"));
  const found = readTargets(spec, root);
  assert.equal(found.pictures, undefined);
  assert.match(found.reason, /docs\/specs\/pictures\/demo-2\.png missing/);
});

test("readTargets: a picture rewritten after its confirmation → 'changed since confirmed', word for word", (t) => {
  const { readTargets } = lib("lib", "ui-targets");
  const { root, spec } = pictures(t);
  put(root, "docs/specs/pictures/demo-2.png", Buffer.from("second picture, redrawn"));
  assert.match(readTargets(spec, root).reason, /docs\/specs\/pictures\/demo-2\.png changed since confirmed/);
});

// ---------- shoot.js measure

const STYLE = { selector: ".card h3", glyph: "", color: "#1f2328", backgroundColor: "#ffffff", borderColor: "#d0d7de",
  fontSize: "14px", fontWeight: "600", width: 120, height: 20, padding: "0px", gap: "normal", top: 10, left: 12 };

/** A fake screenshotter: its default export takes pictures; its measure(url, selectors) gives styles and marks it ran */
function fakeShooter(t, { hang = false } = {}) {
  const dir = tempDir(t, "shooter");
  const started = path.join(dir, "measuring");
  const fake = path.join(dir, "fake.js");
  fs.writeFileSync(fake, `module.exports = async () => [];
module.exports.measure = async (url, selectors) => {
  require("node:fs").writeFileSync(${JSON.stringify(started)}, url);
  if (${hang}) await new Promise(() => setInterval(() => {}, 1000));
  return selectors.map((selector) => ({ ...${JSON.stringify(STYLE)}, selector }));
};\n`);
  return { dir, fake, started };
}

/** shoot.js in its own process with the parent pid it watches; stopped after the test */
function measure(t, args, env = {}) {
  const child = spawn(process.execPath, [SHOOT, "measure", ...args], { shell: false, windowsHide: true,
    stdio: ["ignore", "ignore", "ignore", "ipc"], env: { ...process.env, TRICKSTER_PARENT_PID: String(process.pid), ...env } });
  t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill(); });
  const answer = new Promise((resolve) => {
    child.on("message", resolve);
    child.on("exit", (code) => resolve({ exited: code }));
  });
  return { child, answer };
}

test("measure: the fake's styles for each selector come back as JSON over IPC", { timeout: 30000 }, async (t) => {
  const { dir, fake } = fakeShooter(t);
  const { answer } = measure(t, [dir, fake, "http://127.0.0.1:9/board", ".card h3", ".pill"]);
  assert.deepEqual(await answer, { styles: [STYLE, { ...STYLE, selector: ".pill" }] });
});

test("measure: no playwright in the project → shoot's 'not installed' error", { timeout: 30000 }, async (t) => {
  const root = tempDir(t, "no playwright");
  const { answer } = measure(t, [root, "-", "http://127.0.0.1:9/board", ".card"]);
  assert.deepEqual(await answer, { error: "playwright is not installed in this project" });
});

test("measure: the parent killed → the measuring child exits", { timeout: 30000 }, async (t) => {
  const { dir, fake, started } = fakeShooter(t, { hang: true });
  const parentFile = path.join(dir, "parent.js");
  fs.writeFileSync(parentFile, `const c = require("node:child_process").spawn(process.execPath, ${JSON.stringify([SHOOT, "measure", dir, fake, "http://127.0.0.1:9/", ".card"])},
  { stdio: ["ignore", "ignore", "ignore", "ipc"], windowsHide: true, env: { ...process.env, TRICKSTER_PARENT_PID: String(process.pid) } });
console.log(c.pid); setInterval(() => {}, 1000);\n`);
  const parent = spawn(process.execPath, [parentFile], { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
  let pid = 0;
  const alive = () => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; } };
  t.after(() => { parent.kill(); if (pid && alive()) process.kill(pid); });
  pid = await new Promise((resolve) => parent.stdout.once("data", (data) => resolve(Number(String(data).trim()))));
  const deadline = Date.now() + 15000;
  while (!fs.existsSync(started) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.ok(fs.existsSync(started), "the child runs the fake's measure");
  parent.kill();
  while (alive() && Date.now() < deadline + 10000) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(alive(), false, "the measuring child outlived its parent");
});
