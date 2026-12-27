// One shared unref clock and snapshot for all streams; no background work without a client.
const { versionIn } = require("./state-cache");
const { rowsOf, diffRows } = require("./rows");
const { unparented } = require("./data");

// read() gives the kept state (state-cache.js): the same `state.drawn` Map means nothing changed, so a tick draws nothing
function createEvents({ read, snapshot, boot, version = versionIn, tickMs = 1000, pingMs = 15000, onOpen = () => {}, onIdle = () => {} }) {
  const clients = new Set();
  let timer = null, last = new Map(), seen = null, pingAt = 0, sentRows = null, seq = 0;
  const event = (res, name, data) => res.write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);
  function stop() { clearInterval(timer); timer = null; onIdle(); }

  // Keep the sequence and row snapshot consistent across HTTP reads and every stream.
  function rowsNow(state) {
    const next = rowsOf(unparented(state));
    if (sentRows) {
      const { upsert, gone } = diffRows(sentRows, next);
      if (upsert.length || gone.length) { seq += 1; for (const res of clients) event(res, "rows", { boot, seq, upsert, gone }); }
    }
    sentRows = next;
    return seq;
  }

  function tick() {
    try {
      const state = read({ timer: true });
      if (state.drawn !== seen) {
        rowsNow(state);
        const next = snapshot(state, last);
        const parts = [...new Set([...last.keys(), ...next.keys()])].filter((id) => last.get(id) !== next.get(id));
        last = next;
        seen = state.drawn;
        if (parts.length) {
          const stamp = version(state);
          for (const res of clients) event(res, "changed", { parts, version: stamp });
        }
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
    const helloSeq = rowsNow(state); // before this stream is a client: its hello holds the number
    if (!clients.size && req.method !== "HEAD") { last = snapshot(state); seen = state.drawn; }
    res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", connection: "keep-alive", "x-content-type-options": "nosniff" });
    if (req.method === "HEAD") return res.end();
    if (!clients.size) onOpen();
    clients.add(res);
    res.on("close", () => { clients.delete(res); if (!clients.size) stop(); });
    event(res, "hello", { version: version(state), boot, seq: helloSeq });
    if (!timer) { pingAt = Date.now(); timer = setInterval(tick, tickMs); timer.unref(); }
  }

  return { subscribe, rowsNow, streams: () => clients.size, close() { stop(); for (const res of clients) res.end(); clients.clear(); } };
}

module.exports = { createEvents };
