// The screenshot lane's browser (screenshots.js), in its own process with the scrubbed environment: a project's
// `playwright` (code from the checkout, which a branch can change) is resolved and run only here, never inside trickster.
//   node shoot.js probe <root> <fake|->          exit 0 when a screenshotter exists, 3 when the project has no playwright
//   node shoot.js shoot <root> <fake|-> <url>…   sends { pictures: [base64 png] } or { error } over IPC
// <fake> is TRICKSTER_SCREENSHOTTER's module (the tests' fake) in Playwright's place.
const path = require("node:path");

const [mode, root, fake, ...urls] = process.argv.slice(2);
require("../lib/parent-watch").exitWithParent({ everyMs: 500 }); // a killed check leaves no browser behind
const answer = (message) => process.send(message, () => process.disconnect());

function find() {
  if (fake !== "-") return path.resolve(fake);
  try { return require.resolve("playwright", { paths: [root] }); } catch { return null; }
}

async function shoot(found) {
  if (fake !== "-") return require(found)(urls);
  const browser = await require(found).chromium.launch();
  try {
    const page = await browser.newPage();
    const pictures = [];
    for (const url of urls) { await page.goto(url); pictures.push(await page.screenshot({ fullPage: true })); }
    return pictures;
  } finally { await browser.close(); }
}

const found = find();
if (mode === "probe") process.exitCode = found ? 0 : 3;
else if (!found) answer({ error: "playwright is not installed in this project" });
else shoot(found).then((pictures) => answer({ pictures: pictures.map((one) => Buffer.from(one).toString("base64")) }),
  (error) => answer({ error: String(error?.message || error).split("\n")[0] }));
