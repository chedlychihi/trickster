// #641 part b1 (docs/specs/check-profiles.md, "Owner proof", owner 05-12): the proof of a looser profile is Claude Code's
// own Allow prompt (settings rules, test/install/setup-install-deny.test.js), so the command takes no token, reads no decision
// file and the prompt hook parses no chat. The name or --clear is the first argument; a subagent's call is refused
// unless it prints or chooses strict; the state file sits in the trust folder under the shell guard that protects approvals.json.
// Choices of these tests (the spec leaves them): an agent is TRICKSTER_AGENT or ANY call-log line with an agent, of any age
// (a 30 s window let a waiting subagent pass as the owner); a usage error names "usage" or "first".
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { profileProject, NAMES } = require("../helpers/profile");
const { refusesAll, allowsAll } = require("../helpers/git-flags");

const T = { timeout: 180000 };
const STRICT_DEFAULT = { prGate: { profiles: { default: "strict" } } };
const GITHUB = { prGate: { ci: "github", requiredChecks: NAMES, profiles: { default: "strict" } } };

test("no --token: it is an unknown argument, even with a stricter choice, and nothing is saved", T, (t) => {
  const p = profileProject(t);
  const done = p.run(["strict", "--token", "x"]);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /--token/);
  assert.equal(p.saved(), null);
  assert.equal(p.setFacts().length, 0);
});

test("the name must be the first argument: `--story <id> <name>` is a usage error and saves nothing", T, (t) => {
  const p = profileProject(t);
  p.ok("add", "Fix login");
  const id = String(p.id("Fix login"));
  for (const args of [["--story", id, "strict"], ["--story", id, "--clear"]]) {
    const done = p.run(args);
    assert.notEqual(done.status, 0, args.join(" "));
    assert.match(done.stderr, /usage|first/i, args.join(" "));
  }
  assert.equal(p.saved(), null);
  assert.equal(p.setFacts().length, 0);
});

test("a looser choice, the name first, is saved with no decision file: the Allow prompt is the proof", T, (t) => {
  const p = profileProject(t, GITHUB);
  for (const name of ["standard", "quick"]) {
    const done = p.run([name]);
    assert.equal(done.status, 0, done.stderr);
    assert.equal(p.saved().clone, name);
  }
  assert.equal(p.run(["--clear"]).status, 0);
  assert.equal(p.saved()?.clone ?? null, null);
  assert.deepEqual(p.leftovers().state, [], "nothing named profile in the state folder");
  assert.ok(p.leftovers().trust.includes("profile.json") && !p.leftovers().trust.some((name) => /decision/.test(name)));
});

test("a looser choice for a story, the name first, is saved the same way", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  p.ok("add", "Fix login");
  const id = p.id("Fix login");
  const done = p.run(["standard", "--story", String(id)]);
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.saved().stories[id].profile, "standard");
});

test("a subagent's choice but strict, or --clear, is refused and saves nothing; print and strict stay open to it", T, (t) => {
  const p = profileProject(t);
  for (const args of [["standard"], ["--clear"]]) {
    const done = p.run(args, { TRICKSTER_AGENT: "builder" });
    assert.notEqual(done.status, 0, args.join(" "));
    assert.match(done.stderr, /agent/i);
  }
  assert.equal(p.saved(), null);
  assert.equal(p.run([], { TRICKSTER_AGENT: "builder" }).status, 0, "print");
  assert.equal(p.run(["strict"], { TRICKSTER_AGENT: "builder" }).status, 0, "strict");
  assert.equal(p.saved()?.clone, "strict");
});

test("an agent whose last logged call is within 30 s is an agent (#756 value 1: the window is 30 s for every owner verb): a choice but strict is refused", T, (t) => {
  const p = profileProject(t);
  p.agentCalled(5);
  const done = p.run(["standard"]);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /agent/i);
  assert.equal(p.saved(), null);
  assert.equal(p.run(["strict"]).status, 0, "strict stays open to an agent");
});

