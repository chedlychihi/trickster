// #1350 (docs/specs/base-name.md, Test plan): which branch setup and its messages call the base and the live one.
// Temporary repositories and a local source repository, no network; git sees only this file's global config.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { gitIn, tryGit, copyTree } = require("../helpers/project");
const { defaultBase, repoState } = require("../../scripts/install/repo-state");
const { analyse } = require("../../scripts/install/analyse");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "base name é ü "));
test.after(() => { try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });

// process.env too: analyse's git calls read it, so the PC's own init.defaultBranch never counts
const config = path.join(tmp, "gitconfig");
Object.assign(process.env, { GIT_CONFIG_GLOBAL: config, GIT_CONFIG_NOSYSTEM: "1", GIT_CEILING_DIRECTORIES: tmp, HOME: tmp, USERPROFILE: tmp });
const setting = (name) => fs.writeFileSync(config, `[user]\nname = t\nemail = t@example.invalid\n[commit]\ngpgsign = false\n[maintenance]\nauto = false\n[init]\ndefaultBranch = ${name}\n`);

// built once: `seed` has one commit on `work`; `source` is its copy with every branch a row fetches
const seed = path.join(tmp, "seed"), source = path.join(tmp, "source"), trunkOnly = path.join(tmp, "trunk only");
test.before(() => {
  setting("main");
  fs.mkdirSync(seed);
  gitIn(seed, "init", "-q", "-b", "work");
  gitIn(seed, "commit", "-q", "--allow-empty", "-m", "x");
  copyTree(seed, source);
  copyTree(seed, trunkOnly);
  gitIn(trunkOnly, "branch", "trunk");
  for (const name of ["main", "master", "trunk", "develop", "dev", "release/2"]) gitIn(source, "branch", name);
});

let count = 0;
const folder = () => path.join(tmp, `p${count++}`);
const onWork = () => { const dir = folder(); copyTree(seed, dir); return dir; };
const unborn = (name) => { const dir = folder(); fs.mkdirSync(dir); gitIn(dir, "init", "-q", "-b", name); return dir; };
const originHead = (dir) => tryGit(dir, "symbolic-ref", "--quiet", "refs/remotes/origin/HEAD").stdout.trim();

/** A hand-added origin with these branches fetched; `head` names origin's default, without it origin/HEAD is absent */
function fetched(dir, branches, head, from = source) {
  gitIn(dir, "remote", "add", "origin", from);
  gitIn(dir, "fetch", "-q", "origin", ...branches.map((name) => `+refs/heads/${name}:refs/remotes/origin/${name}`));
  if (head) gitIn(dir, "symbolic-ref", "refs/remotes/origin/HEAD", `refs/remotes/origin/${head}`);
  else {
    tryGit(dir, "symbolic-ref", "--delete", "refs/remotes/origin/HEAD"); // git 2.54 writes it on a plain fetch
    assert.equal(originHead(dir), "", "origin/HEAD is absent");
  }
  return dir;
}

let both; // the two "fetched both" rows share one repository
const bothFetched = () => both || (both = fetched(onWork(), ["main", "master"]));

// base: defaultBase; proposed: analyse's "base/live" (only where the Test plan pairs it); guard: right before the fix too
const ROWS = [
  { name: "an unborn master is the base and live", init: "main", make: () => unborn("master"), base: "master", proposed: "master/master" },
  { name: "a fetched origin/master beats an unborn main", init: "main", make: () => fetched(unborn("main"), ["master"]), base: "master", proposed: "master/master" },
  { name: "origin's default trunk is proposed as base and live", init: "main", make: () => fetched(onWork(), ["trunk"], "trunk", trunkOnly), base: "trunk", proposed: "trunk/trunk" },
  { name: "origin's default develop is the base and main stays live", init: "main", make: () => fetched(onWork(), ["develop", "main"], "develop"), base: "develop", proposed: "develop/main" },
  { name: "guard: origin's default dev is the base and main stays live", init: "main", make: () => fetched(onWork(), ["dev", "main"], "dev"), base: "dev", proposed: "dev/main" },
  { name: "a local main is named from a work branch without a remote", init: "master", make: () => { const dir = onWork(); gitIn(dir, "branch", "main"); return dir; }, base: "main" },
  { name: "with main and master fetched, a work branch gets main", init: "trunk", make: bothFetched, base: "main" },
  { name: "with main and master fetched, the checked-out master wins", init: "trunk", make: () => { const dir = bothFetched(); gitIn(dir, "switch", "-q", "-c", "master"); return dir; }, base: "master", proposed: "master/main" },
  { name: "a fetched origin/main of a hand-added remote beats git's setting", init: "master", make: () => fetched(onWork(), ["main"]), base: "main" },
  { name: "guard: without main or master anywhere git's setting is named", init: "master", make: onWork, base: "master" },
  { name: "guard: origin/HEAD naming release/2 beats a fetched origin/main", init: "master", make: () => fetched(onWork(), ["release/2", "main"], "release/2"), base: "release/2" },
  { name: "after a rename to main, an old origin/HEAD leaves main live", init: "main", make: () => fetched(onWork(), ["master", "main"], "master"), base: "master", proposed: "master/main" },
  { name: "an origin/HEAD whose branch was pruned is not read", init: "master", make: () => { const dir = fetched(onWork(), ["main"]); gitIn(dir, "symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/master"); return dir; }, base: "main", proposed: "main/main" },
  { name: "a single-branch clone of a work branch gets main, not git's setting", init: "master", make: () => { const dir = folder(); gitIn(tmp, "clone", "-q", "--single-branch", "--branch", "work", source, dir); return dir; }, base: "main", proposed: "main/main" },
];

const GUARDED = ["main", "master"];
const refNames = (dir) => gitIn(dir, "for-each-ref", "--format=%(refname)", "refs/heads", "refs/remotes").split(/\r?\n/).map((ref) => ref.replace(/^refs\/(heads|remotes\/origin)\//, ""));

/** Every row: a main or master that exists here or on origin, and was proposed for protection before #1350, still is */
function keepsGuard(dir, found) {
  const known = refNames(dir);
  const onOrigin = tryGit(dir, "ls-remote", "--heads", "origin").stdout;
  const live = GUARDED.find((name) => known.includes(name)) || "main";
  const before = [known.includes("dev") ? "dev" : live, live];
  const lost = GUARDED.filter((name) => before.includes(name) && (known.includes(name) || onOrigin.includes(`refs/heads/${name}\n`)) && ![found.base, found.live].includes(name));
  assert.deepEqual(lost, [], "main or master lost its protection");
}

for (const row of ROWS) {
  test(row.name, { timeout: 120000 }, () => {
    setting(row.init);
    const dir = row.make();
    const got = { base: defaultBase(dir, process.env) };
    const want = { base: row.base };
    const found = analyse(dir, { env: process.env, home: tmp });
    keepsGuard(dir, found);
    if (row.proposed) {
      got.proposed = `${found.base}/${found.live}`;
      want.proposed = row.proposed;
    }
    assert.deepEqual(got, want);
  });
}

test("guard: the config's branches.base beats the checked-out main", { timeout: 120000 }, () => {
  setting("master");
  const dir = onWork();
  gitIn(dir, "switch", "-q", "-c", "main");
  fs.writeFileSync(path.join(dir, "trickster.config.json"), JSON.stringify({ branches: { base: "dev" } }));
  assert.equal(repoState(dir, { env: process.env }).base, "dev");
});
