// A fake Chrome for the screenshot tests (TRICKSTER_BROWSER names it; trickster runs it with node, like TRICKSTER_GH):
// it logs its arguments, pid and environment names, writes a profile file in --user-data-dir and a "png" (the png
// signature, then the page's text, or the url when the page does not answer) at --screenshot. hang: it keeps running
// after the picture, like a browser that never exits on its own. Never a real browser.
const fs = require("node:fs");
const path = require("node:path");

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Writes the fake into dir: { file, calls() (one { args, pid, env } per run), flag(call, name), kill() } */
function fakeBrowser(dir, { hang = false } = {}) {
  const file = path.join(dir, "fake-browser.js");
  const log = path.join(dir, "fake-browser-calls.jsonl");
  fs.writeFileSync(file, `const fs = require("node:fs");
const path = require("node:path");
const args = process.argv.slice(2);
const flag = (name) => args.find((one) => one.startsWith("--" + name + "="))?.slice(name.length + 3);
const shot = flag("screenshot"), profile = flag("user-data-dir");
const url = args.filter((one) => !one.startsWith("--")).pop();
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ args, pid: process.pid, env: Object.keys(process.env) }) + "\\n");
(async () => {
  if (profile) { fs.mkdirSync(path.join(profile, "Default"), { recursive: true }); fs.writeFileSync(path.join(profile, "Default", "Preferences"), "{}"); }
  let text = url;
  try { text = await (await fetch(url, { signal: AbortSignal.timeout(5000) })).text(); } catch { /* no page: the url */ }
  if (shot) fs.writeFileSync(shot, Buffer.concat([Buffer.from(${JSON.stringify([...PNG])}), Buffer.from(text)]));
  if (${hang}) setInterval(() => {}, 1000);
})();
`);
  const calls = () => (fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line)) : []);
  const flag = (call, name) => call.args.find((one) => one.startsWith(`--${name}=`))?.slice(name.length + 3);
  const kill = () => { for (const { pid } of calls()) try { process.kill(pid, "SIGKILL"); } catch { /* gone */ } };
  return { file, calls, flag, kill };
}

module.exports = { fakeBrowser, PNG };
