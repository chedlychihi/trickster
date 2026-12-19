// REPAIRS step of #1092: the isolation-reviewer is folded into the security review. Its Codex kind goes from the config and the
// clone's settings; facts are never rewritten; a second run changes nothing. Tests: test/journeys/update-settings.test.js.
const Work = require("./config-work");

module.exports = {
  notice: (raw) => (Work.dropIsolation(raw) === raw ? null : "removed isolation from codexReviews: the security-reviewer makes the isolation checks now"),
  config: (raw) => Work.dropIsolation(raw),
  state: (dir) => {
    const Store = require("./main-checkout").cloneSettings;
    const listed = (entries) => Object.entries(entries).filter(([key, entry]) => key.endsWith(".codexReviews") && Work.dropKind(entry?.value) !== entry?.value);
    const state = Store.readState(dir);
    if (state.why) return `${state.why}: left as it is (isolation in codexReviews is ignored)`;
    if (!listed(state.entries).length) return null;
    try {
      Store.update(dir, (entries) => { for (const [, entry] of listed(entries)) entry.value = Work.dropKind(entry.value); });
    } catch (error) { return `settings.json not repaired (${error.message}): isolation in codexReviews is ignored`; }
    return "removed isolation from this clone's codexReviews settings (settings.json)";
  },
};
