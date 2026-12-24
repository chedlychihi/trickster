// Claude Code's own folder (#1326): where CLAUDE_CONFIG_DIR puts it, else <home>/.claude.
const os = require("node:os");
const path = require("node:path");

const claudeHome = ({ env = process.env, home } = {}) => env.CLAUDE_CONFIG_DIR || path.join(home || os.homedir(), ".claude");

module.exports = { claudeHome };
