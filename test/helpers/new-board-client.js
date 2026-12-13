// A page without a browser (#911, part 1): follows one dashboard's /api/events the way the Board's script must: it holds the
// rows (rows.js fromState), applies the `hello` and `rows` messages in order (rows.js apply), and asks /api/state again
// when apply says so. `pump()` applies what the stream has delivered; `skip()` drops what it delivered so far (a missed number).
const { lib, ask, json, stream } = require("./dashboard-live");

async function follow(t, dashboard) {
  const R = lib("dashboard", "rows.js");
  const events = await stream(t, dashboard);
  await events.waitFor((one) => one.events.some((e) => e.event === "hello"));
  const me = { events, resyncs: 0, done: 0, held: null };
  me.fetch = async () => { me.held = R.fromState(json(await ask(dashboard, "/api/state"))); return me.held; };
  me.pump = async () => {
    for (; me.done < events.events.length; me.done += 1) {
      const { event, data } = events.events[me.done];
      if (event !== "hello" && event !== "rows") continue;
      if (!me.held) { await me.fetch(); continue; } // the first state, read after the first hello
      const out = R.apply(me.held, event, data);
      if (out.resync) { me.resyncs += 1; await me.fetch(); } else me.held = out.held;
    }
  };
  me.skip = () => { me.done = events.events.length; };
  me.rowsMessages = () => events.events.filter((e) => e.event === "rows").map((e) => e.data);
  me.nextRows = (count) => events.waitFor(() => me.rowsMessages().length >= count).then(() => me.rowsMessages()[count - 1]);
  await me.pump();
  return me;
}

module.exports = { follow };
