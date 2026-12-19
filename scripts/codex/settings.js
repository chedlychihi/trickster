// The same PATH lookup setup uses; never probe the real Codex during discovery.
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { onPath } = require("../install/analyse");

function settings(config, env = process.env) {
  const bin = onPath("codex", env);
  return { enabled: config.codex.enabled === true || (config.codex.enabled === "auto" && Boolean(bin)), bin,
    worktreeRoot: config.codex.worktreeRoot || path.join(os.homedir(), "codex-wt"), timeoutMinutes: config.codex.timeoutMinutes || 45 };
}

// npm's Windows shim is not an executable. Resolve its JS entry and invoke Node directly, without cmd.exe.
function executable(bin) {
  if (!bin) throw new Error("Codex is enabled but codex was not found on PATH");
  if (/\.(cmd|bat)$/i.test(bin)) {
    const entry = path.join(path.dirname(bin), "node_modules", "@openai", "codex", "bin", "codex.js");
    if (!fs.existsSync(entry)) throw new Error(`Cannot resolve the Codex Node entry beside ${bin}; install the Codex executable`);
    return { executable: process.execPath, prefix: [entry] };
  }
  const fd = fs.openSync(bin, "r");
  const bytes = Buffer.alloc(100);
  let head;
  try { head = bytes.subarray(0, fs.readSync(fd, bytes, 0, bytes.length, 0)).toString(); } finally { fs.closeSync(fd); }
  return /\.m?js$/i.test(bin) || /^#!.*\bnode\b/.test(head)
    ? { executable: process.execPath, prefix: [bin] } : { executable: bin, prefix: [] };
}

function codexArgs(worktree, report, { review = false } = {}) {
  return ["exec", "-C", worktree, "-s", review ? "read-only" : "workspace-write", "-c", 'approval_policy="never"',
    "-c", "sandbox_workspace_write.network_access=false", "-c", "sandbox_workspace_write.exclude_tmpdir_env_var=true",
    "-c", "sandbox_workspace_write.exclude_slash_tmp=true", "-c", "features.memories=false",
    ...(review ? ["-c", "project_doc_max_bytes=0", "-c", 'web_search="disabled"'] : []), "-o", report, "-"];
}

module.exports = { settings, executable, codexArgs };
