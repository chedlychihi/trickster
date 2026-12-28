// A fake Chrome for the screenshot tests (TRICKSTER_BROWSER names it; trickster runs it with node, like TRICKSTER_GH):
// it logs its arguments, pid and environment names, writes a profile file in --user-data-dir and a "png" (the png
// signature, then the page's text, or the url when the page does not answer) at --screenshot. hang: it keeps running
// after the picture, like a browser that never exits on its own; picture: false writes none. With --remote-debugging-pipe it answers DevTools
// messages on fd 3/4 (NUL-separated JSON, like Chrome): Page.navigate fires Page.loadEventFired, Runtime.evaluate gives
// `height` (the page's measured height) and, for a click's lookup (an expression with getBoundingClientRect), the
// centre of an element (elements: "found", the default), null ("missing") or a SyntaxError's exceptionDetails ("invalid");
// Page.captureScreenshot answers a base64 "png" (the png signature, then "captured <url> h=<last metrics height>");
// every message is logged. freeze: after a click's mouseReleased it answers nothing more. Never a real browser.
const fs = require("node:fs");
const path = require("node:path");

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Writes the fake into dir: { file, calls() (one { args, pid, env } per run), messages(), flag(call, name), kill() } */
function fakeBrowser(dir, { hang = false, height = 1500, picture = true, elements = "found", freeze = false } = {}) {
  const file = path.join(dir, "fake-browser.js");
  const log = path.join(dir, "fake-browser-calls.jsonl");
  const cdp = path.join(dir, "fake-browser-messages.jsonl");
  fs.writeFileSync(file, `const fs = require("node:fs");
const path = require("node:path");
const args = process.argv.slice(2);
const flag = (name) => args.find((one) => one.startsWith("--" + name + "="))?.slice(name.length + 3);
const shot = flag("screenshot"), profile = flag("user-data-dir");
const url = args.filter((one) => !one.startsWith("--")).pop();
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ args, pid: process.pid, env: Object.keys(process.env), home: [process.env.HOME, process.env.USERPROFILE] }) + "\\n");
if (args.includes("--remote-debugging-pipe")) {
  const out = fs.createWriteStream(null, { fd: 4 });
  const send = (message) => out.write(JSON.stringify(message) + "\\0");
  const results = { "Target.createTarget": { targetId: "page-1" }, "Target.attachToTarget": { sessionId: "session-1" } };
  const elements = ${JSON.stringify(elements)};
  let buffer = "", navigated = "", metricsHeight = 0, frozen = false;
  const answer = (message) => {
    const { method, params } = message;
    if (method === "Page.navigate") navigated = params.url;
    if (method === "Emulation.setDeviceMetricsOverride") metricsHeight = params.height;
    if (method === "Page.captureScreenshot") return { data: Buffer.concat([Buffer.from(${JSON.stringify([...PNG])}), Buffer.from("captured " + navigated + " h=" + metricsHeight)]).toString("base64") };
    if (method !== "Runtime.evaluate") return results[method] || {};
    if (!String(params.expression).includes("getBoundingClientRect")) return { result: { type: "number", value: ${Number(height)} } };
    if (elements === "invalid") return { result: { type: "object", subtype: "error" }, exceptionDetails: { text: "Uncaught", exception: { description: "SyntaxError: not a valid selector" } } };
    return { result: { type: "object", value: elements === "missing" ? null : { x: 40, y: 60 } } };
  };
  fs.createReadStream(null, { fd: 3, encoding: "utf8" }).on("data", (chunk) => {
    buffer += chunk;
    for (let at = buffer.indexOf("\\0"); at >= 0; at = buffer.indexOf("\\0")) {
      const message = JSON.parse(buffer.slice(0, at));
      buffer = buffer.slice(at + 1);
      fs.appendFileSync(${JSON.stringify(cdp)}, JSON.stringify(message) + "\\n");
      if (frozen) continue;
      send({ id: message.id, sessionId: message.sessionId, result: answer(message) });
      frozen = ${Boolean(freeze)} && message.params?.type === "mouseReleased";
      if (message.method === "Page.navigate") send({ method: "Page.loadEventFired", sessionId: message.sessionId, params: {} });
    }
  });
}
(async () => {
  if (profile) { fs.mkdirSync(path.join(profile, "Default"), { recursive: true }); fs.writeFileSync(path.join(profile, "Default", "Preferences"), "{}"); }
  let text = url;
  try { text = await (await fetch(url, { signal: AbortSignal.timeout(5000) })).text(); } catch { /* no page: the url */ }
  if (shot && ${picture}) fs.writeFileSync(shot, Buffer.concat([Buffer.from(${JSON.stringify([...PNG])}), Buffer.from(text)]));
  if (${hang}) setInterval(() => {}, 1000);
})();
`);
  const lines = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line)) : []);
  const calls = () => lines(log);
  const messages = () => lines(cdp);
  const flag = (call, name) => call.args.find((one) => one.startsWith(`--${name}=`))?.slice(name.length + 3);
  const kill = () => { for (const { pid } of calls()) try { process.kill(pid, "SIGKILL"); } catch { /* gone */ } };
  return { file, calls, messages, flag, kill };
}

module.exports = { fakeBrowser, PNG };
