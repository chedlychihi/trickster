// Shared by the fast-hooks journeys (#825, docs/specs/fast-hooks.md): a project with this package as its pinned copy, the
// entry hooks/hooks.json starts for an event, and one call of the real stub as Claude Code makes it (one JSON event on stdin).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN, saveCopy } = require("./project");
const { hashDir } = require("../../hooks/pinned");

const STUB = path.join(ROOT, "hooks", "pinned.js");

/** The names the one entry of hooks.json for this event and tool runs; asserts there is exactly one command and returns its limit */
function entry(event, tool) {
  const { hooks } = JSON.parse(fs.readFileSync(path.join(ROOT, "hooks", "hooks.json"), "utf8"));
  const found = (hooks[event] || []).filter((one) => !one.matcher || new RegExp(`^(?:${one.matcher})$`).test(tool || "")).flatMap((one) => one.hooks);
  assert.equal(found.length, 1, `one command for ${event} ${tool || ""}: ${found.map((one) => one.command).join(" | ")}`);
  const match = /^node "\$\{CLAUDE_PLUGIN_ROOT\}\/hooks\/pinned\.js"((?: [\w-]+)+)$/.exec(found[0].command);
  assert.ok(match, `the entry keeps today's form: ${found[0].command}`);
  return { names: match[1].trim().split(" "), timeout: found[0].timeout };
}

/** One call of the stub with these hook names; `raw` replaces the JSON event */
function fire(dir, names, input, { env = {}, raw } = {}) {
  return spawnSync(process.execPath, [STUB, ...names], {
    cwd: dir, encoding: "utf8", windowsHide: true, timeout: 90000, input: raw ?? JSON.stringify({ session_id: "s1", cwd: dir, ...input }),
    env: { ...process.env, CLAUDE_PROJECT_DIR: dir, TRICKSTER_LOAD_FACTOR: "3", ...env },
  });
}

/** The additionalContext and systemMessage of a run's one JSON object ("" when it printed nothing) */
function said(run) {
  const out = run.stdout.trim() ? JSON.parse(run.stdout) : {};
  return { context: out.hookSpecificOutput?.additionalContext || "", message: out.systemMessage || "" };
}

/** The pinned copy's hooks changed as `update` would have saved them: { name: source, or null to delete }; returns the copy */
function setHooks(main, changes) {
  const copy = path.join(main, ".trickster", "pkg", `v${PIN}`);
  for (const [name, source] of Object.entries(changes)) {
    const file = path.join(copy, "scripts", "hooks", `${name}.js`);
    if (source === null) fs.rmSync(file, { force: true });
    else if (source === undefined) fs.copyFileSync(path.join(ROOT, "scripts", "hooks", `${name}.js`), file);
    else fs.writeFileSync(file, source);
  }
  fs.writeFileSync(`${copy}.json`, JSON.stringify({ version: PIN, commit: "0".repeat(40), sha256: hashDir(copy) }));
  return copy;
}

/** A hook file that runs `body` in main(input) and `top` at load, both as today's script and as a `main(input)` module */
const fakeHook = (body, { top = "" } = {}) => `${top}\nfunction main(input) {\n${body}\n  return { code: 0 };\n}\nif (require.main === module) main();\nmodule.exports = { main };\n`;

/** project(t) plus the pinned copy */
function withCopy(p, options) { saveCopy(p.main, options); return p; }

/** The fact-guard call log: the sign that it ran to its end */
const logged = (main) => { try { return fs.readFileSync(path.join(main, ".trickster", "hook-calls.jsonl"), "utf8"); } catch { return ""; } };

module.exports = { STUB, entry, fire, said, setHooks, fakeHook, withCopy, logged };
