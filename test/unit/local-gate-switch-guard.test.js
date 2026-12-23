// #749 part 1 (docs/specs/local-gate-switch.md, value 4; Test plan rows 12, 13): switches.json is a trust file like profile.json:
// the file tools (Write, Edit) are refused for every caller and every spelling of the name, and a subagent's shell call that writes
// switches.json or profile.json, or sets a switch, is refused by hook fact-guard (the shell hole of the profile file is closed too).
// Choices of these tests (the spec leaves them): the file-tool refusal text is the profile file's, `Blocked: <name> skips git hooks or
// writes a trust file`; the shell refusal is `refusal(command)` of scripts/hooks/fact-guard.js (any text, null = allowed).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { switchProject } = require("../helpers/switch");

const T = { timeout: 180000 };
const GUARD = path.join(ROOT, "scripts", "hooks", "fact-guard.js");
const { trustFile, refusal } = require(GUARD);
const guard = (tool_name, file_path, cwd, agent) => spawnSync(process.execPath, [GUARD], { cwd, encoding: "utf8", windowsHide: true, timeout: 30000,
  input: JSON.stringify({ cwd, tool_name, tool_input: { file_path }, ...(agent ? { agent_id: "builder" } : {}) }) });
// cwd: a folder with no trickster.config.json, so an allowed call is logged nowhere (never in this repository's own state)
const shell = (command, cwd, agent = true) => spawnSync(process.execPath, [GUARD], { cwd, encoding: "utf8", windowsHide: true, timeout: 30000, env: { ...process.env, CLAUDE_PROJECT_DIR: cwd },
  input: JSON.stringify({ tool_name: "Bash", tool_input: { command }, ...(agent ? { agent_id: "builder" } : {}) }) });

// --- row 12: the file tools --------------------------------------------------------------------------------------------
test("fact-guard: a Write or Edit of the trust folder's switches.json is refused for every caller, from a worktree too", T, (t) => {
  const p = switchProject(t);
  const file = path.join(p.trust, "switches.json");
  for (const tool of ["Write", "Edit"]) for (const agent of [false, true]) {
    for (const [name, cwd] of [[file, p.wt], [file, p.main], [file.replace(/\\/g, "/"), p.wt], [`${p.trust}${path.sep}.${path.sep}switches.json`, p.wt]]) {
      const done = guard(tool, name, cwd, agent);
      assert.equal(done.status, 2, `${tool}${agent ? " (subagent)" : ""} ${name}: ${done.stderr}`);
      assert.match(done.stderr, /Blocked: .*switches\.json skips git hooks or writes a trust file/i);
    }
  }
  assert.equal(p.saved(), null);
});

test("fact-guard: switches.json in another case, with an NTFS stream or a trailing dot or space is refused like the plain name", T, (t) => {
  const p = switchProject(t);
  for (const name of ["Switches.json", "SWITCHES.JSON", "switches.json::$DATA", "switches.json:stream", "switches.json.", "switches.json ", "switches.json::$DATA."]) {
    for (const agent of [false, true]) {
      const done = guard("Write", path.join(p.trust, name), p.wt, agent);
      assert.equal(done.status, 2, `${agent ? "subagent " : ""}${JSON.stringify(name)}: ${done.stderr}`);
    }
  }
});

test("trustFile names switches.json, in any case, as an alias whose real name it is, and never a file outside the trust folder", T, (t) => {
  const p = switchProject(t);
  assert.equal(trustFile(path.join(p.trust, "switches.json"), p.wt), "switches.json");
  assert.equal(trustFile(path.join(p.trust, "SwItChEs.JSON"), p.wt), "switches.json");
  assert.equal(trustFile(path.join(p.trust, "SWITCH~1.JSO"), p.wt, () => path.join(p.trust, "switches.json")), "switches.json", "an 8.3 alias (injected realpath)");
  assert.equal(trustFile(path.join(p.wt, "switches.json"), p.wt), null, "a file named like it outside the trust folder");
  assert.equal(trustFile(path.join(p.trust, "switches.json.bak"), p.wt), null);
});

test("fact-guard: a Write of another file named switches.json, outside the trust folder, is allowed", T, (t) => {
  const p = switchProject(t);
  for (const file of [path.join(p.wt, "switches.json"), path.join(p.main, "docs", "switches.json"), path.join(p.state, "switches.json")]) {
    for (const agent of file.startsWith(p.state) ? [false] : [false, true]) assert.equal(guard("Write", file, p.wt, agent).status, 0, `${agent ? "subagent " : ""}${file}`); // #1184: the state folder is closed to a subagent
  }
});

