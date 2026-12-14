// The dashboard top hotfix, the "+N more" chip (docs/specs/dashboard-top-hotfix.md, story #890, Test plan 4): every
// `assets/board-*.js` in a vm context (helpers/panel-env.js). DOM contract: in the In flight summary the chips past the
// fourth sit in `[data-sum-rest]` (hidden as drawn); `button[data-sum-more][aria-expanded]` toggles it, never the fold.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { makeEnv } = require("../helpers/panel-env");

const T = { timeout: 60000 };
const ASSETS = path.join(ROOT, "scripts", "dashboard", "assets");
const boardScripts = () => fs.readdirSync(ASSETS).filter((name) => /^board-.*\.js$/.test(name)).sort();

function page() {
  const env = makeEnv();
  env.window.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  env.window.FormData = class {};
  const { h } = env;
  env.body.append(h("details", { "data-inflight": "", "data-fold-key": "inflight", open: "" }, h("summary", {}, h("b", {}, "In flight"),
    h("span", { class: "sum" }, h("span", { "data-agent-summary": "" }, "builder #6"),
      h("span", { "data-sum-rest": "", hidden: "" }, h("span", { "data-agent-summary": "" }, "builder #7")),
      h("button", { type: "button", "data-sum-more": "", "aria-expanded": "false" }, "+1 more")))));
  env.document.querySelector("[data-sum-rest]").hidden = true; // as the server draws it
  env.load(...boardScripts());
  return env;
}
const rest = (env) => env.document.querySelector("[data-sum-rest]");
const more = (env) => env.document.querySelector("[data-sum-more]");

test("+N more client: a click shows the hidden chips, a second click hides them", T, () => {
  const env = page();
  assert.equal(rest(env).hidden, true, "hidden as drawn");

  more(env).click();
  assert.equal(rest(env).hidden, false, "shown");
  assert.equal(more(env).attrs["aria-expanded"], "true");
  assert.equal(more(env).textContent, "less", "the button says less while expanded");

  more(env).click();
  assert.equal(rest(env).hidden, true, "hidden again");
  assert.equal(more(env).attrs["aria-expanded"], "false");
  assert.equal(more(env).textContent, "+1 more", "and +N more when folded");
});

test("+N more client: the click does not fold the In flight band", T, () => {
  const env = page();
  const seen = [];
  env.window.addEventListener("click", (event) => seen.push(event.defaultPrevented));

  more(env).click();

  assert.deepEqual(seen, [true], "the summary's own toggle is prevented");
});
