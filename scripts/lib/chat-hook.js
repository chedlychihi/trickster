// Shared body of the owner-words hooks: no agent frame or other sender, no agent_id. Never blocks.
const fs = require("node:fs");
const path = require("node:path");
const { notTheOwner } = require("./not-the-user");

function chatMain(words, answer, failed, input) {
  let payload;
  try { payload = JSON.parse((input ?? fs.readFileSync(0, "utf8")) || "{}"); } catch { return 0; }
  if (typeof payload?.prompt !== "string" || notTheOwner(payload) || payload.agent_id) return 0;
  const said = words(payload.prompt);
  if (!said) return 0;
  let line = null;
  try {
    line = answer(path.resolve(require("../ship/context").git(process.env.CLAUDE_PROJECT_DIR || payload.cwd || process.cwd(), "rev-parse", "--show-toplevel")), said, new Date());
  } catch (error) { line = `${failed}: ${String(error.message).split("\n")[0].slice(0, 160)}`; }
  if (line) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: line } }));
  return 0;
}

/** #825: a chat writer runs only inside the hook that read the owner's own message; throws elsewhere */
function fromChat(what) {
  const real = (file) => { try { return fs.realpathSync.native(file); } catch { return null; } };
  if (!require.main || real(require.main.filename) !== real(path.join(__dirname, "..", "hooks", "switch-chat.js"))) throw new Error(`only the owner's chat message ${what} from chat`);
}

module.exports = { chatMain, fromChat };
