#!/usr/bin/env node
// The fake gh of test/merge/builder-check-github.test.js (#956): test/helpers/fake-gh.js plus what a draft PR and a
// failed run need. `pr create --draft` marks the PR a draft (isDraft); `pr edit <n> --title/--body-file` changes it;
// `run view <id> --log-failed` prints FAKE_GH_FILE.log (GitHub's log of the failed jobs). Every call is logged as ever.
// FAKE_GH_READY_DOWN: `pr ready` is refused (#1282).
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const path = require("node:path");

const args = process.argv.slice(2);
const file = process.env.FAKE_GH_FILE;
const option = (name) => { const at = args.indexOf(name); return at < 0 ? undefined : args[at + 1]; };
const log = () => fs.appendFileSync(`${file}.calls`, `${JSON.stringify(args)}\n`);

if (process.env.FAKE_GH_READY_DOWN && args[0] === "pr" && args[1] === "ready") {
  log();
  process.stderr.write("fake gh: HTTP 502\n"); process.exitCode = 1;
} else if (args[0] === "run" && args[1] === "view" && args.includes("--log-failed")) {
  log();
  process.stdout.write(fs.existsSync(`${file}.log`) ? fs.readFileSync(`${file}.log`, "utf8") : "");
} else if (args[0] === "pr" && args[1] === "edit" && (option("--title") !== undefined || option("--body-file") !== undefined || option("--body") !== undefined)) {
  log();
  const prs = JSON.parse(fs.readFileSync(file, "utf8"));
  const pr = prs.find((one) => String(one.number) === args[2]);
  if (option("--title") !== undefined) pr.title = option("--title");
  if (option("--body-file") !== undefined) pr.body = fs.readFileSync(option("--body-file"), "utf8");
  if (option("--body") !== undefined) pr.body = option("--body");
  fs.writeFileSync(file, JSON.stringify(prs));
} else {
  const done = spawnSync(process.execPath, [path.join(__dirname, "fake-gh.js"), ...args], { encoding: "utf8", windowsHide: true, env: process.env });
  process.stdout.write(done.stdout); process.stderr.write(done.stderr); process.exitCode = done.status;
  if (done.status === 0 && args[0] === "pr" && args[1] === "create" && args.includes("--draft")) {
    const prs = JSON.parse(fs.readFileSync(file, "utf8"));
    prs.at(-1).isDraft = true;
    fs.writeFileSync(file, JSON.stringify(prs));
  }
}
