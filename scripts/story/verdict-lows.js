// Reviewers' lows (#1008; #1151, docs/specs/board-keeps-itself.md values 4 and 5): validated before judging; after it each
// low is its own `low` fact, numbered by its order among the story's lows and answered once (`story low`).
// Tests: test/story/lows.test.js, test/story/verdict-lows.test.js.
const Facts = require("./facts");
const { refOf } = require("./clone");

const FORM = '--low or --risk "<file>: <text>" (one line, repo-relative forward-slash path without spaces or ..; at most 10 of each, 200 characters each)';

function validate(lows) {
  if (lows.length > 10) return { error: FORM };
  const clean = [];
  for (const raw of lows) {
    if (typeof raw !== "string" || /[\r\n\u2028\u2029]/.test(raw)) return { error: FORM };
    const text = raw.replace(/[\p{Cc}\p{Cf}]/gu, "").trim();
    const match = /^([^\s:\\]+): (\S.*)$/u.exec(text);
    const file = match?.[1];
    if (!file || file.startsWith("/") || file.split("/").some((part) => !part || part === ".." || part === ".") || [...text].length > 200) return { error: FORM };
    clean.push(text);
  }
  return { lows: clean };
}

const parts = (line) => { const at = line.indexOf(": "); return { file: line.slice(0, at), text: line.slice(at + 2) }; };
const refsOf = (store, id) => [String(id), refOf(id, store.clone())];

/** The story's lows in order, numbered from 1, each with whether it has its answer */
function lowsOf(facts, refs) {
  const own = facts.filter((one) => ["low", "low-answer"].includes(one.kind) && refs.includes(String(one.story)));
  const answered = new Set(own.filter((one) => one.kind === "low-answer").map((one) => Number(one.data?.id)));
  return own.filter((one) => one.kind === "low").map((one, at) => ({ ...one.data, n: at + 1, answered: answered.has(at + 1) }));
}
const openOf = (store, id) => lowsOf(Facts.readFacts(store.factsFile).facts, refsOf(store, id)).filter((low) => !low.answered);

/** The command that answers one low; a risk is never dropped */
const answerWith = (id, low) => `trickster story low ${id}.${low.n} idea${low.risk ? "" : ' | "drop <reason>"'}`;

/**
 * A find in a file the story changes (the diff from the base to `sha`) is a finding, not a low: `--risk` always, `--low`
 * until an earlier commit has a CHANGES (the one last batch) → { error } | { note } | {}
 */
function ownFiles(store, id, { lows, risks, sha }) {
  const changed = require("./overlap").changedOn(store, sha, require("./specs").runGit);
  if (!changed) return { note: "changed files not read: own files not checked" };
  const refs = refsOf(store, id);
  const batch = Facts.readFacts(store.factsFile).facts.some((one) => one.kind === "verdict" && refs.includes(String(one.story))
    && one.data?.verdict === "CHANGES" && String(one.data.sha).toLowerCase() !== sha.toLowerCase());
  const own = [...risks, ...(batch ? [] : lows)].map((line) => parts(line).file).find((file) => changed.includes(file));
  return own ? { error: `${own} is changed by this story: name it as a finding with CHANGES` } : {};
}

/** Each new find one `low` fact (the same file and text again is not new, a risk over a plain low is); the caller holds the
 *  list's lock → the given finds that still want an answer */
function put(store, id, { lows, risks, sha, by, note }) {
  const given = [...lows.map((line) => ({ ...parts(line), risk: false })), ...risks.map((line) => ({ ...parts(line), risk: true }))];
  const known = lowsOf(Facts.readFacts(store.factsFile).facts, refsOf(store, id)), open = [];
  for (const find of given) {
    let low = known.find((one) => one.file === find.file && one.text === find.text && (one.risk || !find.risk));
    if (!low) {
      const data = { ...find, sha, ...(note ? { note } : {}) };
      Facts.appendFact(store.factsFile, Facts.stamp({ story: refOf(id, store.clone()), kind: "low", by, data }), store.now());
      low = { ...data, n: known.length + 1 };
      known.push(low);
    }
    if (!low.answered && !open.includes(low)) open.push(low);
  }
  return open;
}

/** `put` under the list's lock → { open } | { error } */
function add(store, id, finds) {
  if (!finds.lows.length && !finds.risks.length) return { open: [] };
  let open = [];
  const done = store.change((list) => { open = put(store, id, finds); return { status: 200, list }; }, { lockMs: 40000 });
  return done.error ? done : { open };
}

/** `story low <id>.<n> idea` | `"drop <reason>"`: the main conversation's one answer to a low */
function run(rest, { store, env, out, err, local, caller }) {
  const fail = (message) => { err(`trickster story low: ${message}`); return 1; };
  const usage = 'Usage: trickster story low <id>.<n> idea | "drop <reason>" (a reason of at most 200 characters)';
  const named = /^(.+)\.(\d+)$/.exec(String(rest[0] || "")), word = String(rest[1] || "").trim(), reason = /^drop\s+(\S.*)$/.exec(word)?.[1];
  if (!named || rest.length !== 2 || (word !== "idea" && !(reason && reason.length <= 200))) return fail(usage);
  if (env.TRICKSTER_AGENT || caller?.()) return fail("a subagent never answers a low: the main conversation does");
  const target = local(named[1]);
  if (target.error) return fail(target.error);
  const id = Number(target.id), n = Number(named[2]);
  let low;
  const done = store.change((list) => {
    const found = require("./stories").find(list, id);
    if (found.error) return found;
    low = lowsOf(Facts.readFacts(store.factsFile).facts, refsOf(store, id))[n - 1];
    const no = (error) => ({ status: 409, error });
    if (!low) return no(`#${id} has no low ${n}`);
    if (low.answered) return no(`${id}.${n} is answered already`);
    if (reason && low.risk) return no(`${id}.${n} is a risk: it is never dropped, answer it with idea`);
    const made = reason ? { status: 200, list }
      : require("./inbox").idea(list, `${low.risk ? "Risk: " : ""}from #${id}: ${low.file}: ${low.text}`, { from: id, gap: true, files: [low.file], by: "you", now: store.now(), config: store.config });
    if (made.error) return made;
    return { ...made, facts: [{ story: String(id), kind: "low-answer", by: "you", data: { id: n, answer: reason ? "drop" : "idea", ...(reason ? { reason } : {}) } }] };
  });
  if (done.error) return fail(done.error);
  out(reason ? `low ${id}.${n} dropped` : `low ${id}.${n} is idea #${done.item.id}${low.risk ? ": a risk, tell the user" : ""}`);
  return 0;
}

module.exports = { validate, lowsOf, openOf, answerWith, ownFiles, put, add, run, FORM };