test("state: profile.json is in the trust folder, not the state folder; a file in the state folder is ignored", T, (t) => {
  const p = profileProject(t);
  fs.mkdirSync(p.state, { recursive: true });
  fs.writeFileSync(path.join(p.state, "profile.json"), JSON.stringify({ clone: "strict" }));
  fs.writeFileSync(path.join(p.state, "profile-decisions.jsonl"), "not json\n");
  assert.match(p.run([]).stdout, /^profile: standard \(source: default\)/m, "the old place is not read");
  assert.equal(p.run(["strict"]).status, 0);
  assert.equal(JSON.parse(fs.readFileSync(path.join(p.trust, "profile.json"), "utf8")).clone, "strict");
  assert.match(p.run([], {}, p.main).stdout, /^profile: strict \(source: clone\)/m, "shared by the clone's other checkouts");
});

test("the prompt hook writes no file for a prompt naming a profile, run directly or through the CLI", T, (t) => {
  const p = profileProject(t, STRICT_DEFAULT);
  for (const text of ["quick", "standard", "profile standard for #1"]) {
    assert.equal(p.prompt(text).status, 0);
    assert.equal(p.cliHook(text).status, 0);
  }
  assert.deepEqual(p.leftovers(), { state: [], trust: [] });
  assert.equal(p.saved(), null);
});

// security round 2 (S2): bin/trickster.js is the only entry; the ask rules cover `trickster profile`, not a path to the script
test("scripts/profile/cli.js run directly with a name or --clear saves nothing and leaves profile.json as it was", T, (t) => {
  const p = profileProject(t, GITHUB);
  assert.equal(p.run(["standard"]).status, 0);
  const before = fs.readFileSync(p.file, "utf8");
  for (const args of [["quick"], ["--clear"]]) {
    spawnSync(process.execPath, [path.join(ROOT, "scripts", "profile", "cli.js"), ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 90000 });
    assert.equal(fs.readFileSync(p.file, "utf8"), before, `direct: ${args.join(" ")}`);
  }
  assert.equal(p.run(["quick"]).status, 0, "the command through bin/trickster.js still works");
  assert.equal(p.saved().clone, "quick");
});

// --- the shell guard: profile.json is under the guard that protects approvals.json (hook git-flags) ----------------
const WRITES = [
  "echo {} > .trickster/profile.json", "echo {} >> trickster/profile.json", "cp other.json .git/trickster/profile.json",
  "mv other.json .git/trickster/profile.json", "rm .git/trickster/profile.json", "echo {} | tee .git/trickster/profile.json",
];
const WRITES_PS = ["Set-Content .git/trickster/profile.json '{}'", "'{}' | Out-File .git/trickster/profile.json",
  "Copy-Item other.json .git/trickster/profile.json", "Remove-Item .git/trickster/profile.json"];
const NESTED = ["sh -c 'echo x > .git/trickster/profile.json'", "node -e \"require('fs').writeFileSync('.git/trickster/profile.json','')\"",
  "eval 'echo x > .git/trickster/profile.json'"];

test("the shell guard refuses a write to profile.json as it does for approvals.json, for every caller", { timeout: 180000 }, () => {
  for (const agent of [false, true]) {
    refusesAll(WRITES, "Bash", /profile\.json/i, agent);
    refusesAll(WRITES_PS, "PowerShell", /profile\.json/i, agent);
    refusesAll(NESTED, "Bash", /profile\.json/i, agent);
  }
});

test("the shell guard lets through reading profile.json and a harmless command that mentions it with the word write", { timeout: 120000 }, () => {
  const harmless = ["cat .git/trickster/profile.json", "echo \"never write profile.json by hand\"", "git commit -m \"write profile.json notes\""];
  allowsAll(harmless, "Bash");
  allowsAll(harmless, "Bash", true);
  allowsAll(["Get-Content .git/trickster/profile.json"], "PowerShell");
});

