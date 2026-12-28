// A prompt the user did not type: a subagent's hand-back or a task notification (fix #325). The frame counts only at
// the start of the text, so a user's pasted `<agent-message from=` in mid-text stays a real prompt (#328). Shared by
// the guided-collab hook and `story learn`. Tests: test/lib/watch-and-learn-lib.test.js, test/unit/attended-away.test.js.
const FRAMES = ["Another Claude session sent a message:", "<task-notification>", "<agent-message from="];

const notTheUser = (prompt) => { const text = String(prompt || "").trimStart(); return FRAMES.some((frame) => text.startsWith(frame)); };

// The payload's `source` (#851): only these are the owner. No key at all is an older Claude Code; any other value, a new
// kind included, is not the owner until it is listed.
const OWNER_SOURCES = ["user", "sdk"];

/** For a hook that takes the owner's words: the payload is a frame, or names another sender */
const notTheOwner = (payload) => (Object.hasOwn(payload, "source") && !OWNER_SOURCES.includes(payload.source)) || notTheUser(payload.prompt);

module.exports = { notTheUser, notTheOwner };
