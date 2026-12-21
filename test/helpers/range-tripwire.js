// Preloaded into a child by NODE_OPTIONS: a test never listens on the real dashboard range 7777-8776 (#1065). Such a
// listen emits ETRIPWIRE instead of binding. TEST_EACCES_PORT fakes the Windows "reserved port" error on that one port.
const net = require("node:net");

const real = net.Server.prototype.listen;
net.Server.prototype.listen = function listen(...args) {
  const port = Number(typeof args[0] === "object" && args[0] !== null ? args[0].port : args[0]);
  const fake = port >= 7777 && port <= 8776 ? ["ETRIPWIRE", `tripwire: a test never listens on 7777-8776 (port ${port})`]
    : Number(process.env.TEST_EACCES_PORT) === port && port > 0 ? ["EACCES", `listen EACCES: permission denied ${port}`] : null;
  if (!fake) return real.apply(this, args);
  process.nextTick(() => this.emit("error", Object.assign(new Error(fake[1]), { code: fake[0] })));
  return this;
};
