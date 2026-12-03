// Away ends only on an explicit whole-message "back", "stop away" or "normal mode" (or awayUntil passing, read elsewhere)
// (docs/specs/switch-part-d.md, value 5; #415). A question, a request or a long brief keeps Away; so does a missing or
// non-string prompt (docs/specs/one-away-mode.md, value 5). Pure. Tests: test/switch-part-d-away.test.js, test/one-away-mode.test.js.
const END = /^(?:back|stop away|normal mode)$/i;

/** true: Away stays */
function stillAway(prompt) {
  if (typeof prompt !== "string") return true;
  const text = prompt.trim().replace(/[\s.!?,;:]+$/, "").replace(/\s+/g, " ");
  return !END.test(text);
}

module.exports = { stillAway };
