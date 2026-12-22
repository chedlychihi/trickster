// Story-id validation: a local id `<n>`, or `<clone>-<n>` as another clone shows it (spec Flow 5: the clone's id is
// one letter, kept in .trickster/). Tests: test/story/inbox-exit.test.js.
const trimStoryId = (value) => String(value).trim();

function isStoryId(value) {
  return (Number.isInteger(value) && value > 0)
    || (typeof value === "string" && /^(?:[a-z]-)?\d+$/.test(trimStoryId(value)));
}

module.exports = { isStoryId, trimStoryId };
