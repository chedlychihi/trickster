// The fixture of story #742's tests (docs/specs/parallel-builds.md, Test plan): a shipping project (fake gh, a bare
// remote; names with spaces and non-ASCII letters) plus stories with job cards, branches, worktrees and PRs. The fake gh
// already shows CLOSED and MERGED PRs (state in its JSON file), so no new gh hook is needed. Never calls the real gh.
const fs = require("node:fs");
const path = require("node:path");
const { shipping } = require("./ship");
const { gitIn } = require("./project");
const { cardText } = require("./planner-specs");
const { openStore } = require("../../scripts/story/store");
const { addStory, setStory } = require("../../scripts/story/stories");
const Cards = require("../../scripts/story/cards");

const SHA0 = "0".repeat(40);
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };

/**
 * A project; p.story({ files, branch, changed, pr: { state, base } }) adds story n (a chore, kind without tests-first) with a
 * saved card naming `files`, a branch off main, `changed` files committed on it (in a worktree p.trees[id]) and a PR of
 * that state in the fake gh; p.save(id, ...files) runs `story card save`; p.land(files, base) lands a commit on origin's
 * <base> and returns its sha; p.head(id) a story branch's sha; p.say(run) both streams.
 */
function parallel(t, extra = {}) {
  // planner.* and merge.* keys the product does not know yet are written after this process opened the store, so the
  // failure shows in the command under test (a refused config), never in the fixture
  const { planner, merge, ...known } = extra;
  const p = shipping(t, known);
  const store = openStore(p.main);
  store.setClone("a");
  if (planner || merge) {
    const file = path.join(p.main, "trickster.config.json"), config = JSON.parse(fs.readFileSync(file, "utf8"));
    fs.writeFileSync(file, JSON.stringify({ ...config, ...(planner ? { planner } : {}), ...(merge ? { merge } : {}) }, null, 2));
    p.git("add", "-A"); p.git("commit", "-qm", "config: parallel-builds keys"); p.git("push", "-q", "origin", "main");
    gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  }
  p.store = store; p.trees = {}; p.prs = []; p.count = 0;
  p.say = (run) => `${run.stdout}\n${run.stderr}`;
  p.story = ({ files, branch, changed = {}, pr, tree = true, title, kind = "chore" } = {}) => {
    const id = ++p.count;
    store.change((list) => addStory(list, { title: title || `Story ${id} é`, kind }));
    if (files) Cards.saveCard(store.dir, id, cardText(...files), { for: "either", now: Date.now() });
    if (!branch) return id;
    if (!p.git("branch", "--list", branch).trim()) p.git("branch", branch, "main");
    const fields = { branch };
    if (pr) {
      fields.pr = p.prs.length + 1;
      p.prs.push({ number: fields.pr, state: pr.state || "OPEN", title: `PR ${fields.pr}`, body: "", headRefName: branch, headRefOid: SHA0,
        baseRefName: pr.base || "main", url: `https://example.test/pr/${fields.pr}`, isCrossRepository: false });
      put(p.file, JSON.stringify(p.prs));
    }
    store.change((list) => setStory(list, id, fields));
    if (tree) {
      const dir = path.join(p.dir, `tree ${id} ü`);
      p.git("worktree", "add", "-q", dir, branch);
      p.trees[id] = dir;
      for (const [file, text] of Object.entries(changed)) put(path.join(dir, file), text);
      if (Object.keys(changed).length) { gitIn(dir, "add", "-A"); gitIn(dir, "commit", "-qm", `story ${id} work`); }
    }
    return id;
  };
  p.head = (id) => gitIn(p.trees[id], "rev-parse", "HEAD").trim();
  p.save = (id, ...files) => {
    const file = path.join(p.dir, `card ${id} é.md`);
    fs.writeFileSync(file, cardText(...files));
    return p.run("story", ["card", "save", String(id), file]);
  };
  p.land = (files, base = "main") => {
    p.git("fetch", "-q", "origin");
    if (base !== "main" && !p.git("branch", "-r", "--list", `origin/${base}`).trim()) p.git("push", "-q", "origin", `main:refs/heads/${base}`);
    p.git("fetch", "-q", "origin");
    p.git("checkout", "-q", "-B", "landing", `refs/remotes/origin/${base}`);
    for (const [file, text] of Object.entries(files)) put(path.join(p.main, file), text);
    p.git("add", "-A"); p.git("commit", "-qm", `landed on ${base}`);
    p.git("push", "-q", "origin", `HEAD:refs/heads/${base}`);
    const sha = p.git("rev-parse", "HEAD").trim();
    p.git("checkout", "-q", "main");
    return sha;
  };
  /** the injected clock: a timer or Atomics.wait of 0.5 s or more fires at once and moves Date.now on; p.waits() counts them.
   * `story catch-up` must wait through setTimeout or Atomics.wait of 0.5 s or more, never a spawned sleep, or this clock cannot reach it */
  p.clock = () => {
    const preload = path.join(p.dir, "fast clock.js");
    put(preload, `const fs = require("node:fs"), timer = global.setTimeout, now = Date.now, wait = Atomics.wait;
let skipped = 0, waits = 0;
const tick = (ms) => { skipped += ms; waits += 1; fs.appendFileSync(${JSON.stringify(`${p.file}.waits`)}, "w"); if (waits > 3000) process.exit(97); };
Date.now = () => now() + skipped;
global.setTimeout = (fn, ms, ...args) => { if (ms >= 500) { tick(ms); ms = 0; } return timer(fn, ms, ...args); };
Atomics.wait = (array, at, value, ms) => { if (Number.isFinite(ms) && ms >= 500) { tick(ms); return "timed-out"; } return wait(array, at, value, ms); };
`);
    p.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS || ""} --require ${JSON.stringify(preload.replace(/\\/g, "/"))}`.trim();
    p.waits = () => (fs.existsSync(`${p.file}.waits`) ? fs.readFileSync(`${p.file}.waits`, "utf8").length : 0);
  };
  p.catchUp = (sha, ...rest) => p.run("story", ["catch-up", "--merged", sha, ...rest]);
  return p;
}

module.exports = { parallel, put, SHA0 };
