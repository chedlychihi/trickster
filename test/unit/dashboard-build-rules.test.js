// The build rules of docs/specs/new-dashboard.md, Spec value 1 (story #405, part 2; adapted from the trial of #929): a build and its
// outside packages are for developing trickster only, in dashboard-src/ with its own package.json and lock file at exact versions. The root
// stays without a dependency; the package check reads this second file and no other; the two built files are pinned to LF, equal what the
// sources build, load nothing from outside, and an install has all it needs without dashboard-src/. Pure reads and small temp projects; a
// rebuild only where the tools are installed (the test says it was skipped otherwise), and it never installs anything.
// NOT repeated here: the exception of the built files in the line limit and the code audit, by name, in scripts/lib/finished.js, and the
// built file with a swallowed error that passes the audit while a hand-written one does not: those are the tests of #948.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { ROOT, saveCopy } = require("../helpers/project");

const SRC = path.join(ROOT, "dashboard-src");
const ASSETS = path.join(ROOT, "scripts", "dashboard", "assets");
const FINISHED = ["scripts/dashboard/assets/app.js", "scripts/dashboard/assets/app.css"];
const ALLOWED = ["vite", "preact"]; // nothing else without the owner's yes
const tmp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster bäu "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch { /* a later cleanup still runs */ } });
  return dir;
};
const put = (root, file, value) => { const at = path.join(root, file); fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, typeof value === "string" ? value : JSON.stringify(value)); };
const manifestOf = (file) => {
  assert.ok(fs.existsSync(file), `${path.relative(ROOT, file)} is missing: the build of the new dashboard is not set up yet`);
  return JSON.parse(fs.readFileSync(file, "utf8"));
};
const built = (name) => {
  const file = path.join(ASSETS, name);
  assert.ok(fs.existsSync(file), `scripts/dashboard/assets/${name} is missing: the built file is not committed yet`);
  return fs.readFileSync(file, "utf8");
};
const depsOf = (manifest) => ({ ...manifest.dependencies, ...manifest.devDependencies, ...manifest.optionalDependencies });

test("dashboard-src has its own package.json and lock file: only Vite and Preact, exact versions, each locked", { timeout: 120000 }, () => {
  const deps = depsOf(manifestOf(path.join(SRC, "package.json")));
  const names = Object.keys(deps).sort();
  assert.deepEqual(names.filter((name) => !ALLOWED.includes(name)), [], "a package outside the list needs the owner's yes");
  for (const must of ALLOWED) assert.ok(names.includes(must), `${must} is a package of the build`);
  for (const [name, version] of Object.entries(deps)) assert.match(version, /^\d+\.\d+\.\d+$/, `${name} is at one exact version, not a range`);
  const lock = manifestOf(path.join(SRC, "package-lock.json"));
  assert.ok(lock.lockfileVersion >= 2, "a lock file in the npm format");
  for (const name of names) assert.equal(lock.packages?.[`node_modules/${name}`]?.version, deps[name], `${name} is locked to the version the package file names`);
});

test("the root package.json still has no dependency of any kind, and no lock file", { timeout: 120000 }, () => {
  const root = manifestOf(path.join(ROOT, "package.json"));
  for (const key of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) assert.equal(root[key], undefined, `root ${key}`);
  assert.equal(fs.existsSync(path.join(ROOT, "package-lock.json")), false, "the root has no lock file");
});

test("the package check reads the second package file of dashboard-src: the lock file and exact versions, and no other folder", { timeout: 120000 }, (t) => {
  const { checkPackages } = require(path.join(ROOT, "scripts", "checks", "packages.js"));
  const dir = tmp(t);
  put(dir, "package.json", { name: "root" });
  put(dir, "dashboard-src/package.json", { devDependencies: { vite: "5.0.0" } });
  put(dir, "dashboard-src/package-lock.json", { lockfileVersion: 3, packages: { "node_modules/vite": { version: "5.0.1" } } });
  put(dir, "dashboard-src/node_modules/vite/package.json", { version: "5.0.0" });
  put(dir, "tools/package.json", { dependencies: { stray: "1.0.0" } }); // another folder's package file: not read
  const wrong = checkPackages(dir).problems.join("\n");
  assert.match(wrong, /dashboard-src/, "the problem names the folder");
  assert.match(wrong, /vite.*5\.0\.1.*5\.0\.0/, "the locked and the installed version are named");
  assert.doesNotMatch(wrong, /stray/, "no other package file is read");
  put(dir, "dashboard-src/node_modules/vite/package.json", { version: "5.0.1" });
  put(dir, "dashboard-src/package.json", { devDependencies: { vite: "^5.0.1" } });
  assert.match(checkPackages(dir).problems.join("\n"), /dashboard-src.*vite.*exact|exact.*vite/i, "a range in the package file is a problem that names the package and says exact");
  put(dir, "dashboard-src/package.json", { devDependencies: { vite: "5.0.1" } });
  assert.deepEqual(checkPackages(dir).problems, []);
  fs.rmSync(path.join(dir, "dashboard-src", "package-lock.json"));
  assert.match(checkPackages(dir).problems.join("\n"), /dashboard-src.*lock/i, "no lock file beside the package file is a problem");
});

