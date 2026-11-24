#!/usr/bin/env node
// A fake `gh` for the tests (spec Test plan: GitHub is faked), run through TRICKSTER_GH: `pr list` prints the PRs of
// the JSON file FAKE_GH_FILE, filtered by --state, --search closed: ranges and --limit, newest closures first.
// Each call is appended to FAKE_GH_FILE.calls (one line of arguments) so a test can count them.
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");

const args = process.argv.slice(2);
const option = (name) => { const at = args.indexOf(name); return at < 0 ? undefined : args[at + 1]; };
const file = process.env.FAKE_GH_FILE;
fs.appendFileSync(`${file}.calls`, `${JSON.stringify(args)}\n`);
if (process.env.FAKE_GH_DOWN) { process.stderr.write("fake gh: could not connect\n"); process.exit(1); }
if (args[0] !== "pr" || args[1] !== "list") { other(); return; }
const prs = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
const state = option("--state") || "open";
const ranges = [...(option("--search") || "").matchAll(/closed:(>=|<=|>|<)(\S+)/g)];
const closedAt = (pr) => Date.parse(pr.closedAt || pr.mergedAt || "");
const shown = prs.filter((pr) => !option("--head") || pr.headRefName === option("--head"))
  .filter((pr) => !option("--base") || pr.baseRefName === option("--base"))
  .filter((pr) => state === "all" || (state === "closed" ? pr.state !== "OPEN" : pr.state === state.toUpperCase()))
  .filter((pr) => ranges.every(([, op, date]) => {
    const at = closedAt(pr), bound = Date.parse(date);
    return op === ">=" ? at >= bound : op === "<=" ? at <= bound : op === ">" ? at > bound : at < bound;
  }))
  .sort((a, b) => closedAt(b) - closedAt(a) || b.number - a.number);
process.stdout.write(JSON.stringify(shown.slice(0, Number(option("--limit") || 30))));

function other() {
  const load = (name, fallback) => fs.existsSync(name) ? JSON.parse(fs.readFileSync(name, "utf8")) : fallback;
  const save = (name, value) => fs.writeFileSync(name, JSON.stringify(value));
  const answer = (value) => process.stdout.write(JSON.stringify(value));
  const git = (...argv) => execFileSync("git", argv, { encoding: "utf8", windowsHide: true }).trim();
  if (args[0] === "api") {
    const sha = args[1].match(/(?:statuses|commits)\/([a-f0-9]+)/)?.[1];
    const name = `${file}.statuses`;
    const statuses = load(name, {});
    if (args.includes("--method") || args.includes("-X")) {
      if (process.env.FAKE_GH_POST_DOWN) { process.stderr.write("status post failed"); process.exitCode = 1; return; }
      const field = (key) => args.find((arg) => arg.startsWith(`${key}=`))?.slice(key.length + 1);
      const status = { context: field("context"), state: field("state"), description: field("description") };
      statuses[sha] = [status, ...(statuses[sha] || [])]; save(name, statuses); answer(status);
    } else answer(statuses[sha] || []);
    return;
  }
  const prs = load(file, []);
  if (args[0] === "pr" && args[1] === "create") {
    const branch = option("--head") || git("branch", "--show-current");
    const number = Math.max(0, ...prs.map((pr) => pr.number)) + 1;
    const pr = { number, state: "OPEN", title: option("--title"), body: fs.readFileSync(option("--body-file"), "utf8"),
      headRefName: branch, headRefOid: git("rev-parse", "HEAD"), baseRefName: option("--base"), url: `https://example.test/pr/${number}` };
    prs.push(pr); save(file, prs); process.stdout.write(`${pr.url}\n`); return;
  }
  const pr = prs.find((one) => String(one.number) === args[2] || one.headRefName === args[2]);
  if (args[0] === "pr" && args[1] === "view" && pr) { answer(pr); return; }
  if (args[0] === "pr" && args[1] === "merge" && pr) {
    pr.state = "MERGED"; pr.mergedAt = new Date().toISOString(); pr.closedAt = pr.mergedAt;
    pr.mergeCommit = { oid: pr.headRefOid };
    pr.mergeBody = option("--body-file") ? fs.readFileSync(option("--body-file"), "utf8") : option("--body");
    save(file, prs); return;
  }
  process.stderr.write(`fake gh: no ${args.join(" ")}\n`); process.exitCode = 1;
}
