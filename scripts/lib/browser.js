// trickster shot (#287): a picture of a page through the installed Chrome or Edge, headless (--headless=new), with an
// absolute temp profile removed after and the browser stopped by its own pid, so no agent starts a browser itself (a
// relative --user-data-dir opened a visible error dialog). Full page (owner 28-11): a first headless pass measures the
// page's height over DevTools (--remote-debugging-pipe, no dependency), the picture's window gets it, capped at
// MAX_HEIGHT; --height forces one. The screenshot lane's shoot.js uses the same takeShot.
// TRICKSTER_BROWSER names a fake browser script run with node (the tests' seam, like TRICKSTER_GH).
// A page with steps (click, key, wait, type, drag, reload; browser-steps.js) is pictured in one DevTools session: steps, measure, capture.
// Tests: test/unit/shot.test.js, test/unit/ui-look.test.js, test/unit/picture-steps-shot.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { validateSteps, runSteps } = require("./browser-steps");
const align = () => require("./shot-align"); // loaded only when a shot measures (#825: module counts)
const { spawn } = require("node:child_process");

const NO_BROWSER = "No Chrome or Edge found: screenshots are skipped; install one or set ui.browser";
const WIDTH = 1280; // Playwright's default viewport width, which the lane's pictures had before
const HEIGHT = 1000; // the measuring viewport, and the window height when the page cannot be measured
const MAX_HEIGHT = 20000; // owner 28-11: full page, capped
const HEIGHT_JS = "Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0)";
const WAIT_MS = 60000;
const MEASURE_MS = 30000;
const POLL_MS = 250;
const USAGE = `usage: trickster shot <url> <out.png> [--width N] [--height N] [--steps <file.json>] [--still] [--breaks [--known <file>]] (N at most ${MAX_HEIGHT})`;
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
 * Starts the browser headless with a fresh absolute temp profile and runs work(child, state); its pid is always
 * stopped and awaited before the profile goes. { value, failed } (failed: the spawn error).
 */
async function withBrowser(browser, args, { env, stdio = "ignore" }, work) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-browser-"));
  const state = { exited: false, failed: null };
  const home = os.userInfo().homedir; // on Windows a caller's temporary home or temp folders (a test script's) hang a real Chrome
  const own = process.platform === "win32" ? require("./own-temp").putBack({ ...env, HOME: home, USERPROFILE: home }) : env;
  const child = spawn(browser.file, [...browser.args, "--headless=new", `--user-data-dir=${profile}`, ...args],
    { env: own, shell: false, windowsHide: true, stdio });
  state.said = "";
  child.stderr?.setEncoding("utf8").on("data", (chunk) => { state.said = (state.said + chunk).slice(-400); });
  state.gone = new Promise((resolve) => {
    child.on("exit", () => { state.exited = true; resolve(); });
    child.on("error", (error) => { state.failed = state.failed || error; state.exited = true; resolve(); });
  });
  try {
    return { value: await work(child, state), failed: state.failed };
  } finally {
    if (!state.exited) child.kill("SIGKILL");
    await state.gone;
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ }
  }
}

/**
 * The page's height at `width` over DevTools (fd 3/4, NUL-separated JSON): loaded, then its scrollHeight. With `shoot`
 * ({ steps, height, breaks }) the steps run first, and the picture is captured at the measured (or forced) height: { height, data, records }.
 */
