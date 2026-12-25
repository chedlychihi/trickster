// #1181 (docs/specs/design-polish.md, Spec values 3 and 4): a ux-reviewer's verdict on a built screen speaks on every lens with
// `--lens "<lens>: <text>"`, checked before anything is recorded; each proposal becomes an open question on the story.
// Tests: test/story/design-polish.test.js.
const { clip, clean } = require("./text");

const LENSES = ["Task", "Look", "Real content", "Better fit"];
const FORM = `--lens "<${LENSES.join("|")}>: <text>", each lens once, the text one of: "<small|big> <part>: <better form>, because <what the user gains>", "fix <part>: <Concept>: <what is wrong>" (only with CHANGES), "nothing found: <what was looked at>"`;
// the user's words: no path, file ending or CSS property
const PATH = /\\|(?:^|\s)(?:\.{1,2}|~)?\/\w|\w\/[\w.-]+\//;
const ENDING = /\.(?:html?|css|scss|sass|less|jsx?|tsx?|mjs|cjs|vue|svelte|json|md|png|jpe?g|svg)\b/i;
const CSS = /\b(?:overflow(?:-[xy])?|display|position|margin|padding|flex(?:-\w+)?|z-index|text-overflow|white-space|line-height|font-(?:size|weight|family)|justify-content|align-items|box-shadow|border-radius|scrollbar-\w+|(?:max|min)-(?:width|height))\s*:/i;

/** One `--lens` value → { lens, kind: "nothing"|"fix"|"proposal", text } or { error } */
function parse(value) {
  const found = /^([^:]+):\s*(.+)$/s.exec(clean(value));
  const lens = found && LENSES.find((one) => one.toLowerCase() === found[1].trim().toLowerCase());
  if (!lens) return { error: `unknown lens in "${clip(value, 60)}"` };
  const text = found[2].trim();
  if (PATH.test(text) || ENDING.test(text) || CSS.test(text)) return { error: `lens ${lens}: say it in the user's words, with no path, file ending or CSS property` };
  if (/^nothing found\s*:\s*\S/i.test(text)) return { lens, kind: "nothing", text };
  if (/^fix [^:]+:\s*[^:]+:\s*\S/i.test(text)) return { lens, kind: "fix", text };
  if (/^(?:small|big) [^:]+:\s*\S.*,\s*because \S/i.test(text)) return { lens, kind: "proposal", text };
  return { error: `lens ${lens}: "${clip(text, 60)}" has none of the forms` };
}

/** Is this a verdict on a built screen with a round in play? (a draft read, a lens review, tiny or Words: no) */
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
  if (!asked) return { proposals: [] };
  const { proposals: most, rounds } = require("../lib/workflow-mode").profileOf(ctx.store.root, ctx.store.config).uxFindings;
  const refs = [String(id), require("./clone").refOf(id, ctx.store.clone())];
  // a used round: an earlier head's check that offered proposals
  const used = new Set(require("./facts").readFacts(ctx.store.factsFile).facts.filter((one) => one.kind === "verdict" && refs.includes(String(one.story))
    && one.data?.proposals > 0 && String(one.data.sha).toLowerCase() !== sha.toLowerCase()).map((one) => one.data.sha)).size;
  const left = used < rounds;
  if (left && parsed.length !== LENSES.length) return no(`every lens is needed, ${LENSES.filter((one) => !parsed.some((p) => p.lens === one)).map((one) => `lens ${one}`).join(", ")} missing`);
  if (!left && proposals.length) return no(`no lens proposal: the screen's ${rounds} round is used up, a later idea is a new story`);
  if (proposals.length > most) return no(`at most ${most} lens proposals`);
  // all lenses said: the mark of a check of the built screen (ship/design-gate.js `results`); else it is not one
  return { proposals, [parsed.length === LENSES.length ? "judged" : "uncounted"]: true };
}

/** Each proposal as one open question `Design, <lens>: …`; the same one again adds nothing */
function ask(store, id, proposals, now) {
  if (!proposals.length) return {};
  const { withItem } = require("./stories");
  const { makeStep, askLine } = require("./steps");
  const quiet = require("../lib/switches").get(store.root, "autoLook").value === "on"; // #1328 value 8: no wait
  return store.change((list) => withItem(list, String(id), (item) => {
    let next = item;
    for (const { lens, text } of proposals) {
      const line = clip(`Design, ${lens}: ${text}`, 300);
      if ((next.steps || []).some((step) => step.type === "question" && step.text === line)) continue;
      const stepId = next.nextStep || Math.max(1, ...(next.steps || []).map((step) => step.id + 1));
      const step = { ...makeStep(stepId, line, { now, type: "question" }), by: "hook" };
      next = { ...next, steps: [...(next.steps || []), step], nextStep: stepId + 1, needs: quiet ? next.needs : [next.needs, `${askLine(stepId)} ${clip(line, 160)}`].filter(Boolean).join("\n"), updatedAt: new Date(now).toISOString() };
    }
    return { item: next };
  }, { now }), { lockMs: 40000 });
}

module.exports = { LENSES, parse, check, ask };