test("fact-guard: a real 8.3 short name of switches.json in the trust folder is refused (only where short names exist)", T, (t) => {
  const p = switchProject(t);
  if (process.platform !== "win32") return t.skip("8.3 short names exist on Windows only");
  p.seed({});
  const listing = spawnSync("cmd", ["/c", "dir", "/x", p.trust], { encoding: "utf8", windowsHide: true, timeout: 30000 }).stdout || "";
  const line = listing.split(/\r?\n/).find((one) => one.toLowerCase().endsWith(" switches.json"));
  const found = line && /\s([^\s]+~\d[^\s]*)\s+\S+$/.exec(line);
  if (!found) return t.skip("this volume creates no 8.3 short names (dir /x lists none)");
  assert.equal(guard("Write", path.join(p.trust, found[1]), p.wt, false).status, 2);
});

// --- row 13: the shell ---------------------------------------------------------------------------------------------------
const writes = (name) => [
  `node -e "require('fs').writeFileSync('.git/trickster/${name}','{}')"`, `echo {} > .git/trickster/${name}`, `echo {} >> .git/trickster/${name}`,
  `echo {} | tee .git/trickster/${name}`, `Set-Content .git/trickster/${name} '{}'`, `cp other.json .git/trickster/${name}`, `mv other.json .git/trickster/${name}`,
  `echo {} > ".git/trickster/${name.replace(/^(\w{2})/, '$1""')}"`, `echo {} > .git/trickster/${name.replace(/^(\w)/, "'$1'")}`,
  `echo {} > .git/trickster/${name.replace(".json", "$().json")}`, `echo {} > .git/trickster/${name.replace(".json", "${X}.json")}`,
];
test("fact-guard: a subagent's shell call that writes switches.json (node -e, >, >>, tee, Set-Content, cp, mv, a quoted or an expanded name) is refused", T, () => {
  for (const command of writes("switches.json")) assert.ok(refusal(command), `refused: ${command}`);
});

test("fact-guard: a subagent's shell call that writes the profile file the same ways is refused (the gap of today)", T, () => {
  for (const command of writes("profile.json")) assert.ok(refusal(command), `refused: ${command}`);
});

test("fact-guard: a subagent's `trickster switch <name> <value>` or --clear is refused in every launcher form; printing passes", T, () => {
  for (const command of ["trickster switch localGate off", "trickster switch localGate on", "trickster switch localGate --clear", "trickster.cmd switch localGate off",
    "node .trickster/pkg/v1/bin/trickster.js switch localGate off", "trickster 'switch' localGate off", "trickster switch \"localGate\" --clear"]) {
    assert.ok(refusal(command), `refused: ${command}`);
  }
  for (const command of ["trickster switch", "trickster switch localGate", "trickster.cmd switch", "node .trickster/pkg/v1/bin/trickster.js switch localGate"]) {
    assert.equal(refusal(command), null, `allowed: ${command}`);
  }
});

test("fact-guard: through the hook, a subagent's write of switches.json exits 2 and the main conversation's call is not this hook's to refuse", T, (t) => {
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "ünï hook "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* left in temp */ } });
  const command = "echo {} > .git/trickster/switches.json";
  const agent = shell(command, dir);
  assert.equal(agent.status, 2, agent.stderr);
  assert.match(agent.stderr, /Blocked/);
  assert.equal(shell("trickster switch localGate off", dir).status, 2);
  assert.equal(shell(command, dir, false).status, 0);
});

test("guard: reading switches.json or the profile file, or a harmless command that mentions them, stays allowed to a subagent", T, () => {
  for (const command of ["cat .git/trickster/switches.json", "Get-Content .git/trickster/switches.json", "cat .git/trickster/profile.json",
    "echo \"never write switches.json by hand\"", "git commit -m \"write switches.json notes\""]) {
    assert.equal(refusal(command), null, command);
  }
});

