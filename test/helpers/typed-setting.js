// Shared by the typed-setting tests (#1417, docs/features/night-and-away.md part A): a chat project whose owner types a
// line, through the real chat hook. Temp projects only (their own settings.json and git keys, never this clone's).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { templateSet } = require("./project");
const { chatProject } = require("./switch-chat");

const tpls = templateSet();
test.after(() => { tpls.check(); tpls.dispose(); });

const DONE = "Done by the hook: run nothing.";

/** A chat project: p.said(line) = the reply; p.value(key) the clone's own value; p.own(key, value) writes it; p.night() */
function typed(t, config = {}, profile) {
  const p = chatProject(t, { template: tpls, ...config });
  const settings = path.join(p.trust, "settings.json");
  if (profile) p.git("config", "--local", "trickster.work", profile);
  p.settings = () => (fs.existsSync(settings) ? JSON.parse(fs.readFileSync(settings, "utf8")) : {});
  p.value = (key) => p.settings()[key]?.value;
  p.own = (values) => {
    fs.mkdirSync(p.trust, { recursive: true });
    fs.writeFileSync(settings, JSON.stringify(Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { value, at: new Date().toISOString(), by: "owner" }]))));
  };
  p.said = (line, extra) => { const done = p.say(line, extra); assert.equal(done.status, 0, `${line}: ${done.stderr}`); return done.context; };
  p.night = () => p.away(); // #1491: a night is Away
  return p;
}
const NIGHT = /^Not set: .+ loosens a check while you are Away\. Type "back", then send it again\.$/s;
/** refused while away: the Away text, and the clone's settings are as before */
const refused = (p, line, text = NIGHT) => {
  const before = JSON.stringify(p.settings());
  assert.match(p.said(line), text, line);
  assert.equal(JSON.stringify(p.settings()), before, `${line}: nothing written`);
};
const passes = (p, line) => { const reply = p.said(line); assert.ok(reply.includes(DONE), `${line} passes: ${JSON.stringify(reply)}`); };

module.exports = { DONE, NIGHT, typed, refused, passes };
