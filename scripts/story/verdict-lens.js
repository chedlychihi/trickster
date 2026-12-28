// #1181 (docs/specs/design-polish.md, Spec values 3 and 4): a ux-reviewer's verdict on a built screen speaks on every lens with
// `--lens "<lens>: <text>"`, checked before anything is recorded; each proposal becomes an open question on the story, one after the
// round an idea; Task may say `not tried: <reason>` (#1228).
// Tests: test/story/design-polish.test.js.
const { clip, clean } = require("./text");

const LENSES = ["Task", "Look", "Real content", "Better fit"];
const FORM = `--lens "<${LENSES.join("|")}>: <text>", each lens once, the text one of: "<small|big> <part>: <better form>, because <what the user gains>", "fix <part>: <Concept>: <what is wrong>" (only with CHANGES), "nothing found: <what was looked at>", "not tried: <reason>" (Task only)`;
// the user's words: no path, file ending or CSS property
const PATH = /\\|(?:^|\s)(?:\.{1,2}|~)?\/\w|\w\/[\w.-]+\//;
const ENDING = /\.(?:html?|css|scss|sass|less|jsx?|tsx?|mjs|cjs|vue|svelte|json|md|png|jpe?g|svg)\b/i;
const CSS = /\b(?:overflow(?:-[xy])?|display|position|margin|padding|flex(?:-\w+)?|z-index|text-overflow|white-space|line-height|font-(?:size|weight|family)|justify-content|align-items|box-shadow|border-radius|scrollbar-\w+|(?:max|min)-(?:width|height))\s*:/i;

/** One `--lens` value → { lens, kind: "nothing"|"untried"|"fix"|"proposal", text } or { error } */
function parse(value) {
  const found = /^([^:]+):\s*(.+)$/s.exec(clean(value));
  const lens = found && LENSES.find((one) => one.toLowerCase() === found[1].trim().toLowerCase());
  if (!lens) return { error: `unknown lens in "${clip(value, 60)}"` };
  const text = found[2].trim();
  if (PATH.test(text) || ENDING.test(text) || CSS.test(text)) return { error: `lens ${lens}: say it in the user's words, with no path, file ending or CSS property` };
  if (/^nothing found\s*:\s*\S/i.test(text)) return { lens, kind: "nothing", text };
  const untried = lens === "Task" && /^not tried\s*:\s*(\S.*)$/is.exec(text);
  if (untried) return { lens, kind: "untried", text: untried[1] };
  if (/^fix [^:]+:\s*[^:]+:\s*\S/i.test(text)) return { lens, kind: "fix", text };
  if (/^(?:small|big) [^:]+:\s*\S.*,\s*because \S/i.test(text)) return { lens, kind: "proposal", text };
  return { error: `lens ${lens}: "${clip(text, 60)}" has none of the forms` };
}

/** Is this a verdict on a built screen with a round in play? (a draft read, a lens review or a Words: spec: no) */
function built(ctx, { role, id, sha, lensReview }) {
  if (role !== "ux-reviewer" || lensReview) return false;
  const { store } = ctx, G = require("../ship/design-gate"), base = store.config.branches.base;
  if (!G.on(store.root, store.config) || !G.screenAt(store.root, store.config, base, sha.toLowerCase())) return false;
  const story = store.read().items.find((one) => one.id === id);
  return Boolean(story) && !G.exempt(store.root, story, [], base, sha);
}

/** The verdict's lenses → { proposals } or { error }; nothing is written here */
function check(ctx, { role, id, sha, value, values, lensReview }) {
  const no = (why) => ({ error: `${why}; the form: ${FORM}` });
  const asked = built(ctx, { role, id, sha, lensReview });
  if (!asked && !values.length) return { proposals: [] };
  if (role !== "ux-reviewer") return no("--lens is the ux-reviewer's");
  const parsed = values.map(parse);
  const bad = parsed.find((one) => one.error);
  if (bad) return no(bad.error);
  if (new Set(parsed.map((one) => one.lens)).size !== parsed.length) return no("a lens twice");
  if (value !== "CHANGES" && parsed.some((one) => one.kind === "fix")) return no("a lens fix is only with CHANGES");
  const proposals = parsed.filter((one) => one.kind === "proposal");
  if (!asked) return no("--lens judges a built screen and none is judged at this commit (no screen change, or the design check is off or skipped): leave --lens out");
  const { proposals: most, rounds } = require("../lib/workflow-mode").profileOf(ctx.store.root, ctx.store.config).uxFindings;
  const refs = [String(id), require("./clone").refOf(id, ctx.store.clone())];
  // a used round: an earlier head's check that offered proposals
  const used = new Set(require("./facts").readFacts(ctx.store.factsFile).facts.filter((one) => one.kind === "verdict" && refs.includes(String(one.story))
    && one.data?.proposals > 0 && String(one.data.sha).toLowerCase() !== sha.toLowerCase()).map((one) => one.data.sha)).size;
  const left = used < rounds;
  if (left && parsed.length !== LENSES.length) return no(`every lens is needed, ${LENSES.filter((one) => !parsed.some((p) => p.lens === one)).map((one) => `lens ${one}`).join(", ")} missing`);
  if (left && proposals.length > most) return no(`at most ${most} lens proposals`);
  // all lenses said: the mark of a check of the built screen (ship/design-gate.js `results`); else it is not one
  const untried = parsed.find((one) => one.kind === "untried")?.text;
  return { proposals: left ? proposals : [], late: left ? [] : proposals, untried, [parsed.length === LENSES.length ? "judged" : "uncounted"]: true };
}

/** Each proposal as one open question `Design, <lens>: …`; the same one again adds nothing */
function ask(store, id, proposals, now) {
  if (!proposals.length) return {};
  const { withItem } = require("./stories");
  const { makeStep, askLine } = require("./steps");
  return store.change((list) => withItem(list, String(id), (item) => {
    let next = item;
    for (const { lens, text } of proposals) {
      const line = clip(`Design, ${lens}: ${text}`, 300);
      if ((next.steps || []).some((step) => step.type === "question" && step.text === line)) continue;
      const stepId = next.nextStep || Math.max(1, ...(next.steps || []).map((step) => step.id + 1));
      const step = { ...makeStep(stepId, line, { now, type: "question" }), by: "hook" };
      next = { ...next, steps: [...(next.steps || []), step], nextStep: stepId + 1, needs: [next.needs, `${askLine(stepId)} ${clip(line, 160)}`].filter(Boolean).join("\n"), updatedAt: new Date(now).toISOString() };
    }
    return { item: next };
  }, { now }), { lockMs: 40000 });
}

/** After the verdict: the untried reason in the story's log (and the project's first as an idea), each late proposal as one idea */
function keep(store, id, { late = [], untried }, now) {
  const { idea } = require("./inbox");
  const once = (text, known) => store.change((list) => (list.items.some(known) ? {} : idea(list, text, { from: id, by: "hook", now, config: store.config })), { now });
  const results = late.map(({ lens, text }) => {
    const line = clip(`from #${id}: Design, ${lens}: ${text}`, 300);
    return once(line, (one) => one.title === line || one.details === line);
  });
  if (untried) {
    const { withItem } = require("./stories");
    results.push(store.change((list) => withItem(list, String(id), (item) => require("./management").logReport(item, clip(`Not tried in the real app: ${untried}`, 300), { by: "hook", now })), { now }));
    const first = "give trickster a way to start this app";
    results.push(once(first, (one) => /way to start this app/i.test(`${one.title} ${one.details}`)));
  }
  return results.find((one) => one?.error) || {};
}

module.exports = { LENSES, parse, check, ask, keep };