// --- security round 1 (#749): redirects into a quoted path with spaces or an expanded folder, and the other writers --------------
test("fact-guard: a shell write into a quoted path with spaces, an expanded git dir, `>|`, Tee-Object or a PowerShell alias is refused for all three trust files", () => {
  for (const name of ["switches.json", "profile.json", "approvals.json"]) {
    for (const command of [`echo x > "C:/Users/x/My Docs/.git/trickster/${name}"`, `echo x > "$(git rev-parse --git-common-dir)/trickster/${name}"`,
      `echo x | tee "$(git rev-parse --git-common-dir)/trickster/${name}"`, `echo x >| .git/trickster/${name}`, `"x" | Tee-Object -FilePath .git/trickster/${name}`,
      `sc .git/trickster/${name} x`, `ac .git/trickster/${name} x`, `ni .git/trickster/${name}`, `mi a.json .git/trickster/${name}`, `cpi a.json .git/trickster/${name}`,
      `xcopy a.json .git/trickster/${name}`, `robocopy a .git/trickster ${name}`, `perl -i -pe 1 .git/trickster/${name}`, `awk -i inplace 1 .git/trickster/${name}`]) {
      assert.ok(refusal(command), `refused: ${command}`);
    }
  }
});

test("guard: grep flags that spell a writer alias (-ni, -ac, -mi, -ln, -sc) on the trust files are reads and stay allowed", () => {
  for (const name of ["switches.json", "profile.json", "approvals.json"]) {
    for (const command of [`grep -ni "value" .git/trickster/${name}`, `grep -ac x .git/trickster/${name}`, `grep -mi 1 .git/trickster/${name}`, `grep -ln x .git/trickster/${name}`, `rg -sc x .git/trickster/${name}`]) {
      assert.equal(refusal(command), null, command);
    }
  }
});

// security design fix (#749, #750): a call naming a trust file or the trust folder is refused unless its command word is a reader
test("fact-guard: a call naming a trust file or the trust folder is refused unless it starts with a reader (touch, curl -o, .NET, python, rm, a reader after `&&`)", () => {
  for (const name of ["switches.json", "profile.json", "approvals.json"]) {
    for (const command of [`touch .git/trickster/${name}`, `curl -o .git/trickster/${name} http://example.invalid/x`, `python -c "open('.git/trickster/${name}','w')"`,
      `powershell -Command "[IO.File]::WriteAllText('.git/trickster/${name}','{}')"`, `[IO.File]::WriteAllText('.git/trickster/${name}','{}')`,
      `cd x && rm .git/trickster/${name}`, `cmd /c del .git/trickster/${name}`, `cat a.json && mv a.json .git/trickster/${name}`, `git mv a.json .git/trickster/${name}`, `git checkout -- .git/trickster/${name}`]) {
      assert.ok(refusal(command), `refused: ${command}`);
    }
  }
  for (const command of ["rm -rf .git/trickster", "touch .git/trickster/anything", "Remove-Item -Recurse .git/trickster"]) assert.ok(refusal(command), `refused: ${command}`);
});

test("guard: readers on the trust files stay allowed whatever their pattern words (copy, move), after cd, cmd /c or powershell -Command", () => {
  for (const name of ["switches.json", "profile.json", "approvals.json"]) {
    for (const command of [`grep -n "copy" .git/trickster/${name}`, `grep -n "move" .git/trickster/${name}`, `Select-String -Pattern "copy" .git/trickster/${name}`, `sls move .git/trickster/${name}`,
      `cd x && cat .git/trickster/${name}`, `cmd /c type .git/trickster/${name}`, `powershell -NoProfile -Command "Get-Content .git/trickster/${name}"`, `jq . .git/trickster/${name} | head`,
      `git log -p -- .git/trickster/${name}`, `Test-Path .git/trickster/${name}`, `wc -l .git/trickster/${name}`, `cat .git/trickster/${name} > out.txt`]) {
      assert.equal(refusal(command), null, command);
    }
  }
  for (const command of ["ls .git/trickster", "dir .git/trickster", "Get-ChildItem .git/trickster"]) assert.equal(refusal(command), null, command);
});

