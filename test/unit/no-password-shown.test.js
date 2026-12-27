// #1233: a password or token in a remote address is never shown. Made-up values only; no network (port 1 is closed,
// ssh is a fake node script).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn, minimalConfig } = require("../helpers/project");

const SECRET = "FAKEsecret";
const HTTPS = `https://user:pa@${SECRET}@127.0.0.1:1/o/x.git`; // git's own hiding stops at the first @
const SSH = `ssh://user:${SECRET}@host.invalid/o/x`;

function repo(t, url) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "no password é ü "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  gitIn(dir, "init", "-q", "-b", "main");
  fs.writeFileSync(path.join(dir, "trickster.config.json"), minimalConfig());
  gitIn(dir, "add", "-A");
  gitIn(dir, "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "x");
  gitIn(dir, "remote", "add", "origin", url);
  return dir;
}
const thrown = (run) => { try { run(); } catch (error) { return `${error.message}\n${error.stderr || ""}`; } return assert.fail("no error"); };

test("the shared function takes the password out and leaves addresses without one as they are", () => {
  const { redact } = require("../../scripts/lib/address");
  assert.deepEqual([`https://user:${SECRET}@host/x.git`, `ssh://user:${SECRET}@host/x`, HTTPS].map((url) => redact(url)),
    ["https://host/x.git", "ssh://user@host/x", "https://127.0.0.1:1/o/x.git"]);
  for (const same of ["https://host/x.git", "ssh://git@host/x", "git@host:path/x.git", "git@host: Permission denied (publickey)."]) assert.equal(redact(same), same);
  assert.equal(redact(`user:pa@${SECRET}@host.invalid: Permission denied (publickey).`), "user@host.invalid: Permission denied (publickey).");
});

test("an address right after digits, a dot, + or - is still cleaned", () => {
  const { redact } = require("../../scripts/lib/address");
  assert.deepEqual(["-", "+", "...", "1-"].map((before) => redact(`${before}https://user:${SECRET}@host/x`)),
    ["-https://host/x", "+https://host/x", "...https://host/x", "1-https://host/x"]);
  assert.equal(redact(`-ssh://user:${SECRET}@host/x`), "-ssh://user@host/x");
  assert.equal(redact("https://host/@scope/pkg"), "https://host/@scope/pkg");
});

test("the log scrub cuts at the last @ before the host", () => {
  const { scrub } = require("../../scripts/checks/secrets");
  assert.ok(!scrub(`fatal: ${HTTPS}`, {}).includes(SECRET));
});

for (const url of [`https://user:${SECRET}@host.invalid/x.git`, SSH, HTTPS]) {
  test(`setup's and doctor's real output hold no secret: ${url.replace(SECRET, "…")}`, { timeout: 180000 }, (t) => {
    const dir = repo(t, url);
    for (const args of [["setup", "--detect"], ["doctor", "--setup"]]) {
      const ran = spawnSync(process.execPath, [path.join(ROOT, "bin/trickster.js"), ...args], { cwd: dir, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
      assert.match(ran.stdout, /repo/i);
      assert.ok(!`${ran.stdout}${ran.stderr}`.includes(SECRET), args.join(" "));
    }
  });
}

test("an error that quotes git's message holds no secret, and git keeps the address as it was", { timeout: 60000 }, (t) => {
  const dir = repo(t, HTTPS);
  const { git } = require("../../scripts/ship/context");
  const text = thrown(() => git(dir, "ls-remote", "--heads", "origin"));
  assert.match(text, /127\.0\.0\.1/);
  assert.ok(!text.includes(SECRET), text.replaceAll(SECRET, "<shown>"));
  assert.equal(gitIn(dir, "config", "--get", "remote.origin.url").trim(), HTTPS);
});

/** ssh stands in: it records what it was given and refuses as ssh does → the record's file */
function fakeSsh(t, dir) {
  const fake = path.join(dir, "ssh.js"), got = path.join(dir, "got.txt");
  fs.writeFileSync(fake, `const fs = require("node:fs");
const to = process.argv.find((one) => one.includes("@"));
fs.writeFileSync(${JSON.stringify(got)}, to);
process.stderr.write(to + ": Permission denied (publickey).\\n");
process.exitCode = 255;
`);
  const before = [process.env.GIT_SSH_COMMAND, process.env.GIT_SSH_VARIANT];
  t.after(() => { for (const [i, name] of ["GIT_SSH_COMMAND", "GIT_SSH_VARIANT"].entries()) { if (before[i] === undefined) delete process.env[name]; else process.env[name] = before[i]; } });
  const slash = (file) => file.replace(/\\/g, "/");
  process.env.GIT_SSH_COMMAND = `"${slash(process.execPath)}" "${slash(fake)}"`;
  process.env.GIT_SSH_VARIANT = "ssh";
  return got;
}

test("ssh's refusal quoted by git holds no secret, while ssh still gets it", { timeout: 60000 }, (t) => {
  const dir = repo(t, SSH), got = fakeSsh(t, dir);
  const text = thrown(() => require("../../scripts/ship/context").git(dir, "ls-remote", "--heads", "origin"));
  assert.match(text, /Permission denied/);
  assert.ok(!text.includes(SECRET), text.replaceAll(SECRET, "<shown>"));
  assert.ok(fs.readFileSync(got, "utf8").includes(SECRET));
});

test("an update source that cannot be read is named without its secret", { timeout: 60000 }, () => {
  const { tagCommit } = require("../../scripts/install/source");
  const text = thrown(() => tagCommit(HTTPS, "1.0.0"));
  assert.match(text, /cannot read https:\/\/127\.0\.0\.1/);
  assert.ok(!text.includes(SECRET), text.replaceAll(SECRET, "<shown>"));
});

for (const url of [HTTPS, SSH]) {
  const shown = url.replace(SECRET, "…"), quoted = url === SSH ? /Permission denied/ : /127\.0\.0\.1/;

  test(`drawings that cannot be sent say why without the secret: ${shown}`, { timeout: 120000 }, (t) => {
    const dir = repo(t, url);
    if (url === SSH) fakeSsh(t, dir);
    gitIn(dir, "update-ref", "refs/trickster/drawings/x", "HEAD");
    const { why } = require("../../scripts/ship/drawings").send(dir, ["x"]);
    assert.match(why, quoted);
    assert.ok(!why.includes(SECRET), why.replaceAll(SECRET, "<shown>"));
  });

  test(`sending trap lines to an unreachable origin throws without the secret: ${shown}`, { timeout: 120000 }, (t) => {
    const dir = repo(t, url);
    if (url === SSH) fakeSsh(t, dir);
    const traps = require("../../scripts/lib/traps");
    const ctx = { root: dir, state: path.join(dir, ".git"), config: {} };
    traps.add(ctx, "a made up trap line");
    const text = thrown(() => traps.flush(ctx));
    assert.match(text, quoted);
    assert.ok(!text.includes(SECRET), text.replaceAll(SECRET, "<shown>"));
  });
}

test("every script reaches the error-line cleaner through lib/error-line", () => {
  const root = path.join(__dirname, "..", "..", "scripts");
  const direct = fs.readdirSync(root, { recursive: true }).map((name) => name.replace(/\\/g, "/"))
    .filter((name) => name.endsWith(".js") && /\.errorLine\(/.test(fs.readFileSync(path.join(root, name), "utf8")));
  assert.deepEqual(direct, ["lib/error-line.js"]);
});
