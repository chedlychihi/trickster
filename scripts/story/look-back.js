// The look back (docs/specs/same-parts.md, value 7, story #1187): one line, asked once, about each page built the long way
// and in use for 7 to 35 days; printing it writes the fact `look-back` on each story, under `orchestrate`'s coordinator
// lock. Only the clone holding the `merged` fact asks; never in Away or a night run. Tests: test/story/look-back.test.js.
const { execFileSync } = require("node:child_process");
const { remoteBase } = require("../lib/branches");
const { localIdOf } = require("./sync");

const DAY = 86400000;
const FROM = 7, TO = 35;

/** The output lines: the question about every page due, or none */
function lines(store, { list, facts, cwd = process.cwd(), env = process.env }) {
  if (require("./round-cap").unattendedSince(cwd, store.config) !== null) return []; // the real clock: a mode read ends a lapsed Away
  const git = (...args) => { try { return execFileSync("git", args, { cwd, env, encoding: "utf8", windowsHide: true, timeout: 20000, stdio: ["ignore", "pipe", "ignore"] }); } catch { return null; } };
  const { base, live } = store.config.branches;
  const own = (item, kind) => facts.findLast((fact) => (kind === "merged" ? require("./facts").isWork(fact) : fact.kind === kind) && localIdOf(fact, store.clone()) === item.id);
  const due = list.items.filter((item) => {
    if (item.stage !== "done" || (item.resolution && item.resolution.kind !== "done") || own(item, "look-back")) return false;
    const merged = own(item, "merged");
    if (!merged || (item.link?.pr && Number(merged.data?.pr) !== Number(item.link.pr))) return false;
    const age = store.now() - Date.parse(merged.data.at || merged.ts);
    if (!(age >= FROM * DAY && age <= TO * DAY)) return false;
    const spec = own(item, "spec-agreed")?.data.spec;
    const sha = merged.data.sha;
    if (!spec || !sha || !/^Way:\s*long\b/m.test(git("show", `${sha}:${spec}`) ?? "")) return false;
    if (live === base) return true;
    const ref = git("rev-parse", "--verify", "-q", remoteBase(live)) === null ? `refs/heads/${live}` : remoteBase(live); // no remote: the local branch
    return git("merge-base", "--is-ancestor", sha, ref) !== null;
  });
  if (!due.length) return [];
  const names = due.map((item) => `${String(item.title).replace(/\s+/g, " ").slice(0, 80)} (#${item.id})`);
  for (const item of due) {
    const recorded = store.record({ story: String(item.id), kind: "look-back", by: "claude", data: {} });
    if (recorded.error) return [`! Look back not asked: ${recorded.error}`];
  }
  return [`Ask the user: In use for a week: ${names.join(", ")}. What annoys you, what do you never look at, what is missing?`];
}

module.exports = { lines };