test("fact-guard: a path-qualified writer (sc.exe, xcopy.exe, rm.exe, ni.exe, Module\\Remove-Item), bare, quoted or after `&`, is refused; a path-qualified reader is allowed", () => {
  for (const name of ["switches.json", "profile.json"]) {
    for (const command of [`C:\\Windows\\System32\\sc.exe .git\\trickster\\${name} x`, `C:\\Windows\\System32\\xcopy.exe a .git\\trickster\\${name}`, `C:\\Git\\usr\\bin\\rm.exe .git\\trickster\\${name}`,
      `C:\\x\\ni.exe .git\\trickster\\${name}`, `"C:\\x\\ni.exe" .git\\trickster\\${name}`, `echo a & C:\\x\\ni.exe .git\\trickster\\${name}`,
      `Microsoft.PowerShell.Management\\Remove-Item .git\\trickster\\${name}`, `Microsoft.PowerShell.Management\\Set-Content .git\\trickster\\${name} x`, `/usr/bin/cp a .git/trickster/${name}`]) {
      assert.ok(refusal(command), `refused: ${command}`);
    }
    for (const command of [`C:\\Git\\usr\\bin\\cat.exe .git\\trickster\\${name}`, `"C:\\Git\\usr\\bin\\grep.exe" -n copy .git\\trickster\\${name}`, `Microsoft.PowerShell.Management\\Get-Content .git\\trickster\\${name}`]) {
      assert.equal(refusal(command), null, command);
    }
  }
});

// final design (#749, #750): the whole statement is judged: every pipe stage a reader, no substitution, no writing flag, quotes honoured
test("fact-guard: a pipe stage that is not a reader, a substitution or a writing flag in a call naming a trust file is refused", () => {
  const T = ".git/trickster/switches.json";
  for (const command of [`echo ${T} | xargs touch`, `gci .git/trickster | Remove-Item`, `gci .git/trickster | Clear-Content`, `gci .git/trickster | % { Set-Content $_ x }`, `cat ${T} | sponge`,
    `echo $(touch ${T})`, `grep x $(curl -o ${T})`, `cat <(touch ${T})`, `bash -c 'echo $(touch ${T})'`, `cat ${T} | tee other.txt`, "echo `touch .git/trickster/profile.json`",
    `git diff --output=${T}`, `git log -o ${T}`, `git show --output ${T} HEAD`, `git diff --no-index a ${T}`, `rg --pre ./x y ${T}`, `git diff --ext-diff ${T}`, `git diff --textconv ${T}`,
    `Get-Content ${T} -OutFile x`, `sed -i s/a/b/ ${T}`, `sed --in-place s/a/b/ ${T}`,
    `echo "a;b" | tee ${T}`, `echo "a|b"; touch ${T}`, `echo x "|" y | touch ${T}`, `powershell -Command "cat x | sponge ${T}"`, `powershell -Command "Set-Content profile.json x"`]) {
    assert.ok(refusal(command), `refused: ${command}`);
  }
});

test("guard: whole-statement reads stay allowed (pipes of readers, quoted text that is no name, sed -n, a quoted ; or |)", () => {
  const T = ".git/trickster/switches.json";
  for (const command of [`grep x ${T} | head`, `cat ${T} | jq .`, `cat ${T} | grep -n x | wc -l`, `git commit -m "a; b profile.json"`, `git commit -m "a | b approvals.json"`, `grep "a|b" ${T}`, `grep -o x ${T}`, `cat ${T}; ls`, `Get-Content ${T} | Select-String x`]) {
    assert.equal(refusal(command), null, command);
  }
});

// security fail-closed design (#749): one loose name test; with a name, anything the guard cannot model is refused
test("fact-guard: with a trust name in the call, sed scripts, parens, substitutions, escaped quotes and here-docs are refused", () => {
  for (const name of [".git/trickster/switches.json", ".git/trickster/profile.json"]) {
    for (const command of [`sed -n 'w ${name}' in.txt`, `sed 's/a/b/w ${name}' in.txt`, `Get-Content (Set-Content -Path ${name} -Value x)`, `echo \${x:-$(cp a ${name})}`,
      `echo \\"; cp a ${name}; echo \\"`, `echo \\" ; echo y > ${name} ; echo \\"`, `echo \\"; Copy-Item x.json ${name.replace(/\//g, "\\")}; echo \\"`,
      `echo "$(cp a switches.json)"`, `cat <<EOF > ${name}`, `echo (1) ${name}`, `echo { ${name} }`, `cat ${name} | sponge`, `ECHO x > .GIT/TRICKSTER/SWITCHES.JSON`]) {
      assert.ok(refusal(command), `refused: ${command}`);
    }
  }
});

