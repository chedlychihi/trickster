// Plugin discovery and PATH entry points; run the real CLI from a copied folder with spaces and accents.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, copyTree, gitIn, PIN } = require("../helpers/project");

test("the root marketplace discovers this plugin with one version authority", () => {
  const plugin = JSON.parse(fs.readFileSync(path.join(ROOT, ".claude-plugin/plugin.json"), "utf8"));
  const market = JSON.parse(fs.readFileSync(path.join(ROOT, ".claude-plugin/marketplace.json"), "utf8"));
  assert.equal(market.name, "trickster");
  assert.equal(market.owner.name, new URL(plugin.repository).pathname.split("/")[1]);
  assert.ok(market.description.length > 0);
  assert.equal(market.plugins.length, 1);
  assert.equal(market.plugins[0].name, plugin.name);
  assert.equal(market.plugins[0].source, "./");
  assert.equal(Object.hasOwn(market.plugins[0], "version"), false);
});

test("the Bash shim is tracked as executable in git", () => {
  assert.match(gitIn(ROOT, "ls-files", "-s", "bin/trickster"), /^100755 /);
});

for (const kind of ["sh", "cmd"]) {
  test(`plugin ${kind} shim forwards spaced arguments and the CLI exit code`, (t) => {
    if (kind === "cmd" && process.platform !== "win32") return t.skip("Windows cmd.exe required");
    if (kind === "sh" && process.platform === "win32" && spawnSync("sh", ["-s"], { input: "", timeout: 5000, windowsHide: true }).error?.code === "ENOENT") return t.skip("sh unavailable");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster shims é "));
    t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* temp left */ } });
    for (const part of ["bin", "package.json"]) copyTree(path.join(ROOT, part), path.join(dir, part));
    fs.mkdirSync(path.join(dir, "scripts", "lib"), { recursive: true }); // #1212: the help text lives there
    fs.copyFileSync(path.join(ROOT, "scripts", "lib", "usage.js"), path.join(dir, "scripts", "lib", "usage.js"));
    const shim = path.join(dir, "bin", kind === "cmd" ? "trickster.cmd" : "trickster");
    assert.ok(fs.existsSync(shim), shim);
    if (kind === "sh") {
      const text = fs.readFileSync(shim, "utf8");
      assert.ok(text.startsWith("#!/usr/bin/env sh\n"));
      assert.equal(text.includes("\r"), false, "sh requires LF even on Windows");
    }
    if (kind === "cmd") {
      const text = fs.readFileSync(shim, "utf8");
      assert.ok(text.includes("\r\n"), "cmd requires CRLF");
      assert.equal(text.replace(/\r\n/g, "").includes("\n"), false, "no bare LF in cmd shim");
    }
    const run = (args) => {
      const options = { cwd: dir, encoding: "utf8", windowsHide: true, timeout: 10000 };
      if (kind === "sh") return process.platform === "win32"
        ? spawnSync("sh", [shim, ...args], options) : spawnSync(shim, args, options);
      // cmd /s removes the outer quote pair; all remaining tokens are separately quoted.
      // Inputs here contain no cmd metacharacters. windowsVerbatimArguments preserves those quotes.
      const quoted = [shim, ...args].map((arg) => `"${arg}"`).join(" ");
      return spawnSync(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", `"${quoted}"`], {
        ...options, windowsVerbatimArguments: true,
      });
    };
    const version = run(["--version"]);
    assert.equal(version.status, 0, version.stderr || version.error?.message);
    assert.equal(version.stdout.trim(), PIN);
    const help = run(["--help"]);
    assert.equal(help.status, 0, help.stderr || help.error?.message);
    assert.match(help.stdout, /trickster/);
    const bad = run(["unknown spaced argument"]);
    assert.equal(bad.status, 1, bad.stderr || bad.error?.message);
    assert.match(bad.stderr, /unknown command unknown spaced argument\r?\n/);
  });
}
