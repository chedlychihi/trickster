// The log writer (scripts/lanes/log-writer.js) and the log address' piece cut (scripts/dashboard/check-log.js) at the edges the journeys do not reach (#947).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createLogWriter } = require("../../scripts/lanes/log-writer");
const { logPiece, PIECE } = require("../../scripts/dashboard/check-log");

const folder = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "log writer é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* left in temp */ } });
  return dir;
};
const KEY = ["sk", "-", "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6"].join("");

test("a secret split by a word cut of a long open line is never written, in either half", { timeout: 20000 }, (t) => {
  const file = path.join(folder(t), "a.log");
  const writer = createLogWriter(file);
  const head = `${"word ".repeat(3270)}`; // 16350 characters, then the secret begins just before the 16 KB mark
  writer.write(`${head}${KEY.slice(0, 20)}`);
  writer.write(`${KEY.slice(20)} tail\n`);
  writer.end();
  const text = fs.readFileSync(file, "utf8");
  assert.ok(!text.includes(KEY.slice(0, 20)) && !text.includes(KEY.slice(20)), "no half");
  assert.match(text, /\n$/);
});

test("control codes and a URL with a password never reach the log", { timeout: 20000 }, (t) => {
  const file = path.join(folder(t), "b.log");
  const writer = createLogWriter(file);
  writer.write("\u001b[31mred\u001b[0m\u0007 fetch https://user:hunter2pass@example.org/x\n");
  writer.end();
  const text = fs.readFileSync(file, "utf8");
  assert.equal(text.includes("\u001b"), false);
  assert.ok(!text.includes("hunter2pass"));
});

test("the address never cuts a character in half and goes on from the new place", { timeout: 20000 }, (t) => {
  const dir = folder(t);
  fs.mkdirSync(path.join(dir, "checks"));
  fs.writeFileSync(path.join(dir, "checks", "1-a.json"), JSON.stringify({ at: new Date().toISOString(), pid: 1, lanes: [{ name: "A", status: "red" }] }));
  const all = "é".repeat(PIECE); // two bytes each: the first read ends inside a character unless it is cut back
  fs.writeFileSync(path.join(dir, "checks", "1-a.0.log"), all);
  const first = logPiece(dir, "1-a", "0", null).body;
  assert.ok(Buffer.byteLength(first.text) <= PIECE && first.text === "é".repeat(first.text.length), "whole characters");
  assert.equal(first.next, Buffer.byteLength(first.text));
  let rest = "", next = first.next;
  for (let piece; (piece = logPiece(dir, "1-a", "0", String(next)).body).text; next = piece.next) rest += piece.text;
  assert.equal(first.text + rest, all, "nothing lost, nothing twice");
});

test("a token of 900 characters in an open line is dropped to its end, however it is cut into pieces", { timeout: 20000 }, (t) => {
  const file = path.join(folder(t), "c.log");
  const writer = createLogWriter(file);
  const token = `sk-${"Q7x".repeat(300)}`; // 903 characters
  writer.write("a ".repeat(8100)); // the open line is at 16 KB when the token begins
  for (let at = 0; at < token.length; at += 300) writer.write(token.slice(at, at + 300));
  writer.write(" after\nnext\n");
  writer.end();
  const text = fs.readFileSync(file, "utf8");
  assert.ok(!text.includes("Q7xQ7x"), "no part of the token");
  assert.match(text, / after\nnext\n$/);
});