function devtoolsHeight(child, state, url, width, waitMs, shoot) {
  let next = 0, buffer = "", loaded;
  const waiting = new Map();
  const load = new Promise((resolve) => { loaded = resolve; });
  for (const pipe of [child.stdio[3], child.stdio[4]]) pipe.on("error", () => { /* the browser exited: the race says so */ });
  child.stdio[4].setEncoding("utf8").on("data", (chunk) => {
    buffer += chunk;
    for (let at = buffer.indexOf("\0"); at >= 0; at = buffer.indexOf("\0")) {
      let message = {};
      try { message = JSON.parse(buffer.slice(0, at)); } catch { /* not a message */ }
      buffer = buffer.slice(at + 1);
      if (waiting.has(message.id)) { waiting.get(message.id)(message); waiting.delete(message.id); }
      else if (message.method === "Page.loadEventFired") loaded();
    }
  });
  const send = (method, params, sessionId) => new Promise((resolve, reject) => {
    const id = ++next;
    waiting.set(id, (message) => (message.error ? reject(new Error(`${method}: ${message.error.message}`)) : resolve(message.result)));
    child.stdio[3].write(`${JSON.stringify({ id, method, params, ...(sessionId && { sessionId }) })}\0`);
  });
  let timer, last; // last: the step that was running, for a page that froze
  const stop = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no answer within ${waitMs / 1000}s${last ? ` after ${last}` : ""}`)), waitMs);
    // a moment for its last words to arrive
    state.gone.then(() => setTimeout(() => reject(new Error(`the browser exited${state.said.trim() ? `: ${state.said.trim()}` : ""}`)), 100));
  });
  const steps = (async () => {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    await send("Page.enable", {}, sessionId);
    await send("Emulation.setDeviceMetricsOverride", { width, height: HEIGHT, deviceScaleFactor: 1, mobile: false }, sessionId);
    const { errorText } = await send("Page.navigate", { url }, sessionId);
    if (errorText && shoot?.breaks) throw new Error(`the page did not load (${errorText})`); // the browser's error page is not measured
    await load;
    const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId)).result?.value;
    // #1322: a clicked head is read just before its click, and again just before the next click or after the last step
    const jumps = [];
    let open;
    const close = async () => { if (open) jumps.push({ ...open, after: await evaluate(align().headExpression(open.selector)) }); open = null; };
    const beforeClick = async (selector) => { await close(); const before = await evaluate(align().headExpression(selector)); if (before) open = { kind: "jumps", selector, before }; };
    const reload = async (act) => { const next = new Promise((resolve) => { loaded = resolve; }); await act(); await next; };
    if (shoot) await runSteps(send, sessionId, shoot.steps, { beforeClick: shoot.breaks ? beforeClick : undefined, reload, onStep: (step) => { last = step; } });
    await close();
    const { result } = await send("Runtime.evaluate", { expression: HEIGHT_JS, returnByValue: true }, sessionId);
    if (!(Number(result?.value) > 0)) throw new Error(`no height (${JSON.stringify(result?.value)})`);
    const height = Math.min(MAX_HEIGHT, Math.ceil(Number(result.value)));
    if (!shoot) return height;
    const capped = Number(result.value) > MAX_HEIGHT;
    const forced = shoot.height || height;
    await send("Emulation.setDeviceMetricsOverride", { width, height: forced, deviceScaleFactor: 1, mobile: false }, sessionId);
    await send("Page.bringToFront", {}, sessionId); // a background tab gives no frame to capture
    const { data } = await send("Page.captureScreenshot", { format: "png" }, sessionId);
    const page = shoot.breaks ? await evaluate(`document.fonts.ready.then(${require("./shot-breaks").collect})`) : undefined;
    const records = page && [...page, ...await evaluate(align().signsExpression()), ...jumps];
    return { height: forced, data, records, capped: capped && !shoot.height };
  })();
  return Promise.race([steps, stop]).finally(() => clearTimeout(timer));
}

// --still: the page sees prefers-reduced-motion before it loads
const stillArgs = (still) => (still ? ["--force-prefers-reduced-motion"] : []);

/** { height } of the page at `width`, at most MAX_HEIGHT; not measurable: HEIGHT with a note */
async function pageHeight(browser, url, width, { env = process.env, waitMs = MEASURE_MS, still } = {}) {
  try {
    const { value, failed } = await withBrowser(browser, ["--remote-debugging-pipe", ...stillArgs(still)], { env, stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] },
      (child, state) => devtoolsHeight(child, state, url, width, waitMs));
    if (failed) throw failed;
    return { height: value };
  } catch (error) {
    return { height: HEIGHT, note: `the page height was not measured (${error.message}): ${HEIGHT} px` };
  }
}

/** A page with steps: one session over the pipe, the picture written to `target`; { path } or { error } (a step's message too) */
async function stepShot(browser, url, target, { width, height, env, waitMs, steps = [], breaks, still }) {
  fs.rmSync(target, { force: true }); // an old picture would read as done
  try {
    const { value, failed } = await withBrowser(browser, ["--remote-debugging-pipe", ...stillArgs(still)], { env, stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] },
      (child, state) => devtoolsHeight(child, state, url, width, waitMs, { steps, height, breaks }));
    if (failed) return { error: `the browser did not start (${browser.file}): ${failed.message}` };
    fs.writeFileSync(target, Buffer.from(value.data, "base64"));
    return { path: target, records: value.records, note: value.capped ? `the page is taller than ${MAX_HEIGHT} px: the picture is cut there` : undefined };
  } catch (error) { return { error: error.message }; }
}

/**
 * Pictures `url` into `out` (made absolute) in a window `width` wide and as tall as the page (measured first) or
 * `height`; done when the png is written and its size holds, or the browser exits. { path, note } or { error }.
 */
async function takeShot(browser, url, out, { width = WIDTH, height, env = process.env, waitMs = WAIT_MS, steps, breaks, still } = {}) {
  const target = path.resolve(out);
  if (steps?.length || breaks) return stepShot(browser, url, target, { width, height, env, waitMs, steps, breaks, still });
  const measured = height ? { height } : await pageHeight(browser, url, width, { env, still });
  fs.rmSync(target, { force: true }); // an old picture would read as done
  const { failed } = await withBrowser(browser, [`--screenshot=${target}`, `--window-size=${width},${measured.height}`, ...stillArgs(still), url], { env },
    async (child, state) => {
      const end = Date.now() + waitMs;
      for (let size = -1; !state.exited && Date.now() < end;) {
        const now = sizeOf(target);
        if (now > 0 && now === size) break;
        size = now;
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      }
    });
  if (failed) return { error: `the browser did not start (${browser.file}): ${failed.message}` };
  return sizeOf(target) > 0 ? { path: target, note: measured.note } : { error: `the browser wrote no picture of ${url} within ${waitMs / 1000}s` };
}

/** The steps of a --steps file; { steps } or { error } before any browser starts */
function readSteps(file) {
  let steps;
  try { steps = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")); } catch (error) {
    return { error: error instanceof SyntaxError ? `${file} is not valid JSON (${error.message})` : `${file} is unreadable (${error.code || error.message})` };
  }
  const problems = validateSteps(steps, "steps");
  return problems.length ? { error: `${file}: ${problems.join("; ")}` } : { steps };
}

/** `trickster shot <url> <out.png> [--width N] [--height N] [--steps <file.json>] [--still] [--breaks [--known <file>]]`: exit 0 with the picture's path, 1 on a refusal or error */
async function main(argv) {
  if (argv[0] === "--diff") return require("./picture-diff").main(argv.slice(1)); // compares two files, starts no browser
  const sizes = {}, rest = [];
  let stepsFile, breaks = false, still = false, knownFile;
  for (let at = 0; at < argv.length; at++) {
    if (argv[at] === "--steps") stepsFile = argv[++at] ?? "";
    else if (argv[at] === "--breaks") breaks = true;
    else if (argv[at] === "--still") still = true;
    else if (argv[at] === "--known") knownFile = argv[++at] ?? "";
    else if (argv[at] === "--width" || argv[at] === "--height") sizes[argv[at].slice(2)] = Number(argv[++at]);
    else rest.push(argv[at]);
  }
  const [url, out, ...extra] = rest;
  const bad = Object.values(sizes).some((value) => !(Number.isInteger(value) && value > 0 && value <= MAX_HEIGHT));
  if (!url || !out || extra.length || bad || stepsFile === "" || knownFile === "" || (knownFile && !breaks)) { process.stderr.write(`${USAGE}\n`); return 1; }
  const read = stepsFile === undefined ? {} : readSteps(path.resolve(stepsFile));
  if (read.error) { process.stderr.write(`trickster shot: ${read.error}\n`); return 1; }
  let known = [];
  if (knownFile) try { known = fs.readFileSync(path.resolve(knownFile), "utf8").split(/\r?\n/); } catch (error) { process.stderr.write(`trickster shot: ${knownFile} is unreadable (${error.code || error.message})\n`); return 1; }
  const root = require("../../hooks/pinned.js").gitPaths(process.cwd())?.top || process.cwd();
  const browser = browserCommand(process.env, require("./config").loadConfig(root)?.ui?.browser);
  const unchecked = () => { if (breaks) console.log("breaks: not checked"); };
  if (!browser) { process.stderr.write(`${NO_BROWSER}\n`); unchecked(); return 1; }
  const done = await takeShot(browser, url, out, { ...sizes, steps: read.steps, breaks, still });
  if (done.error) { process.stderr.write(`trickster shot: ${done.error}\n`); unchecked(); return 1; }
  if (done.note) process.stderr.write(`trickster shot: ${done.note}\n`);
  console.log(`shot: ${done.path}`);
  if (breaks && done.records) for (const line of require("./shot-breaks").judge(done.records, { known })) console.log(line);
  else unchecked();
  return 0;
}

module.exports = { NO_BROWSER, BROWSER_ENV, findBrowser, browserCommand, takeShot, main };
