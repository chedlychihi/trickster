// One table of local read, keyed-write and open-code addresses. An address absent from it is 404.
const READS = ["/", "/inbox", "/new", "/new/inbox", "/new/checks", "/todo", "/checks", "/runs", "/runs/<id>", "/changes", "/codex", "/codex/<id>/changes", "/sweep", "/story/<id>", "/x/<name>",
  "/api/checks/<id>/log/<n>", "/api/codex/<id>/diff", "/api/state", "/api/state/story/<id>", "/api/done", "/api/find", "/api/plan", "/api/events", "/api/ping", "/api/version", "/api/part/<id>", "/api/reports", "/api/reports/<dir>/<name>", "/api/pictures/<id>", "/assets/<name>"];
const KEYED = ["/api/stories", "/api/stories/<id>/stage", "/api/stories/<id>/answer", "/api/checks/<id>/stop",
  "/api/stories/<id>/steps", "/api/stories/<id>/steps/<n>", "/api/stories/<id>/note", "/api/stories/<id>/edit", "/api/stories/<id>/pictures", "/api/stories/<id>/not-doing",
  "/api/stories/<id>/subs", "/api/story/<id>/first-use", "/api/story/<id>/look", "/api/key/code", "/api/key/new"];

const ROUTES = Object.freeze([
  ...READS.map((path) => ({ method: "GET", path, right: "read" })),
  ...KEYED.map((path) => ({ method: "POST", path, right: "key" })),
  { method: "POST", path: "/api/key", right: "open" },
].map(Object.freeze));

const segments = (path) => String(path).split("/").filter(Boolean);
const fits = (pattern, parts) => {
  const want = segments(pattern);
  return want.length === parts.length && want.every((one, at) => /^<[a-z]+>$/.test(one) ? parts[at] !== "" : one === parts[at]);
};

/** "read" | "key" | "open" for a method and a path (HEAD is a GET), or null: no such address */
function rightOf(method, pathname) {
  const verb = method === "HEAD" ? "GET" : method;
  const parts = segments(pathname);
  return ROUTES.find((route) => route.method === verb && fits(route.path, parts))?.right ?? null;
}

module.exports = { ROUTES, rightOf };