test("the two built files are pinned to LF in .gitattributes", { timeout: 120000 }, () => {
  const out = execFileSync("git", ["check-attr", "eol", "--", ...FINISHED], { cwd: ROOT, encoding: "utf8", windowsHide: true, timeout: 60000 });
  for (const file of FINISHED) assert.match(out, new RegExp(`${file.replace(/[.]/g, "\\.")}: eol: lf`), `${file} has eol=lf`);
});

test("a built script says where it comes from and carries the licence notice of Preact; neither file has a source map or a CR", { timeout: 120000 }, () => {
  const js = built("app.js");
  assert.match(js.split("\n")[0], /^\/\/ .*dashboard-src/, "the first line names its source");
  assert.ok(js.includes("Jason Miller") && js.includes("Permission is hereby granted"), "the MIT notice of Preact is in the file");
  for (const [name, text] of [["app.js", js], ["app.css", built("app.css")]]) {
    assert.doesNotMatch(text, /sourceMappingURL/, `${name} points to no source map`);
    assert.ok(!text.includes("\r"), `${name} has LF line endings only`);
  }
  assert.deepEqual(fs.readdirSync(ASSETS).filter((name) => /\.map$/.test(name)), [], "no source map lies in the assets");
});

test("nothing loads from outside this PC: no import, no outside address in a built file", { timeout: 120000 }, () => {
  const js = built("app.js"), css = built("app.css");
  assert.doesNotMatch(css, /@import|url\(\s*["']?(https?:)?\/\//i, "the sheet imports nothing from elsewhere");
  assert.doesNotMatch(js, /\bimport\s*\(|\bimportScripts\b|new\s+WebSocket\s*\(\s*["'`]wss?:/, "no dynamic import, no worker script, no socket to elsewhere");
  const hosts = [...js.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)].map((m) => m[1].toLowerCase()).filter((host) => host !== "www.w3.org" && host !== "localhost");
  assert.deepEqual([...new Set(hosts)], [], "the only addresses in the script are the XML namespaces of drawing");
  assert.doesNotMatch(js, /\.(?:src|href)\s*=\s*["'`]https?:/, "no element is pointed at another host");
});

test("the built files equal what the sources build (only where the tools are installed; never installs)", { timeout: 300000 }, (t) => {
  const vite = path.join(SRC, "node_modules", "vite", "bin", "vite.js");
  if (!fs.existsSync(vite)) return t.skip("dashboard-src/node_modules is not installed here: nothing was built and nothing was compared");
  const out = tmp(t);
  // the output goes to a temp folder: a test never changes the checkout's built files
  execFileSync(process.execPath, [vite, "build", "--outDir", out, "--emptyOutDir"], { cwd: SRC, encoding: "utf8", windowsHide: true, timeout: 240000 });
  for (const name of ["app.js", "app.css"]) {
    assert.equal(fs.readFileSync(path.join(out, name), "utf8"), built(name), `scripts/dashboard/assets/${name} is not what dashboard-src builds: run npm run build in dashboard-src and commit the result`);
  }
});

test("an install has all it needs without dashboard-src: the built files are in the copy and the sources are not", { timeout: 120000 }, async (t) => {
  const { fixture, serve } = require("../helpers/dashboard-live");
  const { openPage } = require("../helpers/new-page");
  const where = fixture(t);
  const copy = saveCopy(where.main);
  for (const absent of ["dashboard-src", "node_modules"]) assert.equal(fs.existsSync(path.join(copy, absent)), false, `the copy has no ${absent}`);
  assert.ok(!require(path.join(ROOT, "scripts", "install", "source.js")).PARTS.includes("dashboard-src"), "an install does not copy the sources");
  for (const file of ["app.js", "app.css"]) assert.ok(fs.existsSync(path.join(copy, "scripts", "dashboard", "assets", file)), `${file} is in the copy`);
  await serve(t, where.main); // the helper that starts a dashboard also gives the clone its test key
  const alone =require(path.join(copy, "scripts", "dashboard", "server.js")).createDashboard({ root: where.main, port: 0, user: "alice", tickMs: 40, pingMs: 90, rebuildGapMs: 0 });
  await alone.listen();
  t.after(() => alone.close());
  const page = await openPage(t, alone, "/new");
  await page.until(() => page.$("[data-frame]")?.getAttribute("data-state") === "ready", 6000, "the frame, drawn from the copy");
  assert.deepEqual(page.outside, [], "nothing is loaded from elsewhere");
  assert.deepEqual(page.errors, [], "the page ran without an error");
});
