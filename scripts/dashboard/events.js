// All streams share one unref'ed clock and one hash snapshot. No stream means no background work: `onOpen` runs with the
// first stream and `onIdle` when the last one goes (the GitHub PR read follows them).
const { versionOf } = require("./data");

function createEvents({ read, snapshot, boot, tickMs = 1000, pingMs = 15000, onOpen = () => {}, onIdle = () => {} }) {
  const clients = new Set();
  let timer = null, last = new Map(), pingAt = 0;
  const event = (res, name, data) => res.write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);
  function stop() { clearInterval(timer); timer = null; onIdle(); }

  function tick() {
    try {
      const state = read();
      const next = snapshot(state, last);
      const parts = [...new Set([...last.keys(), ...next.keys()])].filter((id) => last.get(id) !== next.get(id));
      last = next;
      if (parts.length) {
        const version = versionOf(state.store.dir);
        for (const res of clients) event(res, "changed", { parts, version });
      }
      if (Date.now() - pingAt >= pingMs) {
        for (const res of clients) res.write(": ping\n\n");
        pingAt = Date.now();
      }
    } catch { /* A transient store/drawer failure must not drop the connection. */ }
  }

  function subscribe(req, res) {
    if (req.method !== "HEAD" && clients.size >= 20) {
      res.writeHead(503, { "cache-control": "no-store" });
      return res.end();
    }
    const state = read();
    if (!clients.size && req.method !== "HEAD") last = snapshot(state);
    res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", connection: "keep-alive", "x-content-type-options": "nosniff" });
    if (req.method === "HEAD") return res.end();
    if (!clients.size) onOpen();
    clients.add(res);
    res.on("close", () => { clients.delete(res); if (!clients.size) stop(); });
    event(res, "hello", { version: versionOf(state.store.dir), boot });
    if (!timer) { pingAt = Date.now(); timer = setInterval(tick, tickMs); timer.unref(); }
  }

  return { subscribe, streams: () => clients.size, close() { stop(); for (const res of clients) res.end(); clients.clear(); } };
}

module.exports = { createEvents };
