// Checks uses the server's order, results and usual times; it never computes those facts again.
import { titleOf, clock } from "../board/words.js";
import { kindOf } from "../shared/kinds.js";

export const nameOf = (run, rows) => titleOf(rows[run.story]) || run.branch || "Check";
export const resultOf = (run) => run.result || (run.running ? "running" : run.lanes.some((part) => part.status === "red") ? "failed" : "passed");
export const dotOf = (status) => { try { return kindOf("dot", "statuses", status); } catch { return "waiting"; } };
export const groupsOf = (parts) => parts.reduce((groups, part) => {
  const last = groups.at(-1);
  if (last && part.batch != null && last[0].batch === part.batch) last.push(part); else groups.push([part]);
  return groups;
}, []);
export const partTime = (part, now) => part.status === "waiting" || part.status === "unrun" ? "waits"
  : part.status === "running" ? `${clock(Math.max(0, (now - (Date.parse(part.startedAt) || now)) / 1000))}${part.usual ? ` / ~${clock(part.usual)}` : ""}`
    : part.status === "stopped" ? "stopped" : clock(part.seconds || 0);
export function summary(run) {
  const passed = run.lanes.filter((part) => part.status === "green").length;
  const failed = run.lanes.filter((part) => part.status === "red").length;
  return run.running ? `${passed} of ${run.lanes.length} parts passed` : resultOf(run) === "stopped" ? `Stopped after ${clock(run.seconds || 0)}`
    : failed ? `${failed} of ${run.lanes.length} parts failed` : `All passed in ${clock(run.seconds || 0)}`;
}
// check's parser keeps only the last --lane. One invocation per part works in PowerShell and POSIX shells, including after a failure.
export function rerun(parts) {
  const names = [...new Set(parts.filter((part) => part.status === "red").map((part) => part.name))];
  if (!names.every((name) => /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name))) return "";
  return names.map((name) => `trickster check --lane ${name}`).join("; ");
}
export const logLines = (text) => text ? text.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n") : [];
export const failedLine = (text) => /^\s*(?:not ok\b|[✖✗×]\s|FAIL(?:ED)?\b)/.test(text.replace(/\x1b\[[0-9;]*m/g, ""));

export function oftenParts(runs) {
  const parts = new Map();
  for (const run of runs) for (const lane of run.lanes) {
    const part = parts.get(lane.name) || { name: lane.name, failed: 0, total: 0, usual: lane.usual };
    if (lane.status === "green" || lane.status === "red") { part.total += 1; if (lane.status === "red") part.failed += 1; }
    part.usual ??= lane.usual;
    parts.set(lane.name, part);
  }
  return [...parts.values()].sort((a, b) => (b.failed / (b.total || 1)) - (a.failed / (a.total || 1)) || a.name.localeCompare(b.name));
}
