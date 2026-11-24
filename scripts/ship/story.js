const { openStore } = require("../story/store");
const { parseRef, refIn, refOf } = require("../story/clone");

function linkedStory(root, config, { id, branch, number, title } = {}) {
  const store = openStore(root, { config });
  const ref = id === undefined ? refIn({ title, branch }) : parseRef(id);
  if (id !== undefined && !ref) throw new Error(`invalid story id: ${id}`);
  if (ref?.clone && ref.clone !== store.clone()) throw new Error(`story ${ref.clone}-${ref.id} belongs to another clone; run its gate in that clone`);
  const stories = store.read().items;
  const story = ref ? stories.find((one) => one.id === ref.id) : stories.find((one) => (number && one.link?.pr === number) || (branch && one.link?.branch === branch));
  if (ref && !story) throw new Error(`No story #${id || refOf(ref.id, ref.clone)}`);
  return { store, story };
}

module.exports = { linkedStory };
