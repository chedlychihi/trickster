// #1113 (docs/features/safety.md): a subagent never ends a story or writes trickster's own story files; the
// main conversation is unchanged. The hook runs as Claude Code runs it, one input on stdin; only Codex is faked.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");

const GUARD = path.join(ROOT, "scripts", "hooks", "fact-guard.js");
const SHELLS = ["Bash", "PowerShell"];

/** One hook run: { status, stderr } */
const hook = (p, input) => new Promise((done, fail) => {
  const child = spawn(process.execPath, [GUARD], { cwd: p.main, windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });
  let stderr = "";
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  child.stdout.resume();
  child.on("error", (error) => { child.kill(); fail(error); });
  child.on("close", (status) => done({ status, stderr }));
  child.stdin.end(JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", ...input }));
});

/**
 * Every input run as a subagent and as the main conversation, a few at a time. Returns what went wrong: a refused one
 * must exit 2 with "Blocked: ..." (naming the hand-off unless `quiet`) for a subagent; everything else exits 0.
 */
async function judge(p, refused, passed, { quiet = () => false } = {}) {
  const cases = [...refused.map((input) => ({ input, agent: true, want: 2 })), ...refused.map((input) => ({ input, agent: false, want: 0 })),
    ...passed.map((input) => ({ input, agent: true, want: 0 }))];
  const wrong = [];
  const next = async () => {
    for (let one = cases.shift(); one; one = cases.shift()) {
      const done = await hook(p, one.agent ? { ...one.input, agent_id: "a1", agent_type: "trickster:builder" } : one.input);
      const said = one.want !== 2 || (/^Blocked: /.test(done.stderr) && (quiet(one.input) || /hand-off/.test(done.stderr)));
      if (done.status !== one.want || !said) wrong.push(`${one.agent ? "subagent" : "main"} ${one.input.tool_name} ${JSON.stringify(one.input.tool_input.command ?? one.input.tool_input.file_path)}: want ${one.want}, got ${done.status} ${done.stderr.trim()}`);
    }
  };
  await Promise.all(Array.from({ length: 6 }, next));
  return wrong.sort();
}

const shell = (command, tool_name = "Bash") => ({ tool_name, tool_input: { command } });
const both = (commands) => commands.flatMap((command) => SHELLS.map((tool) => shell(command, tool)));
const file = (file_path, tool_name = "Write") => ({ tool_name, tool_input: { file_path } });

test("#1492 C D: a subagent is refused every verb that ends a story; the main conversation is not", { timeout: 120000 }, async (t) => {
  const p = project(t);
  const verbs = ["story done 5", "story drop 5", "story delete 5", "story merge 5 6", "story resolve 5", "story main merge", "story main retire",
    "story sweep apply", "story triage 5 decline", "story triage 5 duplicate", "import", "doctor --restore",
    "story put 5 into 6", "story end 5 dropped", "story accept 5"];
  const passes = ["merge 523", "story resolve 5.2", "story show 5", "story triage 5 check", "doctor",'story log 5 "done"',
    // #1492: gone verbs are no longer the guard's
    "story points 5 --apply a.txt", "story release-import", "story track todo general word"];
  assert.deepEqual(await judge(p, both(verbs.map((verb) => `trickster ${verb}`)), both(passes.map((verb) => `trickster ${verb}`))), []);
});

test("every launcher form is refused, and words inside quotes or look-alike commands pass", { timeout: 120000 }, async (t) => {
  const p = project(t);
  const pinned = path.join(p.main, ".trickster", "pkg", "v1.0.0", "bin", "trickster.js");
  const refused = [...["trickster.cmd", "trickster.exe", "node bin/trickster.js", `node "${pinned}"`, "& trickster", "VAR=x trickster", "A=1 B='two words' trickster"].map((launch) => `${launch} story done 5`),
    "cd sub && trickster story done 5", "echo ok; trickster story drop 5", "git status\ntrickster story delete 5", 'git commit -m "a \\"quoted\\" word" && trickster story done 5'];
  const passed = ['git commit -m "Notes\n\ntrickster story done 5\n"', "git commit -m 'first; trickster import'", "git commit -m \"$(cat <<'EOF'\nFix\ntrickster story done 5\nEOF\n)\"",
    'echo "trickster story done 5"', "echo trickster story done 5", 'grep "trickster story delete" docs/a.md', "node scripts/other.js story done 5", "my-trickster story done 5"];
  const here = shell("git commit -m @'\nFix\ntrickster story done 5\n'@", "PowerShell");
  assert.deepEqual(await judge(p, both(refused), [...both(passed), here]), []);
});

const STATE_FILES = ["stories.json", "facts.jsonl", "view.json", "sync.json", "check-snapshot.json", "hook-calls.jsonl", "runs.jsonl", "checks.json",
  "backups/list/manifest.jsonl", "archive.jsonl", "backups/archive.jsonl", "cards/5.md", "cards/old/5.md", "pkg/current.json", "pkg/v1.0.0/bin/trickster.js"];

/** The Windows 8.3 form of an existing path, null where the volume has none */
function shortName(full) {
  if (process.platform !== "win32") return null;
  const done = spawnSync("cmd.exe", ["/d", "/s", "/c", `"chcp 65001>nul&&for %I in ("${full}") do @echo %~sI"`], { windowsVerbatimArguments: true, encoding: "utf8", windowsHide: true, timeout: 30000 });
  const out = (done.stdout || "").trim();
  return /~\d/.test(out) && out.toLowerCase() !== full.toLowerCase() ? out : null;
}

test("a subagent cannot Write or Edit a story file in the state folder, however the path is written", { timeout: 120000 }, async (t) => {
  const p = project(t);
  const state = path.join(p.main, ".trickster");
  fs.mkdirSync(path.join(state, "cards"), { recursive: true });
  const short = shortName(state);
  const refused = [...STATE_FILES.flatMap((name) => ["Write", "Edit"].map((tool) => file(path.join(state, name), tool))),
    file(".trickster/stories.json"), file(`${p.wt}/../my project/.trickster/stories.json`), file(`${state}/cards/../facts.jsonl`),
    ...(short ? [file(path.join(short, "stories.json")), file(path.join(short, "cards", "5.md"))] : [])];
  const passed = [...["stories.json", "docs/view.json", "cards/5.md", "pkg/index.js", ".trickster/handoffs/notes.md"].map((name) => file(path.join(p.main, name))),
    file(path.join(p.wt, "test", "stories.json"), "Edit")];
  assert.deepEqual(await judge(p, refused, passed), []);
});

test("the state folder the config names is the one guarded", { timeout: 120000 }, async (t) => {
  const p = project(t, { config: minimalConfig({ state: { dir: "my state" } }) });
  fs.mkdirSync(path.join(p.main, "my state"));
  assert.deepEqual(await judge(p, [file(path.join(p.main, "my state", "stories.json")), shell('echo x > "my state/facts.jsonl"')],
    [file(path.join(p.main, ".trickster", "stories.json"))]), []);
});

test("a subagent's redirect or writing command on a story file is refused; reading, running the pinned CLI and project look-alikes pass", { timeout: 120000 }, async (t) => {
  const p = project(t);
  const main = p.main.replace(/\\/g, "/");
  const bash = [...STATE_FILES.map((name) => `echo x > .trickster/${name}`), `echo x >> "${main}/.trickster/facts.jsonl"`, "echo x | tee -a .trickster/view.json",
    "rm .trickster/cards/5.md", "cp other.js .trickster/pkg/v1.0.0/bin/trickster.js", "mv .trickster/stories.json stories.old", "sed -i s/a/b/ .trickster/sync.json", "truncate -s 0 .trickster/backups/list/manifest.jsonl"];
  const power = ["Set-Content .trickster\\stories.json x", `'x' | Out-File "${p.main}\\.trickster\\facts.jsonl"`, "Remove-Item .trickster\\check-snapshot.json",
    "Copy-Item a.txt .trickster\\cards\\5.md", "'x' >> .trickster\\hook-calls.jsonl"];
  const run = "node .trickster/pkg/v1.0.0/bin/trickster.js story show 5";
  const passed = [run, `${run} > out.txt`, "cat .trickster/stories.json", "Get-Content .trickster\\facts.jsonl", "echo x > stories.json", "echo x > docs/view.json",
    "rm cards/5.md", "cp a.js pkg/index.js", "echo x > facts.jsonl"];
  const asToday = (input) => /runs\.jsonl|checks\.json|hook-calls/.test(input.tool_input.command);
  assert.deepEqual(await judge(p, [...bash.map((command) => shell(command)), ...power.map((command) => shell(command, "PowerShell"))], both(passed), { quiet: asToday }), []);
});

test("a Codex job runs marked as an agent, so the CLI treats it as one", { timeout: 120000 }, async (t) => {
  const p = require("../helpers/codex").fixture(t);
  delete p.env.TRICKSTER_AGENT;
  let seen;
  t.mock.method(require("../../scripts/lanes/runner"), "attempt", async (cwd, { args }, env) => {
    seen = env;
    fs.writeFileSync(args[args.indexOf("-o") + 1], "DONE");
    return { code: 0, output: "" };
  });
  await require("../../scripts/codex/jobs").run(p.main, "1", { env: p.env });
  assert.equal(seen.TRICKSTER_AGENT, "codex");
});
