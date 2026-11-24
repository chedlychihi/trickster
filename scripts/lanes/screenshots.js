// The screenshot lane (spec round 6, `ui.screenshotLane`): for a UI story, `trickster check` runs the approved server
// command on the base (a throwaway worktree of origin/<base>, base-worktree.js) and on this checkout, waits for `url`
// (a loopback address that must not answer before the server starts), pictures every page (same origin) with
// Playwright's own browser, stores the pictures on the story and stops the server's whole tree after each side (the
// lane worker kills it when its IPC channel closes). The browser runs in a child (shoot.js) with the scrubbed
// environment: the project's playwright is checkout code. Without it the lane is skipped and named, never red.
// TRICKSTER_SCREENSHOTTER names a module used in Playwright's place (the tests' fake, like TRICKSTER_GH).
// Tests: test/journeys/ui-look.test.js.
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { isApproved, approve } = require("./approval");
const { spawnWorker } = require("./runner");
const { scrubEnvironment } = require("./environment");
const { withBase } = require("./base-worktree");
const { PARENT_ENV } = require("../lib/parent-watch");
const { savePicture } = require("../story/pictures");
const { withItem } = require("../story/stories");

const WAIT_MS = 120000;
const SHOOT_MS = 300000;
const BY = "screenshot-lane";
const SHOOT = path.join(__dirname, "shoot.js");
const LOOPBACK = ["localhost", "127.0.0.1", "[::1]"];

const answers = async (url) => {
  try { await fetch(url, { signal: AbortSignal.timeout(2000) }); return true; } catch { return false; }
};

/** The pictures of `urls` as png Buffers, taken in shoot.js with `env` (rejects with its error) */
function shootIn(root, fake, env, urls) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SHOOT, "shoot", root, fake, ...urls], { env, shell: false, windowsHide: true,
      stdio: ["ignore", "ignore", "ignore", "ipc"], timeout: SHOOT_MS });
    let answered = false;
    child.on("message", (message) => {
      answered = true;
      if (message?.pictures) resolve(message.pictures.map((one) => Buffer.from(one, "base64")));
      else reject(new Error(message?.error || "the screenshotter gave no pictures"));
    });
    child.on("error", reject);
    child.on("exit", (code, signal) => { if (!answered) reject(new Error(`the screenshotter stopped (${signal || code})`)); });
  });
}

/** Starts the server in `dir`, waits for its url, pictures the urls, stops the server's tree (also on failure) */
async function side(dir, lane, env, shoot) {
  const worker = spawnWorker();
  let exited = false;
  worker.stderr.resume();
  // "exit", not "close": a server that inherited the worker's stderr would hold "close" back
  const closed = new Promise((resolve) => {
    const done = () => { exited = true; worker.stderr.destroy(); resolve(); };
    worker.on("exit", done);
    worker.on("error", done);
  });
  worker.on("spawn", () => worker.send({ root: dir, command: lane.command, timeoutMinutes: 15, env }));
  try {
    const end = Date.now() + WAIT_MS;
    while (!await answers(lane.url)) {
      if (exited) throw new Error(`the server exited before ${lane.url} answered`);
      if (Date.now() > end) throw new Error(`${lane.url} did not answer within ${WAIT_MS / 1000}s`);
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    if (exited) throw new Error(`the server exited before ${lane.url} answered`);
    return await shoot();
  } finally {
    if (!exited && worker.connected) worker.disconnect();
    await closed;
  }
}

/** The page urls, or a refusal: the url must be on this machine and every page on its origin */
function pageUrls(lane) {
  let base;
  try { base = new URL(lane.url); } catch { return { error: `url ${lane.url} is not a URL` }; }
  if (!["http:", "https:"].includes(base.protocol) || !LOOPBACK.includes(base.hostname)) return { error: `url ${lane.url} is not a loopback address (localhost, 127.0.0.1, [::1])` };
  const pages = lane.pages?.length ? lane.pages : ["/"];
  const urls = pages.map((page) => new URL(page, base));
  const off = pages.find((page, at) => urls[at].origin !== base.origin);
  return off !== undefined ? { error: `page ${off} is not on the url's origin ${base.origin}` } : { pages, urls: urls.map((one) => one.href) };
}

/** null when the lane does not apply; else { name, status, reason } after printing "screenshots: <status>" */
async function screenshotLane(ctx, store, story, { base = ctx.config.branches.base, env = process.env } = {}) {
  const lane = ctx.config.ui?.screenshotLane;
  if (!lane || !story) return null;
  const say = (status, reason) => {
    console.log(`screenshots: ${status}${reason ? ` ${reason}` : ""}`);
    return { name: "screenshots", status, reason };
  };
  const target = pageUrls(lane);
  if (target.error) return say("red", `(${target.error})`);
  const pass = ctx.config.env.pass;
  const scrubbed = scrubEnvironment(env, pass);
  const fake = env.TRICKSTER_SCREENSHOTTER ? path.resolve(env.TRICKSTER_SCREENSHOTTER) : "-";
  const shooterEnv = { ...scrubbed, [PARENT_ENV]: String(process.pid) };
  const probe = spawnSync(process.execPath, [SHOOT, "probe", ctx.root, fake], { env: shooterEnv, shell: false, windowsHide: true, timeout: 30000 });
  if (probe.status === 3) return say("skipped", "(playwright is not installed in this project: npm install -D playwright, then npx playwright install chromium)");
  if (probe.status !== 0) return say("red", `(the screenshotter probe failed: ${probe.error?.message || probe.status})`);
  if (!(isApproved(ctx.trust, lane.command, pass) || await approve(ctx.trust, lane.command, { pass }))) return say("red", "unapproved");
  if (await answers(lane.url)) return say("red", `(${lane.url} already answers before the server starts (another server?))`);
  const run = (dir) => side(dir, lane, scrubbed, () => shootIn(ctx.root, fake, shooterEnv, target.urls));
  const shots = [];
  try {
    (await withBase(ctx, base, run)).forEach((data, at) => shots.push({ label: `before ${target.pages[at]}`, data }));
  } catch (error) { console.log(`screenshots: no before pictures (${error.message})`); }
  try {
    (await run(ctx.root)).forEach((data, at) => shots.push({ label: `after ${target.pages[at]}`, data }));
  } catch (error) { return say("red", `(${error.message})`); }
  const stored = [];
  for (const shot of shots) {
    const saved = savePicture(store.dir, { type: "image/png", data: Buffer.from(shot.data) });
    if (saved.error) return say("red", `(${shot.label}: ${saved.error})`);
    stored.push({ path: saved.path, by: BY, label: shot.label });
  }
  // The latest pictures replace the lane's earlier ones on the story (their files go with the state's retention).
  const changed = store.change((list) => withItem(list, story.id, (item) => ({
    item: { ...item, pictures: [...(item.pictures || []).filter((one) => one.by !== BY), ...stored] } })));
  if (changed?.error) return say("red", `(${changed.error})`);
  return say("green", `(${stored.length} pictures on #${story.id})`);
}

module.exports = { screenshotLane, pageUrls };