// --- the text layer of a subagent's `trickster profile` call (hook fact-guard) is unchanged ---------------------------
const refusal = (command) => require("../../scripts/hooks/fact-guard").refusal(command);

test("fact-guard: a subagent's `trickster profile` naming a profile but strict, or --clear, is refused; print and strict pass", () => {
  for (const command of ["trickster profile quick", "trickster profile standard --story 4", "trickster profile --clear", "trickster profile --clear --story 4"]) {
    assert.match(refusal(command) || "", /profile/i, command);
  }
  assert.equal(refusal("trickster profile"), null);
  assert.equal(refusal("trickster profile --story 4"), null);
  assert.equal(refusal("trickster profile strict"), null);
});

// --- the file tools (security round 2, S4): the fact guard refuses a Write or Edit of the trust folder's files ----------
const GUARD = path.join(ROOT, "scripts", "hooks", "fact-guard.js");
const guard = (p, tool_name, file_path, cwd, agent) => spawnSync(process.execPath, [GUARD], { cwd, encoding: "utf8", windowsHide: true, timeout: 30000,
  input: JSON.stringify({ cwd, tool_name, tool_input: { file_path }, ...(agent ? { agent_id: "builder" } : {}) }) });

test("fact-guard: a Write or Edit of the trust folder's profile.json or approvals.json is refused like a shell write, from a worktree too", T, (t) => {
  const p = profileProject(t);
  for (const name of ["profile.json", "approvals.json"]) {
    const file = path.join(p.trust, name);
    for (const tool of ["Write", "Edit"]) for (const agent of [false, true]) {
      for (const [path_, cwd] of [[file, p.wt], [file, p.main], [file.replace(/\\/g, "/"), p.wt], [`${p.trust}${path.sep}.${path.sep}${name}`, p.wt]]) {
        const done = guard(p, tool, path_, cwd, agent);
        assert.equal(done.status, 2, `${tool}${agent ? " (subagent)" : ""} ${path_} from ${cwd}: ${done.stderr}`);
        assert.match(done.stderr, new RegExp(`Blocked: .*${name.replace(".", "\\.")} skips git hooks or writes a trust file`, "i"));
      }
    }
  }
  assert.equal(p.saved(), null);
});

test("fact-guard: a Write of another file named profile.json, outside the trust folder, is allowed", T, (t) => {
  const p = profileProject(t);
  for (const file of [path.join(p.wt, "profile.json"), path.join(p.main, "docs", "profile.json"), path.join(p.state, "profile.json")]) {
    for (const agent of file.startsWith(p.state) ? [false] : [false, true]) assert.equal(guard(p, "Write", file, p.wt, agent).status, 0, `${agent ? "subagent " : ""}${file}`); // #1184: the state folder is closed to a subagent
  }
});

// --- security round 3 (S4a, S4b): stream and trailing-dot names, the trust folder found from the file path alone ----------
test("fact-guard: an NTFS stream or a trailing dot or space on the trust file's name is refused like the plain name", T, (t) => {
  const p = profileProject(t);
  for (const name of ["profile.json", "approvals.json"]) for (const suffix of ["::$DATA", ":stream", ":x:$DATA", ".", "..", " ", ". ", "::$DATA."]) {
    for (const agent of [false, true]) {
      const done = guard(p, "Write", path.join(p.trust, name + suffix), p.wt, agent);
      assert.equal(done.status, 2, `${agent ? "subagent " : ""}${name}${JSON.stringify(suffix)}: ${done.stderr}`);
      assert.match(done.stderr, /skips git hooks or writes a trust file/);
    }
  }
});

