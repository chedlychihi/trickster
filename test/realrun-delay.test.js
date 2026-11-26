// Real run for story #82 (throwaway, never merged): a passing test with a literal sleep the audit flags.
const test = require("node:test");
const assert = require("node:assert/strict");
test("real run: a literal sleep", async () => { await new Promise((done) => setTimeout(done, 10)); assert.ok(true); });

