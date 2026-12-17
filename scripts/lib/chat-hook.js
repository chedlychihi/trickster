// The body shared by the owner-words UserPromptSubmit hooks (lane-ok-chat.js #972, switch-chat.js #998): proof only from a string prompt that
// is not an agent's frame (not-the-user.js) and has no agent_id, the whole message the words; the answer goes out as additionalContext.
// Never blocks (exit 0); the message is never kept or echoed. words(prompt) → what answer() takes, or null; answer(top, words) → line | null.
const fs = require("node:fs");
const path = require("node:path");
const { notTheUser } = require("./not-the-user");

function chatMain(words, answer, failed) {
  let payload;
  try { payload = JSON.parse(fs.readFileSync(0, "utf8") || "{}"); } catch { return 0; } // unreadable input: never block the prompt
  if (typeof payload?.prompt !== "string" || notTheUser(payload.prompt) || payload.agent_id) return 0;
  const said = words(payload.prompt);
  if (!said) return 0;
  let line = null;
  try {
    const { git } = require("../ship/context");
    line = answer(path.resolve(git(process.env.CLAUDE_PROJECT_DIR || payload.cwd || process.cwd(), "rev-parse", "--show-toplevel")), said, new Date());
  } catch (error) { line = `${failed}: ${String(error.message).split("\n")[0].slice(0, 160)}`; }
  if (line) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: line } }));
  return 0;
}

module.exports = { chatMain };
