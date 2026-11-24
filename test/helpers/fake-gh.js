#!/usr/bin/env node
// A fake `gh` for the tests (spec Test plan: GitHub is faked), run through TRICKSTER_GH: `pr list` prints the PRs of
// the JSON file FAKE_GH_FILE, filtered like gh by --state (open | closed | merged | all) and --search "closed:>=<date>".
// Each call is appended to FAKE_GH_FILE.calls (one line of arguments) so a test can count them.
const fs = require("node:fs");

const args = process.argv.slice(2);
const option = (name) => { const at = args.indexOf(name); return at < 0 ? undefined : args[at + 1]; };
const file = process.env.FAKE_GH_FILE;
fs.appendFileSync(`${file}.calls`, `${JSON.stringify(args)}\n`);
if (args[0] !== "pr" || args[1] !== "list") { process.stderr.write(`fake gh: no ${args.join(" ")}\n`); process.exit(1); }
if (process.env.FAKE_GH_DOWN) { process.stderr.write("fake gh: could not connect\n"); process.exit(1); }
const prs = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
const state = option("--state") || "open";
const since = /closed:>=(\d{4}-\d\d-\d\d)/.exec(option("--search") || "")?.[1];
const shown = prs.filter((pr) => state === "all" || (state === "closed" ? pr.state !== "OPEN" : pr.state === state.toUpperCase()))
  .filter((pr) => !since || (pr.mergedAt || pr.closedAt || "") >= since);
process.stdout.write(JSON.stringify(shown));
