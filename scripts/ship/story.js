// Ship-side story helpers: the story of a branch or PR, read from the store.
const { openStore } = require("../story/store");
const { parseRef, refIn, refOf } = require("../story/clone");

/**
 * The story of a ship (`id`, or its branch) or a merge (the PR's number, branch and title). The PR's link and its
 * branch decide; the title is editable by anyone, so it only names the story when nothing else does and is refused
 * when it names another one.
 */
function linkedStory(root, config, { id, branch, number, title } = {}) {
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
  if (!titleRef) return { store, story };
  if (!story) return { store, story: local(titleRef) };
  if (titleRef.id !== story.id || (titleRef.clone && store.clone() && titleRef.clone !== store.clone()))
    throw new Error(`PR title names ${refOf(titleRef.id, titleRef.clone)} but its link or branch is story ${refOf(story.id, store.clone())}; fix the title`);
  return { store, story };
}

module.exports = { linkedStory };
