#!/usr/bin/env node
// A fake `gh` for the tests (spec Test plan: GitHub is faked), run through TRICKSTER_GH: `pr list` prints the PRs of
// the JSON file FAKE_GH_FILE, filtered by --state, --search closed: ranges and --limit, newest closures first.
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
const ranges = [...(option("--search") || "").matchAll(/closed:(>=|<=|>|<)(\S+)/g)];
const closedAt = (pr) => Date.parse(pr.closedAt || pr.mergedAt || "");
const shown = prs.filter((pr) => state === "all" || (state === "closed" ? pr.state !== "OPEN" : pr.state === state.toUpperCase()))
  .filter((pr) => ranges.every(([, op, date]) => {
    const at = closedAt(pr), bound = Date.parse(date);
    return op === ">=" ? at >= bound : op === "<=" ? at <= bound : op === ">" ? at > bound : at < bound;
  }))
  .sort((a, b) => closedAt(b) - closedAt(a) || b.number - a.number);
process.stdout.write(JSON.stringify(shown.slice(0, Number(option("--limit") || 30))));
