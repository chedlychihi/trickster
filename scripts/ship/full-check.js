// One full run through the label trickster-full-check (docs/specs/ci-systems.md, values 4 and 5): ship after a draft, merge for
// a needed system that was skipped or never ran at the PR's head.
const { gh, ghJson } = require("../lib/gh");
const { readChecks, isRun, clean } = require("./pr-checks");
const { RUN_OF } = require("../lib/ci-systems");

const LABEL = "trickster-full-check";
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Sets the label; one that is there already is taken off first, so the workflow's `labeled` trigger fires again */
function label(ctx, repo, pr) {
  const edit = (flag) => gh(["pr", "edit", String(pr.number), "--repo", repo, flag, LABEL], { cwd: ctx.root });
  const known = ghJson(["label", "list", "--repo", repo, "--search", LABEL, "--json", "name", "--limit", "100"], { cwd: ctx.root });
  if (!known.some((one) => one.name === LABEL)) {
    try { gh(["label", "create", LABEL, "--repo", repo, "--description", "Start one full CI run"], { cwd: ctx.root }); }
    catch (error) { if (!/already exists/i.test(error.message)) throw error; }
  }
  if ((pr.labels || []).some((one) => (one.name || one) === LABEL)) edit("--remove-label");
  edit("--add-label");
}

/** A needed system with no run at this head: asks for one and returns once it shows; 2 minutes without a new run refuses */
async function ensure(ctx, repo, pr, required, { minutes, now = Date.now, sleep = pause }) {
  const names = Object.values(RUN_OF).filter((one) => required.includes(one));
  const read = () => {
    const { checks = [] } = readChecks(ctx, repo, pr.number);
    const running = checks.some((one) => isRun(one, repo) && one.bucket === "pending");
    const of = (name) => checks.filter((one) => one.name === name);
    const skipped = (name) => of(name).length > 0 && of(name).every((one) => one.bucket === "skipping");
    const never = (name) => !of(name).length && !running && checks.some((one) => isRun(one, repo));
    return { of, running, stale: names.filter((name) => skipped(name) || never(name)), shown: (name) => of(name).length > 0 && !skipped(name) };
  };
  let at = read();
  if (!at.stale.length) return;
  const stale = at.stale, never = stale.filter((name) => !at.of(name).length);
  const said = stale.map((name) => `${name} ${never.includes(name) ? "missing" : "skipping"}`).join(", ");
  const none = never.length === stale.length ? `no CI run started for ${never.join(", ")} (Actions may be disabled, or a fork run waits for approval)` : `required PR checks not green: ${said}; no CI run started`;
  try { label(ctx, repo, pr); } catch (error) { throw new Error(`required PR checks not green: ${said}; a full run could not be asked for (label ${LABEL}): ${clean(error.message)}`); }
  console.log(`${said}: label ${LABEL} set, waiting for one full run`);
  const start = now();
  for (;;) {
    await sleep(15000);
    at = read();
    if (stale.every(at.shown)) return;
    if (!at.running && now() - start >= 2 * 60000) throw new Error(`${none}: no new run showed within 2 minutes of the label ${LABEL}`);
    if (now() - start >= minutes * 60000) throw new Error(`CI still running after ${minutes} min`);
  }
}

module.exports = { LABEL, label, ensure };
