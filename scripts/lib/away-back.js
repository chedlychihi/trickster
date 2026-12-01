// Away ends only when the user is really back (docs/specs/switch-part-d.md, value 5; #279). A quick answer or a question
// keeps Away; "back", a work request or anything else ends it. Every doubt, a throw included, ends Away. Pure.
// Tests: test/switch-part-d-away.test.js.
const MAX = 400;
const LINEBREAK = new RegExp("[\\r\\n" + String.fromCharCode(0x2028, 0x2029) + "]");
const BACK = /\bback\b/i;
const URL_OR_FENCE = /https?:\/\/|www\.|```|@\S+\.\w+/i;
const REQUEST = /\b(?:add|build|create|implement|make|fix|change|update|push|merge|delete|remove|write|run|start|rename|refactor|deploy|install|kindly|please|can you|could you|would you|i want|i need)\b/i;
const QUESTION_WORD = /^\s*(?:what|which|who|when|where|why|how|is|are|does|do|did|can|should|will|any)\b/i;

/** true: Away stays; `workRequest`: the guided-collab hook already read the prompt as a brief or a change request */
function stillAway(prompt, { workRequest = false } = {}) {
  try {
    if (typeof prompt !== "string" || workRequest) return false;
    const text = prompt.trim();
    if (!text || text.length > MAX || LINEBREAK.test(text)) return false;
    if (BACK.test(text) || URL_OR_FENCE.test(text) || REQUEST.test(text)) return false;
    const quick = text.split(/\s+/).length <= 12;
    return quick || text.includes("?") || QUESTION_WORD.test(text);
  } catch { return false; }
}

module.exports = { stillAway };
