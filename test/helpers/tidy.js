// The fixture of the tidy-once journeys (docs/specs/tidy-once.md): a temp project with a bare remote that reads as
// GitHub's acme/shop, the fake gh, branches made by plain git with their folders, and `trickster cleanup` run as the
// owner's own terminal by day (no CLAUDECODE mark, no logged call). Nothing here touches anything outside the temp folder.
// Interface read from the output (the spec fixes the columns, not the layout): one line per row, starting with its number
// (after an optional `|`) and naming its branch; the last line is `Remove these: trickster cleanup --remove <code>`.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, templateSet, bareRemote, gitIn, minimalConfig } = require("./project");
const { age } = require("./own-cleanup");

const FAKE = path.join(__dirname, "fake-gh.js");
const tpls = templateSet(); // one git init per config, copied for each test
process.on("exit", () => tpls.dispose());
const HOUR = 3600e3;
const put = (root, file, text) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), text); };
const esc = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function tidying(t, extra = {}) {
  const p = tpls.copy(t, { config: minimalConfig({ branches: { base: "main", protected: ["release"] }, ...extra }) });
  p.git("worktree", "remove", p.wt);
  p.git("branch", "-D", "feature/x");
  p.remote = bareRemote(p);
  p.git("config", `url.${p.remote}.insteadOf`, "https://github.com/acme/shop.git");
  p.git("remote", "set-url", "origin", "https://github.com/acme/shop.git");
  p.git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");
  fs.appendFileSync(path.join(p.main, ".git", "info", "exclude"), "*.secret\nnode_modules\n.claude/\nbuild/\n");
  p.state = path.join(p.main, ".trickster");
  p.file = path.join(p.dir, "github.json");
  put(p.dir, "github.json", "[]");
  p.env = { ...process.env, TRICKSTER_GH: FAKE, FAKE_GH_FILE: p.file, FAKE_GH_REMOTE: p.remote };
  delete p.env.CLAUDECODE;
  p.trees = path.join(p.dir, "trees é");
  p.folder = {};
  p.tip = (ref) => p.git("rev-parse", ref).trim();
  p.branches = () => p.git("for-each-ref", "--format=%(refname)", "refs/heads").split(/\r?\n/).map((one) => one.replace("refs/heads/", "")).filter(Boolean);
  /** a PR on the fake GitHub, MERGED into main at the branch's tip unless `more` says else; returns its number */
  p.pr = (branch, more) => {
    const prs = JSON.parse(fs.readFileSync(p.file, "utf8")), at = new Date().toISOString();
    const one = { number: prs.length + 1, state: "MERGED", headRefName: branch, baseRefName: "main", title: branch, mergedAt: at, closedAt: at, ...more };
    one.headRefOid ||= p.tip(`refs/heads/${branch}`);
    put(p.dir, "github.json", JSON.stringify([...prs, one]));
    return one.number;
  };
  /**
   * A branch with one commit. merged: true (a merge commit on main), "squash" (a MERGED PR at its tip), or none.
   * folder: a worktree of it (`at`: another path). story: "done" or "open", linked to the branch.
   */
  p.branch = (name, { merged, folder = true, at, story } = {}) => {
    const slug = name.split("/").pop();
    p.git("switch", "-q", "-c", name, "main");
    put(p.main, `src/${slug}.txt`, `${slug}\n`);
    p.git("add", "-A"); p.git("commit", "-qm", slug);
    p.git("switch", "-q", "main");
    let number;
    if (merged === true) { p.git("merge", "-q", "--no-ff", "-m", `merge ${slug}`, name); p.git("push", "-q", "origin", "main"); }
    if (merged === "squash") number = p.pr(name);
    if (folder) {
      p.folder[name] = at || path.join(p.trees, slug);
      p.git("worktree", "add", "-q", p.folder[name], name);
    }
    if (story) {
      const added = p.cli("story", "add", slug, "--kind", "chore", "--branch", name);
      assert.equal(added.status, 0, p.say(added));
      const id = /#(\d+)/.exec(added.stdout)?.[1];
      assert.ok(id, `story add names the story: ${added.stdout}`);
      p.story = { ...p.story, [name]: id };
      if (story === "done") {
        const pr = number || p.pr(name);
        const set = p.cli("story", "set", id, "--pr", String(pr));
        assert.equal(set.status, 0, p.say(set));
        const fact = p.cli("story", "fact", id, "merged", "--force", "test setup: merged on GitHub", "--data", JSON.stringify({ pr }));
        assert.equal(fact.status, 0, p.say(fact));
      }
    }
    return p.tip(`refs/heads/${name}`);
  };
  p.run = (command, args = [], env = p.env) => spawnSync(process.execPath, [path.join(ROOT, "bin/trickster.js"), command, ...args], {
    cwd: p.main, env, encoding: "utf8", windowsHide: true, timeout: 90000,
  });
  p.cli = (command, ...args) => p.run(command, args);
  p.say = (run) => `exit ${run.status}\n${run.stdout}\n${run.stderr}`;
  /** every folder quiet for 5 hours, then `--list` → { out, code, row(branch) → { n, line } | null } */
  p.list = () => {
    for (const dir of Object.values(p.folder)) if (fs.existsSync(dir)) age(dir);
    const run = p.cli("cleanup", "--list");
    assert.equal(run.status, 0, p.say(run));
    const last = run.stdout.trim().split(/\r?\n/).pop();
    const code = /^Remove these: trickster cleanup --remove (\S+)$/.exec(last)?.[1];
    assert.ok(code, `the last line says how to remove: ${run.stdout}`);
    const rows = run.stdout.split(/\r?\n/).filter((line) => /^\|?\s*\d+\b/.test(line));
    const row = (branch) => {
      const line = rows.find((one) => new RegExp(`(^|[\\s|\`])${esc(branch)}($|[\\s|\`,;)])`).test(one));
      return line ? { line, n: Number(/\d+/.exec(line)[0]) } : null;
    };
    return { out: run.stdout, code, row, numbers: (...names) => names.map((name) => row(name)?.n).join(",") };
  };
  p.remove = (code, ...args) => p.cli("cleanup", "--remove", code, ...args);
  p.has = (name) => p.branches().includes(name) && (!p.folder[name] || fs.existsSync(path.join(p.folder[name], "src")));
  p.gone = (name) => !p.branches().includes(name) && (!p.folder[name] || !fs.existsSync(p.folder[name]));
  p.kept = (...names) => { for (const name of names) assert.ok(p.has(name), `${name} stays, folder and branch`); };
  p.removed = (...names) => { for (const name of names) assert.ok(p.gone(name), `${name} is gone, folder and branch`); };
  /** every time in the saved list moved back, the list file's own time too */
  p.ageList = (hours) => {
    const file = path.join(p.state, "cleanup-list.json"), by = hours * HOUR;
    const text = JSON.stringify(JSON.parse(fs.readFileSync(file, "utf8")), (key, value) => {
      if (typeof value === "string" && /^\d{4}-\d\d-\d\dT/.test(value)) return new Date(Date.parse(value) - by).toISOString();
      return typeof value === "number" && value > 1.7e12 ? value - by : value;
    });
    fs.writeFileSync(file, text);
    const then = new Date(Date.now() - by);
    fs.utimesSync(file, then, then);
  };
  return p;
}

module.exports = { tidying, put, gitIn };
