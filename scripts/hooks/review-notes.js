// #1386 (docs/specs/review-notes.md, Spec values 1 and 2), for agents-status.js: which hand-back is a review's, where it is
// saved and what the next review's start is told, the counted causes and lesson lines too (#982). A failure is a hook-failed
// fact, never a verdict, hand-back or stop. Tests: test/story/review-notes.test.js, test/story/lessons-causes.test.js.
const { failed } = require("./agents-status-lib");
const { briefOf, briefFields } = require("./agents-status-recover");

const reviews = (ctx, role) => role === "spec-reviewer"
  || require("./agent-gates").reviewersOf(require("../lib/own-gates").configFor(ctx.root, ctx.store.config, role)).includes(role);
const folderOf = (ctx) => {
  const main = require("../lib/main-checkout").mainCheckout(ctx.root) || ctx.root;
  return require("../story/handoff-folder").handoffDir(main, ctx.store.config);
};
const factsOf = (ctx) => require("../story/facts").readFacts(ctx.store.factsFile).facts;

/** The agent's brief's lens and branch; the story's linked branch when the brief names none */
function fieldsOf(ctx, input, id) {
  const brief = briefOf(input, ctx);
  const { lens, branch } = typeof brief === "string" ? briefFields(brief, id) : {};
  return { lens, branch: branch || ctx.store.read().items.find((one) => one.id === id)?.link?.branch };
}

function save(ctx, input, { id, role, mine, text, overwrite, via }) {
  try {
    if (!id || !input.agent_id || !String(text || "").trim() || !reviews(ctx, role)) return;
    const { lens, branch } = fieldsOf(ctx, input, id);
    const said = factsOf(ctx).findLast((one) => one.kind === "verdict" && one.data?.agentId === input.agent_id)?.data;
    require("../story/handoffs").saveNote(folderOf(ctx), { id, role, lens: mine?.lens || lens, verdict: said?.verdict, branch, start: mine?.since,
      sha: said?.sha || (branch && require("./review-gate").headOf(ctx, branch)), agent: input.agent_id, at: ctx.now, via, refused: mine?.refused }, text, { overwrite });
  } catch (error) { failed(ctx, error); }
}

/** The sentence naming the story's earlier notes, or null */
function earlier(ctx, input, role) {
  try {
    const brief = briefOf(input, ctx);
    if (typeof brief !== "string") return null;
    const story = require("./agent-gates").storyIn(brief, ctx.store.read().items, { done: true }).story;
    if (!story) return null;
    // nothing from before the story's last merge or reopen
    const merged = factsOf(ctx).findLast((one) => one.kind === "merged" && one.data?.files !== "specs" && Number(String(one.story).replace(/^[a-z]-/, "")) === story.id);
    const since = Math.max(Date.parse(merged?.ts) || 0, Date.parse(story.reopenedAt) || 0);
    const note = require("../story/handoffs").earlierNote(folderOf(ctx), { id: story.id, role, ...fieldsOf(ctx, input, story.id), since });
    return note && `Earlier notes ${note.file}: ${note.verdict} at ${note.sha.slice(0, 9)}, ${note.date}. Check whether each is fixed, then review the whole diff as usual.`;
  } catch (error) { failed(ctx, error); return null; }
}

/** The sentences holding every lesson line, then every counted cause (#982), or null; lessonMin 0: none */
function causesLine(ctx) {
  try {
    const lessons = require("../story/lessons");
    const { lessonMin } = lessons.lessonMinOf(ctx.store);
    if (lessonMin === 0) return null;
    const all = lessons.causesOf(ctx.store, lessonMin, { unread: (error) => failed(ctx, error) });
    const named = all.filter((one) => one.stories.length).map((one) => one.cause);
    const lines = all.filter((one) => one.line).map((one) => `${one.line.file}: ${one.line.text}`);
    return [lines.length && `Lesson lines (one broken again: record its cause): ${lines.join(" | ")}`,
      named.length && `Causes named before (reuse one that fits in --classes): ${named.join("; ")}.`].filter(Boolean).join(" ") || null;
  } catch (error) { failed(ctx, error); return null; }
}

/** SubagentStart of a reviewer or critic: one line naming the earlier notes, the causes and the lesson lines, on stdout */
function tell(ctx, input) {
  try {
    const role = input.agent_type;
    if (!reviews(ctx, role)) return;
    const additionalContext = [earlier(ctx, input, role), causesLine(ctx)].filter(Boolean).join(" ");
    if (additionalContext) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "SubagentStart", additionalContext } }));
  } catch (error) { failed(ctx, error); }
}

module.exports = { save, tell };
