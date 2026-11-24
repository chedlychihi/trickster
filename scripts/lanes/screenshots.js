// The screenshot lane (spec round 6, `ui.screenshotLane`): for a UI story, `trickster check` runs the approved server
// command on the base (a throwaway worktree of origin/<base>) and on this checkout, waits for `url`, pictures every
// page with Playwright's own browser, stores the pictures on the story and stops the server's whole tree after each
// side (the lane worker kills it when its IPC channel closes). Playwright is optional: without it in the project the
// lane is skipped and named, never red. TRICKSTER_SCREENSHOTTER names a module used in Playwright's place (the tests'
// fake, like TRICKSTER_GH). Tests: test/journeys/ui-look.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { git } = require("../ship/context");
const { baseRef } = require("../checks/feature-tests");
const { isApproved, approve } = require("./approval");
const { spawnWorker } = require("./runner");
const { scrubEnvironment } = require("./environment");
const { savePicture } = require("../story/pictures");
const { withItem } = require("../story/stories");

const WAIT_MS = 120000;
const BY = "screenshot-lane";

/** async (urls) => png Buffers, or null when the project has no playwright */
function shooter(root, env = process.env) {
  if (env.TRICKSTER_SCREENSHOTTER) return require(path.resolve(env.TRICKSTER_SCREENSHOTTER));
  let found;
  try { found = require.resolve("playwright", { paths: [root] }); } catch { return null; }
  return async (urls) => {
    const browser = await require(found).chromium.launch();
    try {
      const page = await browser.newPage();
      const pictures = [];
      for (const url of urls) { await page.goto(url); pictures.push(await page.screenshot({ fullPage: true })); }
      return pictures;
    } finally { await browser.close(); }
  };
}

/** Starts the server in `dir`, waits for its url, pictures the urls, stops the server's tree (also on failure) */
async function side(dir, lane, env, shoot, urls) {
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
    for (;;) {
      if (exited) throw new Error(`the server exited before ${lane.url} answered`);
      try { await fetch(lane.url, { signal: AbortSignal.timeout(2000) }); break; } catch { /* not up yet */ }
      if (Date.now() > end) throw new Error(`${lane.url} did not answer within ${WAIT_MS / 1000}s`);
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    return await shoot(urls);
  } finally {
    if (!exited && worker.connected) worker.disconnect();
    await closed;
  }
}

/** The base's pictures from a detached worktree of origin/<base>, removed after */
async function beforeSide(ctx, base, run) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-before-"));
  const dir = path.join(tmp, "base");
  try {
    git(ctx.root, "worktree", "add", "--detach", "--quiet", dir, baseRef(ctx.root, base));
    return await run(dir);
  } finally {
    try { git(ctx.root, "worktree", "remove", "--force", dir); } catch { /* never added */ }
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
  }
}

/** null when the lane does not apply; else { name, status, reason } after printing "screenshots: <status>" */
async function screenshotLane(ctx, store, story, { base = ctx.config.branches.base, env = process.env } = {}) {
  const lane = ctx.config.ui?.screenshotLane;
  if (!lane || !story) return null;
  const say = (status, reason) => {
    console.log(`screenshots: ${status}${reason ? ` ${reason}` : ""}`);
    return { name: "screenshots", status, reason };
  };
  const shoot = shooter(ctx.root, env);
  if (!shoot) return say("skipped", "(playwright is not installed in this project: npm install -D playwright, then npx playwright install chromium)");
  const pass = ctx.config.env.pass;
  if (!(isApproved(ctx.trust, lane.command, pass) || await approve(ctx.trust, lane.command, { pass }))) return say("red", "unapproved");
  const pages = lane.pages?.length ? lane.pages : ["/"];
  const urls = pages.map((page) => new URL(page, lane.url).href);
  const serverEnv = scrubEnvironment(env, pass);
  const run = (dir) => side(dir, lane, serverEnv, shoot, urls);
  const shots = [];
  try {
    (await beforeSide(ctx, base, run)).forEach((data, at) => shots.push({ label: `before ${pages[at]}`, data }));
  } catch (error) { console.log(`screenshots: no before pictures (${error.message})`); }
  try {
    (await run(ctx.root)).forEach((data, at) => shots.push({ label: `after ${pages[at]}`, data }));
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

module.exports = { screenshotLane, shooter };
