// The failing tests a lane printed (node --test "✖ name (12ms)", TAP "not ok 3 - name"), at most 10: the merge gate's red
// error, the retro's red-check entry (#395). Pure.
const failing = (output) => [...new Set(String(output || "").split(/\r?\n/)
  .map((line) => /^\s*(?:✖|not ok \d+ -)\s+(.+?)(?:\s+\([\d.]+m?s\))?$/.exec(line.slice(0, 1000))?.[1]).filter((name) => name && name !== "failing tests:"))].slice(0, 10);

module.exports = { failing };
