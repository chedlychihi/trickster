// #1307 part A: a project's commit rule as a real `commit-msg` hook, a small node script (no commitlint, no download).
const fs = require("node:fs");
const path = require("node:path");

/** `type: subject`, as a conventional-commit linter asks it */
const TYPED = "^(feat|fix|chore|test|docs)(\\([a-z-]+\\))?!?: [a-z]";
const WHY = "commit rule: write the subject as type: subject";

/** The hook in `main`'s .git, shared by its worktrees; install it after the fixture's own commits. → { asked() }: one { cwd, head, ok } per run */
function commitHook(main, rule = TYPED) {
  const hooks = path.join(main, ".git", "hooks"), log = path.join(hooks, "asked.jsonl");
  fs.mkdirSync(hooks, { recursive: true });
  fs.writeFileSync(path.join(hooks, "commit-msg"), `#!/usr/bin/env node
const fs = require("node:fs");
const [head, ...body] = fs.readFileSync(process.argv[2], "utf8").replace(/\\r/g, "").split("\\n").filter((line) => !line.startsWith("#"));
const ok = new RegExp(${JSON.stringify(rule)}).test(head) && [head, ...body].every((line) => line.length <= 100);
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ cwd: process.cwd(), head, ok }) + "\\n");
if (!ok) { process.stderr.write(${JSON.stringify(`${WHY}\nsee the project's guide\n`)}); process.exitCode = 1; }
`, { mode: 0o755 });
  return { asked: () => (fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\n").map(JSON.parse) : []) };
}

/** A message as one line of words, so a wrapped body can be searched */
const flat = (text) => String(text).replace(/\s+/g, " ").trim();

module.exports = { commitHook, flat, TYPED, WHY };
