// The form of trickster's own commits and titles under a project's commit rule (#1325, docs/specs/commit-rule.md):
// today's words, and `chore: <words>` where the project refuses them. Tests: test/unit/commit-words.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const MAX = 100;
/** The tests-first label: a line of the commit message, the subject or any body line */
const labelled = (message) => /^Tests first:/im.test(String(message));

const wrap = (text) => String(text).split("\n").map((line) => line.replace(new RegExp(`(?=.{${MAX + 1}})(.{1,${MAX}}) +`, "g"), "$1\n")).join("\n");
const lower = (text) => text.charAt(0).toLowerCase() + text.slice(1);
const plain = ({ subject, body, trailer }) => [subject, body, trailer].filter(Boolean).join("\n\n");

/** The strict form: the header cut at 100, the words unchanged in the body, the trailer the last paragraph */
const chore = ({ subject, body, trailer }) =>
  [`chore: ${lower(subject)}`.slice(0, MAX).trimEnd(), wrap([subject, body].filter(Boolean).join("\n\n")), trailer].filter(Boolean).join("\n\n");

/** A commit the hooks see (`run(message)` → { status }): today's words, once more as chore: when refused */
const real = (run, parts) => {
  const first = run(plain(parts));
  return first.status === 0 ? first : run(chore(parts));
};

const call = (args, cwd) => spawnSync("git", args, { cwd, encoding: "utf8", windowsHide: true, timeout: 60000 });

function commitlint(root) {
  let names = [];
  try { names = fs.readdirSync(root); } catch { return false; }
  if (names.some((name) => name.startsWith("commitlint.config.") || name.startsWith(".commitlintrc"))) return true;
  try { return "commitlint" in JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")); } catch { return false; }
}

/** The hook's answer on a message: null without a hook, "" when it passes, else its first line */
function ask(root, message, git) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-commit-msg-"));
  try {
    const file = path.join(dir, "COMMIT_EDITMSG");
    fs.writeFileSync(file, `${message}\n`);
    const done = git(["hook", "run", "--ignore-missing", "commit-msg", "--", file], root);
    const said = `${done.stderr || ""}${done.stdout || ""}`.trim();
    if (done.status !== 0) return /is not a git command/.test(said) ? null : said.split("\n")[0].trim() || "the commit-msg hook refused";
    if (!commitlint(root)) return ""; // only a commitlint config needs to know whether a hook answered
    const hook = git(["rev-parse", "--git-path", "hooks/commit-msg"], root).stdout.trim();
    return fs.existsSync(path.resolve(root, hook)) ? "" : null;
  } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
}

/**
 * A commit (or title) no hook sees, asked in the main checkout `root` → { message, strict, refused }; `refused` is the hook's
 * line when it refuses both forms, and the message is the chore one (a collected job is never lost)
 */
function unseen(root, parts, { git = call } = {}) {
  const first = ask(root, plain(parts), git);
  if (first === "" || (first === null && !commitlint(root))) return { message: plain(parts), strict: false };
  const message = chore(parts);
  return { message, strict: true, refused: first === null ? "" : ask(root, message, git) };
}

module.exports = { labelled, plain, chore, real, unseen };