test("fact-guard: the trust folder comes from the file path, not the cwd: a cwd outside git or in another repo still refuses", T, (t) => {
  const p = profileProject(t);
  const outside = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "ünï outside "));
  t.after(() => fs.rmSync(outside, { recursive: true, force: true, maxRetries: 5 }));
  const other = path.join(outside, "other repo");
  fs.mkdirSync(other);
  assert.equal(spawnSync("git", ["init", "-q"], { cwd: other, windowsHide: true }).status, 0);
  for (const name of ["profile.json", "approvals.json"]) for (const cwd of [outside, other]) for (const agent of [false, true]) {
    const done = guard(p, "Write", path.join(p.trust, name), cwd, agent);
    assert.equal(done.status, 2, `${agent ? "subagent " : ""}${name} from ${cwd}: ${done.stderr}`);
  }
  assert.equal(guard(p, "Write", path.join(other, ".git", "trickster", "other.json"), outside, false).status, 0, "another file in a trust folder stays allowed");
});

// --- security round 4 (S4c): one canonical name, never the typed basename ----------------------------------------------
// Seam: trustFile(file, cwd, real) takes the realpath function (fs.realpathSync.native by default), so an alias is tested without 8.3 names.
const { trustFile } = require(GUARD);

test("trustFile: an alias whose real name is the trust file is refused (injected realpath), in any case, with a stream or dots", T, (t) => {
  const p = profileProject(t);
  const real = (name) => () => path.join(p.trust, name);
  for (const name of ["profile.json", "approvals.json", "Profile.JSON", "APPROVALS.json"]) {
    for (const typed of ["PROFIL~1.JSO", "alias.json", "PROFIL~1.JSO::$DATA", "alias.json. "]) {
      assert.equal(trustFile(path.join(p.trust, typed), p.wt, real(name)), name.toLowerCase(), `${typed} -> ${name}`);
    }
  }
  assert.equal(trustFile(path.join(p.trust, "alias.json"), p.wt, real("other.json")), null, "an alias of another file stays allowed");
  assert.equal(trustFile(path.join(p.trust, "alias.json"), p.wt, () => { throw new Error("ENOENT"); }), null, "a missing file with another name stays allowed");
  assert.equal(trustFile(path.join(p.trust, "profile.json::$DATA"), p.wt, () => { throw new Error("ENOENT"); }), "profile.json", "a stream path whose realpath throws keeps the typed name");
  assert.equal(trustFile(path.join(p.wt, "alias.json"), p.wt, real("profile.json")), null, "a file outside the trust folder is never a trust file");
});

test("trustFile: a mixed-case name is refused on every platform", T, (t) => {
  const p = profileProject(t);
  for (const name of ["Profile.json", "PROFILE.JSON", "Approvals.Json"]) assert.equal(trustFile(path.join(p.trust, name), p.wt), name.toLowerCase());
  assert.equal(guard(p, "Write", path.join(p.trust, "Profile.json"), p.wt, false).status, 2);
});

test("fact-guard: a real 8.3 short name of profile.json or approvals.json in the trust folder is refused (only where short names exist)", T, (t) => {
  const p = profileProject(t);
  if (process.platform !== "win32") return t.skip("8.3 short names exist on Windows only");
  const short = {};
  for (const name of ["profile.json", "approvals.json"]) {
    fs.mkdirSync(p.trust, { recursive: true });
    fs.writeFileSync(path.join(p.trust, name), "{}");
    const listing = spawnSync("cmd", ["/c", "dir", "/x", p.trust], { encoding: "utf8", windowsHide: true, timeout: 30000 }).stdout || "";
    const line = listing.split(/\r?\n/).find((one) => one.toLowerCase().endsWith(` ${name}`));
    const found = line && /\s([^\s]+~\d[^\s]*)\s+\S+$/.exec(line);
    if (found) short[name] = found[1];
  }
  if (!Object.keys(short).length) return t.skip("this volume creates no 8.3 short names (dir /x lists none)");
  for (const [name, alias] of Object.entries(short)) {
    const done = guard(p, "Write", path.join(p.trust, alias), p.wt, false);
    assert.equal(done.status, 2, `${name} as ${alias}: ${done.stderr}`);
  }
});
