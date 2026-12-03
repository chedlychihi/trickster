// A free loopback port and a JSON GET that answers null on any failure (shared by the dashboard start tests).
const http = require("node:http");
const net = require("node:net");

const freePort = () => new Promise((resolve, reject) => {
  const server = net.createServer();
  server.on("error", reject);
  server.listen(0, "127.0.0.1", () => { const { port } = server.address(); server.close(() => resolve(port)); });
});
const getJson = (port, route) => new Promise((resolve) => {
  const req = http.get({ host: "127.0.0.1", port, path: route, headers: { host: `127.0.0.1:${port}` }, timeout: 3000 }, (res) => {
    let text = "";
    res.on("data", (chunk) => { text += chunk; });
    res.on("end", () => { try { resolve(JSON.parse(text)); } catch { resolve(null); } });
  });
  req.on("error", () => resolve(null));
  req.on("timeout", () => { req.destroy(); resolve(null); });
});

module.exports = { freePort, getJson };
