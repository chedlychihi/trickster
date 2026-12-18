// The screenshot lane's browser (screenshots.js), in its own process with the scrubbed environment. Pictures go through
// trickster shot's takeShot (#287: the installed Chrome or Edge, headless, named by the lane in TRICKSTER_SHOT_BROWSER);
// measure mode resolves the project's `playwright` (checkout code, which a branch can change) and runs it only here.
//   node shoot.js shoot <root> <fake|-> <url>…   takes { steps: [steps of each url] } over IPC (never argv: the command line is
//     short on Windows), sends { pictures: [base64 png|null], errors: [step error|null], notes } or { error } over IPC;
//     a page with steps that fails is null with its error, the others are still pictured (#670)
//   node shoot.js measure <root> <fake|-> <url> <selector>…   sends { styles: [...] } or { error } over IPC
// <fake> is TRICKSTER_SCREENSHOTTER's module (the tests' fake) in the browser's and Playwright's place.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { BROWSER_ENV, takeShot } = require("../lib/browser");

const [mode, root, fake, ...urls] = process.argv.slice(2);
require("../lib/parent-watch").exitWithParent({ everyMs: 500 }); // a killed check leaves no browser behind
const answer = (message) => process.send(message, () => process.disconnect());

function find() {
  if (fake !== "-") return path.resolve(fake);
  try { return require.resolve("playwright", { paths: [root] }); } catch { return null; }
}

async function shoot(steps) {
  if (fake !== "-") {
    const made = await require(path.resolve(fake))(urls, steps);
    return { pictures: made.pictures || made, errors: made.errors || [], notes: [] };
  }
  const browser = JSON.parse(process.env[BROWSER_ENV] || "null");
  if (!browser) throw new Error(`no browser named in ${BROWSER_ENV}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-shots-"));
  try {
    const pictures = [], errors = [], notes = [];
    for (const [at, url] of urls.entries()) {
      const done = await takeShot(browser, url, path.join(dir, `${at}.png`), { steps: steps[at] });
      if (done.error && !steps[at]?.length) throw new Error(done.error); // a page without steps fails the side, as before
      pictures.push(done.error ? null : fs.readFileSync(done.path));
      errors.push(done.error || null);
      notes.push(done.note || null);
    }
    return { pictures, errors, notes };
  } finally { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } }
}

async function measure(found) {
  const [url, ...selectors] = urls;
  if (fake !== "-") return require(found).measure(url, selectors);
  const browser = await require(found).chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(url);
    return await Promise.all(selectors.map((selector) => page.locator(selector).evaluate((element, selector) => {
      const style = getComputedStyle(element), box = element.getBoundingClientRect();
      const hex = (color) => color.replace(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/, (_, r, g, b, a) =>
        "#" + [r, g, b, ...(a === undefined || Number(a) === 1 ? [] : [Number(a) * 255])].map((n) => Math.round(Number(n)).toString(16).padStart(2, "0")).join(""));
      return { selector, glyph: element.textContent.trim(), color: hex(style.color), backgroundColor: hex(style.backgroundColor),
        borderColor: hex(style.borderColor), fontSize: style.fontSize, fontWeight: style.fontWeight, width: box.width, height: box.height,
        padding: style.padding, gap: style.gap, top: box.top, left: box.left };
    }, selector)));
  } finally { await browser.close(); }
}

const fail = (error) => answer({ error: String(error?.message || error).split("\n")[0] });
const found = mode === "measure" && find();
if (mode !== "measure") process.once("message", ({ steps } = {}) => shoot(steps || []).then(({ pictures, errors, notes }) =>
  answer({ pictures: pictures.map((one) => (one ? Buffer.from(one).toString("base64") : null)), errors, notes }), fail));
else if (!found) answer({ error: "playwright is not installed in this project" });
else measure(found).then((styles) => answer({ styles }), fail);
