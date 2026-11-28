// trickster shot (#287): a picture of a page through the installed Chrome or Edge, headless (--headless=new), with an
// absolute temp profile removed after and the browser stopped by its own pid, so no agent starts a browser itself (a
// relative --user-data-dir opened a visible error dialog). The screenshot lane's shoot.js uses the same takeShot.
// TRICKSTER_BROWSER names a fake browser script run with node (the tests' seam, like TRICKSTER_GH).
// Tests: test/journeys/shot.test.js, test/journeys/ui-look.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const NO_BROWSER = "No Chrome or Edge found: screenshots are skipped; install one or set ui.browser";
const HEIGHT = 1000; // the window height with --width (the owner named only the width)
const WAIT_MS = 60000;
const POLL_MS = 250;
const USAGE = "usage: trickster shot <url> <out.png> [--width N]";
const BROWSER_ENV = "TRICKSTER_SHOT_BROWSER"; // the lane's resolved browserCommand, as JSON, for shoot.js

/** The installed Chrome (first) or Edge, read only from `env`; null when none is there */
function findBrowser(env) {
  if (process.platform === "win32") {
    const roots = ["ProgramFiles", "ProgramFiles(x86)", "ProgramW6432", "LOCALAPPDATA"].map((name) => env[name]).filter(Boolean);
    const apps = [["Google", "Chrome", "Application", "chrome.exe"], ["Microsoft", "Edge", "Application", "msedge.exe"]];
    for (const app of apps) for (const root of roots) if (fs.existsSync(path.join(root, ...app))) return path.join(root, ...app);
    return null;
  }
  const dirs = (env.PATH || "").split(path.delimiter).filter(Boolean);
  for (const name of ["google-chrome", "chromium", "microsoft-edge"]) {
    for (const dir of dirs) {
      try { fs.accessSync(path.join(dir, name), fs.constants.X_OK); return path.join(dir, name); } catch { /* not here */ }
    }
  }
  return null;
}

/** { file, args } to start the browser: TRICKSTER_BROWSER (a missing file: none), else `configured` (ui.browser), else the installed one */
function browserCommand(env, configured) {
  if (env.TRICKSTER_BROWSER) {
    const fake = path.resolve(env.TRICKSTER_BROWSER);
    return fs.existsSync(fake) ? { file: process.execPath, args: [fake] } : null;
  }
  const file = configured || findBrowser(env);
  return file ? { file, args: [] } : null;
}

const sizeOf = (file) => fs.statSync(file, { throwIfNoEntry: false })?.size ?? -1;

/**
 * Pictures `url` into `out` (made absolute); done when the png is written and its size holds, or the browser exits.
 * The browser's pid is always stopped and awaited before the profile goes. { path } or { error }.
 */
async function takeShot(browser, url, out, { width, env = process.env, waitMs = WAIT_MS } = {}) {
  const target = path.resolve(out);
  fs.rmSync(target, { force: true }); // an old picture would read as done
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-browser-"));
  const args = [...browser.args, "--headless=new", `--user-data-dir=${profile}`, `--screenshot=${target}`,
    ...(width ? [`--window-size=${width},${HEIGHT}`] : []), url];
  let exited = false, failed = null, size = -1;
  const child = spawn(browser.file, args, { env, shell: false, windowsHide: true, stdio: "ignore" });
  const gone = new Promise((resolve) => {
    child.on("exit", () => { exited = true; resolve(); });
    child.on("error", (error) => { failed = failed || error; exited = true; resolve(); });
  });
  try {
    const end = Date.now() + waitMs;
    while (!exited && Date.now() < end) {
      const now = sizeOf(target);
      if (now > 0 && now === size) break;
      size = now;
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
  } finally {
    if (!exited) child.kill("SIGKILL");
    await gone;
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ }
  }
  if (failed) return { error: `the browser did not start (${browser.file}): ${failed.message}` };
  return sizeOf(target) > 0 ? { path: target } : { error: `the browser wrote no picture of ${url} within ${waitMs / 1000}s` };
}

/** `trickster shot <url> <out.png> [--width N]`: exit 0 with the picture's path, 1 on a refusal or error */
async function main(argv) {
  const at = argv.indexOf("--width");
  const width = at < 0 ? undefined : Number(argv[at + 1]);
  const [url, out, ...extra] = argv.filter((_, index) => at < 0 || (index !== at && index !== at + 1));
  if (!url || !out || extra.length || (width !== undefined && !(Number.isInteger(width) && width > 0))) {
    process.stderr.write(`${USAGE}\n`);
    return 1;
  }
  const root = require("../../hooks/pinned.js").gitPaths(process.cwd())?.top || process.cwd();
  const browser = browserCommand(process.env, require("./config").loadConfig(root)?.ui?.browser);
  if (!browser) { process.stderr.write(`${NO_BROWSER}\n`); return 1; }
  const done = await takeShot(browser, url, out, { width });
  if (done.error) { process.stderr.write(`trickster shot: ${done.error}\n`); return 1; }
  console.log(`shot: ${done.path}`);
  return 0;
}

module.exports = { NO_BROWSER, BROWSER_ENV, findBrowser, browserCommand, takeShot, main };
