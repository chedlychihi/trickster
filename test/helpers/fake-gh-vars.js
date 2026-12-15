#!/usr/bin/env node
// A fake `gh` that adds GitHub's repository variables and `pr ready` to test/helpers/fake-gh.js (#957): the variables are
// the JSON file ${FAKE_GH_FILE}.vars ({ NAME: value }); a call it does not know goes on to fake-gh.js. Forms understood:
// `variable get|set|delete|list NAME [--body V]` and `api repos/o/r/actions/variables[/NAME]` (GET, POST, PATCH, DELETE, -f value=V).
// FAKE_GH_VAR_DENIED: a write is refused as GitHub does a token without the right (HTTP 403); FAKE_GH_DOWN: every call fails.
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const path = require("node:path");

const args = process.argv.slice(2), file = process.env.FAKE_GH_FILE, vars = `${file}.vars`;
const load = () => (fs.existsSync(vars) ? JSON.parse(fs.readFileSync(vars, "utf8")) : {});
const fail = (text) => { process.stderr.write(`${text}\n`); process.exitCode = 1; };
const field = () => { const at = args.findIndex((one) => /^(-f|-F|--field|--raw-field)$/.test(one) && /^value=/.test(args[args.indexOf(one) + 1] || "")); return at < 0 ? undefined : args[at + 1].slice(6); };
const api = args[0] === "api" && /^repos\/[^/]+\/[^/]+\/actions\/variables(?:\/([\w]+))?$/.exec(args[1]);
const variable = args[0] === "variable";
if (file && (variable || api || (args[0] === "pr" && args[1] === "ready"))) fs.appendFileSync(`${file}.calls`, `${JSON.stringify(args)}\n`);

if (process.env.FAKE_GH_LABEL_DENIED && args.includes("--add-label")) fail("HTTP 403: label refused");
else if (args[0] === "pr" && args[1] === "ready") { // a draft becomes a normal PR
  const prs = JSON.parse(fs.readFileSync(file, "utf8"));
  const pr = prs.find((one) => String(one.number) === args[2]);
  if (pr) pr.isDraft = false;
  fs.writeFileSync(file, JSON.stringify(prs));
} else if (args[0] === "pr" && args[1] === "edit" && args.includes("--title")) process.exitCode = 0; // ship's edit of a draft's title and body
else if (process.env.FAKE_GH_DOWN && (variable || api)) fail("fake gh: could not connect");
else if (variable || api) {
  const method = variable ? { get: "GET", list: "GET", set: "POST", delete: "DELETE" }[args[1]] : (args[args.findIndex((one) => one === "--method" || one === "-X") + 1 || args.length] || (field() === undefined ? "GET" : "POST"));
  const name = variable ? args.find((one, at) => at > 1 && !one.startsWith("-") && /^[A-Z_]+$/.test(one)) : api[1];
  const all = load();
  if (method !== "GET" && process.env.FAKE_GH_VAR_DENIED) fail("HTTP 403: Resource not accessible by personal access token");
  else if (method === "GET" && process.env.FAKE_GH_VAR_UNREADABLE) fail("HTTP 500: server error");
  else if (method === "GET" && name && !(name in all)) fail("HTTP 404: Not Found");
  else if (method === "GET") process.stdout.write(variable && args[1] === "list" ? JSON.stringify(Object.entries(all).map(([key, value]) => ({ name: key, value })))
    : variable && !args.includes("--json") ? all[name] : JSON.stringify({ name, value: all[name] }));
  else if (method === "DELETE") { delete all[name]; fs.writeFileSync(vars, JSON.stringify(all)); }
  else { const body = variable ? args[args.indexOf("--body") + 1] : field(); fs.writeFileSync(vars, JSON.stringify({ ...all, [name]: body })); }
} else {
  const done = spawnSync(process.execPath, [path.join(__dirname, "fake-gh.js"), ...args], { stdio: "inherit", windowsHide: true });
  process.exitCode = done.status ?? 1;
}
