// The one table of the dashboard's addresses and the right each needs (docs/specs/dashboard-base.md, Spec value 2; takes in #842).
// "read": any program on this PC, no key (the host and origin checks of server.js still hold for every address); "key": the clone's
// key (#900); "open": a POST without the key (a link's code). A <word> is one path segment. An address in no row is not served.
// Tests: test/unit/dashboard-routes.test.js.
const READS = ["/", "/old", "/inbox", "/new", "/new/inbox", "/new/checks", "/todo", "/checks", "/runs", "/runs/<id>", "/changes", "/codex", "/codex/<id>/changes", "/sweep", "/story/<id>", "/x/<name>",
  "/api/checks/<id>/log/<n>", "/api/codex/<id>/diff", "/api/state", "/api/state/story/<id>", "/api/events", "/api/ping", "/api/version", "/api/part/<id>", "/api/reports/<dir>/<name>", "/api/pictures/<id>", "/assets/<name>"];
const KEYED = ["/api/stories", "/api/stories/<id>/stage", "/api/stories/<id>/answer", "/api/inbox/<id>/triage", "/api/checks/<id>/stop",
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
