// Ship-side story helpers: the story of a branch or PR, read from the store.
const { openStore } = require("../story/store");
const { parseRef, refIn, refOf } = require("../story/clone");

/**
 * The story of a ship (`id`, or its branch) or a merge (the PR's number, branch and title; `cross`: from a fork).
 * A ship: the branch decides, the title only names the story when nothing else does. A merge (#1512): only the story
 * that records the PR; a branch or title naming another one is refused.
 */
function linkedStory(root, config, { id, branch, number, title, cross = false, spec = false } = {}) {
  const store = openStore(root, { config });
  const stories = store.read().items;
  const local = (ref, shown) => {
    if (ref.clone && ref.clone !== store.clone()) throw new Error(`story ${ref.clone}-${ref.id} belongs to another clone; run its gate in that clone`);
    const story = stories.find((one) => one.id === ref.id);
    if (!story) throw new Error(`No story #${shown || refOf(ref.id, ref.clone)}`);
    return story;
  };
  if (id !== undefined) {
    const ref = parseRef(id);
    if (!ref) throw new Error(`invalid story id: ${id}`);
    return { store, story: local(ref, id) };
  }
  const branchRef = refIn({ branch });
  const found = number ? require("../story/links").storyOfPr(stories, { number, branch: cross ? null : branch }) : null;
  if (found?.taken) { // #1512: its open review must not be skipped by a second PR from the same branch
    const { id: other, link } = found.taken;
    const closed = require("../story/view").readView(store.dir).prs?.[link.pr]?.state === "CLOSED"; // story set reads the closed PR from the watcher's view
    throw new Error(`PR #${number} names #${other}, which does not record it: ${closed ? "" : "trickster story watch --once, then "}trickster story set ${other} --pr ${number}, or fix the title`);
  }
  const story = found ? found.story : (branchRef && local(branchRef)) || (branch && stories.find((one) => one.link?.branch === branch)) || null;
  const titleRef = title ? refIn({ title }) : null;
  const named = number && !story && (branchRef || titleRef);
  if (named) { const { id: other } = local(named); throw new Error(`PR #${number} names #${other}, which does not record it: trickster story set ${other} --pr ${number}, or fix the title`); }
  if (!titleRef) return { store, story: story || (spec && branch ? headingStory(root, config, branch, stories) : null) };
  if (!story) return { store, story: local(titleRef) };
  if (titleRef.id !== story.id || (titleRef.clone && store.clone() && titleRef.clone !== store.clone()))
    throw new Error(`PR title names ${refOf(titleRef.id, titleRef.clone)} but its link or branch is story ${refOf(story.id, store.clone())}; fix the title`);
  return { store, story };
}

/**
 * #1512: the story of the merge's PR; one that no story records gets one, kind `other` (never an approval), with the PR
 * saved as open. Its branch is the head branch when that is a local branch here and free to link, else GitHub's own
 * `pull/<n>/head`, fetched at each merge
 */
function prStory(root, config, pr) {
  const { git } = require("./context"), { clip, MAX_TITLE } = require("../story/text"), number = pr.number;
  const cross = pr.isCrossRepository !== false;
  let { store, story } = linkedStory(root, config, { number, title: pr.title, branch: pr.headRefName, cross });
  if (!story) {
    const head = pr.headRefName;
    const here = !cross && git(root, "for-each-ref", "--format=%(refname)", `refs/heads/${head}`).trim() === `refs/heads/${head}`;
    // the PR's title and author are data: only characters no shell reads, never read for a kind or a story number
    const title = clip(`PR #${number} by ${pr.author?.login || "?"}: ${pr.title || head}`.replace(/[^\p{L}\p{N} .,:_#/-]+/gu, " ").replace(/\s+/g, " "), MAX_TITLE);
    const made = store.change((list) => {
      const found = list.items.find((one) => one.link?.pr === number); // looked up again under the lock: one story per PR
      if (found) return { status: 200, found };
      const branch = here && !require("../story/links").takenBranch(list.items, { id: list.next }, head, store.config) ? head : `pull/${number}/head`;
      return require("../story/stories").addStory(list, { title, kind: "other", branch, pr: number }, { by: "ship", now: store.now(), kinds: store.kinds, config: store.config });
    });
    if (made.error) throw new Error(made.error);
    story = made.found || made.item;
    if (!made.found) {
      const View = require("../story/view"), view = View.readView(store.dir);
      View.writeView(store.dir, { ...view, prs: { ...view.prs, [number]: { state: "OPEN", branch: story.link.branch, draft: Boolean(pr.isDraft) } } });
      console.log(`PR #${number} had no story: made #${refOf(story.id, store.clone())} for it (kind other)`);
    }
  }
  if (story.link?.branch === `pull/${number}/head`) git(root, "fetch", "--quiet", "origin", `+refs/pull/${number}/head:refs/remotes/origin/pull/${number}/head`);
}

/** #1467: a fix/ branch that no story names gets one, whatever its size or files; null: any other branch */
function fixStory(root, config, branch, title) {
  if (!branch.startsWith("fix/")) return null;
  const { store, story } = linkedStory(root, config, { branch, spec: true });
  if (story) return null; // its spec names it: ship links that one
  const made = store.change((list) => require("../story/stories").addStory(list, { text: title, kind: "fix", branch }, { by: "ship", now: store.now(), kinds: store.kinds, config: store.config }));
  if (made.error) throw new Error(made.error);
  console.log(`Job card on story #${refOf(made.item.id, store.clone())}, branch ${branch}`);
  return made.item;
}

/** #1142: the one local story named by the heading of the spec files `branch` adds (a punch list too), else null: none named, two or more, or none of this clone's */
function headingStory(root, config, branch, stories) {
  const { git } = require("./context"), base = config.branches?.base || "main";
  try {
    const range = [`origin/${base}`, base].find((one) => { try { git(root, "rev-parse", "--verify", `${one}^{commit}`); return true; } catch { return false; } });
    const files = git(root, "diff", "--name-only", "--diff-filter=A", `${range}...refs/heads/${branch}`, "--", "docs/specs/").split(/\r?\n/).filter((file) => /^docs\/specs\/[^/]+\.md$/.test(file));
    const named = new Set(files.flatMap((file) => [...(/^# .*$/m.exec(git(root, "show", `refs/heads/${branch}:${file}`)) || [""])[0].matchAll(/#(\d+)(?!\d)/g)].map((one) => Number(one[1]))));
    const one = named.size === 1 ? stories.find((story) => story.id === [...named][0]) : null;
    // only a story that is free: no PR, not resolved or Done, no other branch (a heading that merely mentions a story never links it)
    return one && !one.link?.pr && !one.resolution && one.stage !== "done" && (!one.link?.branch || one.link.branch === branch) ? one : null;
  } catch { return null; }
}

/** The story's place on the planner's path (1 = first; #375's ship order); null: no story or off the path */
function shipRank(store, story) {
  if (!story) return null;
  const list = store.read();
  const facts = require("../story/facts").readFacts(store.factsFile).facts;
  const kindOf = (id) => list.items.find((item) => item.id === id)?.kind || null;
  const ctx = { store, facts, now: store.now(), clone: store.clone(), kindOf, config: store.config, specs: require("../story/specs").specSources(store, list.items) };
  const at = require("../story/planner").rankPath(list, ctx).all.findIndex((entry) => entry.id === story.id);
  return at < 0 ? null : at + 1;
}

module.exports = { linkedStory, prStory, fixStory, shipRank };
