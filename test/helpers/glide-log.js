// Which elements of the fake page were given a height animation: the fake DOM animates nothing by itself.
const { Element } = require("./fake-dom");

/** Installs the spy for one test → the list of animated elements, in order; `log.length = 0` starts again */
function glideLog(t) {
  const log = [], had = Element.prototype.animate;
  Element.prototype.animate = function animate(frames) {
    if ([].concat(frames).some((one) => one.height !== undefined)) log.push(this);
    const run = { cancel() {}, finish() {} };
    queueMicrotask(() => run.onfinish?.()); // over at once: a later change starts a new one, as in a browser
    return run;
  };
  t.after(() => { if (had) Element.prototype.animate = had; else delete Element.prototype.animate; });
  return log;
}

module.exports = { glideLog };