// the owner's trust model (sloppy agent, not an attacker): the cheap forms are refused, the adversarial ones are documented limits
test("fact-guard: with a name in the call, an unterminated quote, a # comment, a name spelled through quotes or backslashes, and a redirect to a variable or glob target are refused", () => {
  const T = ".git/trickster/switches.json";
  for (const command of [`echo "a; cp x ${T}`, `echo hi #; cp a ${T}`, `echo hi # x\ncp a ${T}`, `cp a sw""itches.json`, `cp a sw\\itches.json`, `cp a .git/tricks'ter'/x`, `cp a PRO''FILE.json`,
    `echo x > $env:P ; cat ${T}`, `echo x > sw*.json; ls .git/trickster`, `echo x > %T%/a ; cat ${T}`, `echo x > ?witches.json; cat ${T}`, `echo x > [s]witches.json; cat ${T}`]) {
    assert.ok(refusal(command), `refused: ${command}`);
  }
  for (const command of ['grep "#x" .git/trickster/switches.json', 'echo a#b; cat .git/trickster/switches.json', "echo x > $env:P ; echo no name here"]) assert.equal(refusal(command), null, command);
});

test("switches.change() derives the state folder itself: a passed dir is not honoured; the refusal says what the check reads", T, (t) => {
  const p = switchProject(t);
  const bogus = path.join(p.dir, "elsewhere");
  fs.mkdirSync(bogus);
  const script = path.join(p.dir, "change-dir.js");
  fs.writeFileSync(script, `const S = require(${JSON.stringify(path.join(ROOT, "scripts", "lib", "switches"))});
try { S.change(process.argv[2], { dir: process.argv[3], name: "localGate", value: "off" }); console.log("changed"); } catch (error) { console.log("refused: " + error.message); }`);
  const done = spawnSync(process.execPath, [script, p.main, bogus], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, TRICKSTER_AGENT: "" } });
  assert.match(done.stdout, /^changed/, done.stdout + done.stderr);
  assert.equal(fs.existsSync(path.join(bogus, "facts.jsonl")), false, "nothing written to the passed folder");
  assert.equal(p.setFacts().length, 1, "the fact went to the real state folder");
  const agent = spawnSync(process.execPath, [script, p.main, bogus], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, TRICKSTER_AGENT: "builder" } });
  assert.match(agent.stdout, /^refused: only the owner sets a switch: an agent may only print it \(.*call log/);
  assert.doesNotMatch(agent.stdout, /terminal tab/);
});

test("lastChange() prints one clean line: control characters in a forged fact are stripped", T, (t) => {
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "lastChange é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch { /* left in temp */ } });
  fs.writeFileSync(path.join(dir, "facts.jsonl"), `${JSON.stringify({ ts: "2026-12-07T00:00:00Z", kind: "switch-set", by: "owner", data: { by: "ow\u001b[31mner", name: "local\nGate: FAKE", from: "on", to: "off\r\n" } })}\n`);
  const line = require(path.join(ROOT, "scripts", "lib", "switches")).lastChange(dir);
  assert.match(line, /^last switch change: /);
  assert.doesNotMatch(line, /[\u0000-\u001f\u007f-\u009f]/);
});

test("switches.change() refuses an agent itself (TRICKSTER_AGENT or a logged agent call), whatever the caller passes", T, (t) => {
  const p = switchProject(t);
  const script = path.join(p.dir, "change-it.js");
  fs.writeFileSync(script, `const S = require(${JSON.stringify(path.join(ROOT, "scripts", "lib", "switches"))});
try { S.change(process.argv[2], { dir: process.argv[3], name: "localGate", value: "off", agent: null }); console.log("changed"); } catch (error) { console.log("refused: " + error.message); }`);
  const run = (env) => spawnSync(process.execPath, [script, p.main, p.state], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, ...env } });
  assert.match(run({ TRICKSTER_AGENT: "builder" }).stdout, /^refused: only the owner sets a switch/);
  assert.equal(p.saved(), null);
  p.agentCalled(5);
  assert.match(run({ TRICKSTER_AGENT: "", CLAUDECODE: "1" }).stdout, /^refused: only the owner sets a switch/);
  assert.equal(p.saved(), null);
  assert.match(run({ TRICKSTER_AGENT: "", CLAUDECODE: "" }).stdout, /^changed/, "a plain terminal is the owner although an agent line is in the log");
});

test("guard: reading the trust files with a spaced quoted path stays allowed", () => {
  assert.equal(refusal('Get-Content "C:/Users/x/My Docs/.git/trickster/switches.json"'), null);
});
