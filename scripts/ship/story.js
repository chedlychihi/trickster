// Ship-side story helpers: the story of a branch or PR, read from the store.
const { openStore } = require("../story/store");
const { parseRef, refIn, refOf } = require("../story/clone");

/**
 * The story of a ship (`id`, or its branch) or a merge (the PR's number, branch and title). The PR's link and its
 * branch decide; the title is editable by anyone, so it only names the story when nothing else does and is refused
 * when it names another one.
 */
function linkedStory(root, config, { id, branch, number, title, spec = false } = {}) {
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
  const story = (number && stories.find((one) => one.link?.pr === number))
    || (branchRef && local(branchRef))
    || (branch && stories.find((one) => one.link?.branch === branch)) || null;
  const titleRef = title ? refIn({ title }) : null;
  if (!titleRef) return { store, story: story || (spec && branch ? headingStory(root, config, branch, stories) : null) };
  if (!story) return { store, story: local(titleRef) };
  if (titleRef.id !== story.id || (titleRef.clone && store.clone() && titleRef.clone !== store.clone()))
    throw new Error(`PR title names ${refOf(titleRef.id, titleRef.clone)} but its link or branch is story ${refOf(story.id, store.clone())}; fix the title`);
  return { store, story };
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

module.exports = { linkedStory, fixStory, shipRank };
