// Journey picture steps (docs/specs/picture-steps.md, story #670, Test plan 6): a real installed Chrome or Edge pictures a page
// before and after clicks and a key, through `trickster shot --steps`. Skipped, and named, when none is found (as the lane is).
// A local server the test starts and stops on port 0; temp folders with spaces and non-ASCII letters.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { findBrowser, NO_BROWSER } = require("../../scripts/lib/browser");

const BIN = path.join(ROOT, "bin", "trickster.js");
const PAGE = `<!doctype html><meta charset="utf-8"><style>
  body { margin: 0; font: 20px sans-serif; background: #fff; }
  *:focus, *:focus-visible { outline: none; }
  button { all: unset; display: block; padding: 10px 20px; background: #ddd; margin: 10px; }
  .fold { height: 900px; background: #c33; }
  dialog::backdrop { background: rgba(0, 0, 0, .5); }
</style>
<details><summary>More</summary><div class="fold">folded content</div></details>
<button id="open" onclick="document.getElementById('d').showModal()">Open</button>
<dialog id="d"><p>Hello</p><button onclick="this.closest('dialog').close()">Close</button></dialog>`;
const browser = findBrowser(process.env);
const SKIP = browser ? false : NO_BROWSER;

function tempDir(t, name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `picture steps é ${name} `));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return dir;
}
async function serve(t) {
  const server = http.createServer((request, response) => response.end(PAGE));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); }));
  return `http://127.0.0.1:${server.address().port}/`;
}
/** The png of the page after `steps`, taken by the CLI with the installed browser (never TRICKSTER_BROWSER) */
function picture(work, url, name, steps) {
  const file = path.join(work, "steps.json");
  fs.writeFileSync(file, JSON.stringify(steps));
  const env = { ...process.env, TEMP: work, TMP: work, TMPDIR: work };
  delete env.TRICKSTER_BROWSER;
  const run = spawnSync(process.execPath, [BIN, "shot", url, path.join(work, name), "--width", "800", "--steps", file], { cwd: work, env, encoding: "utf8", windowsHide: true, timeout: 90000 });
  assert.equal(run.status, 0, run.stderr + run.stdout);
  return fs.readFileSync(path.join(work, name));
}
const heightOf = (png) => png.readUInt32BE(20); // the IHDR's height

test("picture steps: opening a closed <details> changes the picture and makes it taller", { skip: SKIP, timeout: 180000 }, async (t) => {
  const url = await serve(t), work = tempDir(t, "work");
  const baseline = picture(work, url, "baseline.png", [{ waitMs: 0 }]);
  const opened = picture(work, url, "opened.png", [{ click: "summary" }]);
  assert.ok(!opened.equals(baseline), "the picture after the click differs from the baseline");
  assert.ok(heightOf(opened) > heightOf(baseline), `${heightOf(opened)} px is taller than ${heightOf(baseline)} px`);
});

test("picture steps: a dialog opened by a button and closed with Escape pictures as the baseline again", { skip: SKIP, timeout: 180000 }, async (t) => {
  const url = await serve(t), work = tempDir(t, "work");
  const baseline = picture(work, url, "baseline.png", [{ waitMs: 0 }]);
  const open = picture(work, url, "open.png", [{ click: "#open" }]);
  const closed = picture(work, url, "closed.png", [{ click: "#open" }, { key: "Escape" }]);
  assert.ok(!open.equals(baseline), "the open dialog differs from the baseline");
  assert.ok(closed.equals(baseline), "after Escape the picture equals the baseline");
});
