// What a row knows about its work (#1258, docs/specs/section-by-kind.md, values 1 and 3): the story of a start text, what
// "the same work" is, which failure closes, and what the session keeps of it. Commands stay in memory, never in the store.
export const DONE = new Set(["completed", "failed", "killed", "stopped", "idle"]);
const KEPT_SESSIONS = 20;
const CLOSES_AFTER_MS = 10000;

const STORY = /\b(?:story|to-?do) #(\d+)/gi;
const BRANCH = /\b[a-z]+\/[a-z]-(\d+)-/gi;
const PR = /\bPRs? ?#?(\d+)\b|\/pull\/(\d+)\b/gi;
const BARE = /(?<!\bPRs? ?)(?<![\w/&])#(\d+)\b/gi;

/** The references of a start text, in the order they are tried: "story #n", a branch name, a pull request, a bare "#n" */
export function refsOf(startText, description) {
  const text = String(startText ?? ""), found = [];
  const add = (pattern, from, sign) => { for (const hit of from.matchAll(pattern)) found.push(sign + (hit[1] ?? hit[2])); };
  add(STORY, text, "#");
  add(BRANCH, text, "#");
  add(PR, text, "PR ");
  add(BARE, `${description ?? ""}\n${text.split("\n")[0]}`, "#");
  return [...new Set(found)].slice(0, 8);
}

/** The first reference that is a story of this project, else null */
export function storyOf(refs, titles, prs) {
  for (const ref of Array.isArray(refs) ? refs : []) {
    const pr = /^PR (\d+)$/.exec(ref);
    const id = pr ? prs?.[pr[1]] : /^#(\d+)$/.exec(ref)?.[1];
    if (id && Object.hasOwn(titles ?? {}, id)) return String(id);
  }
  return null;
}

/** Letter case and spaces ignored */
export const norm = (text) => String(text ?? "").toLowerCase().replace(/\s+/g, "");
const equal = (a, b) => Boolean(norm(a)) && norm(a) === norm(b);
const bare = (role) => String(role ?? "").replace(/^trickster:/, "");

/** Agents: role and story (no story: role and job). Commands: the command's text, else the description */
export function sameWork(a, b, titles, prs) {
  if (Boolean(a.backgroundTaskId) !== Boolean(b.backgroundTaskId)) return false;
  if (a.backgroundTaskId) return equal(a.command, b.command) || equal(a.job, b.job);
  if (bare(a.role) !== bare(b.role)) return false;
  const [x, y] = [a, b].map((one) => storyOf(one.refs, titles, prs));
  return x || y ? x === y : equal(a.job, b.job);
}

/** Another agent of the same work was at work when this one failed: a later one may be for another part */
export const othersAtWork = (list, failed, titles, prs) => !failed.backgroundTaskId && list.some((one) => one.id !== failed.id && !DONE.has(one.status) && sameWork(one, failed, titles, prs));

/** The failures that new work closes: the same work that failed before it */
export const closedBy = (list, fresh, titles, prs) => list.filter((one) => one.id !== fresh.id && one.status === "failed" && !one.shared && (one.ended ?? 0) <= (fresh.started ?? Infinity) && sameWork(one, fresh, titles, prs));

/** The failed commands the user's message takes: at least 10 s old */
export const seenByUser = (list, now) => list.filter((one) => one.backgroundTaskId && one.status === "failed" && Number.isFinite(one.ended) && now - one.ended >= CLOSES_AFTER_MS);

const listOf = (value) => (Array.isArray(value) ? value : []);
const objectOf = (value) => (value && typeof value === "object" && !Array.isArray(value) ? value : {});
async function read($, prefix) {
  try { return await $.store.get(`${prefix}/${await $.session.id()}`); } catch { return undefined; }
}

// one write after the other: two starts at once would each read the same value and the second drop the first one's
let writing = Promise.resolve();
function keep($, prefix, change) {
  const done = writing.then(() => write($, prefix, change));
  writing = done.catch(() => null); // the caller gets the failure from `done`
  return done;
}

/** One value of this session under `<prefix>/<session>`; the newest 20 sessions stay */
async function write($, prefix, change) {
  const key = `${prefix}/${await $.session.id()}`;
  await $.store.set(key, change(await read($, prefix)));
  // shortcut: the store lists keys in the order they were first set, which stands for age; keep a time in the value if that ever changes
  const others = (await $.store.keys()).filter((one) => one.startsWith(`${prefix}/`) && one !== key);
  for (const old of others.slice(0, Math.max(0, others.length - (KEPT_SESSIONS - 1)))) await $.store.delete(old);
}

// declarations, not arrows: the engine follows `$` over an import only into a function declaration
export async function dismissedIds($) { return listOf(await read($, "dismissed")); }
export async function dismissIds($, ids) { await keep($, "dismissed", (held) => [...new Set([...listOf(held), ...ids])].slice(-150)); }
export async function restoreId($, id) { await keep($, "dismissed", (held) => listOf(held).filter((one) => one !== id)); }
/** { "<agent id>": ["#1256", "PR 634"] }: the references of the session's agents, for after a reload */
export async function keptRefs($) { return objectOf(await read($, "story")); }
export async function keepRefs($, id, refs) { await keep($, "story", (held) => Object.fromEntries(Object.entries({ ...objectOf(held), [id]: refs }).slice(-150))); }
