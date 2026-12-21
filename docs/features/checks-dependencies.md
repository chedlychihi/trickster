# Dependencies stop (#1154)

Before any lane runs here, `trickster check` stops with `dependencies missing in this checkout: ...` (exit 1, run reason `dependencies missing`, no lane, no replay on main). Ship prints the line, then exits 4.

| Stops when | Never stops |
|---|---|
| a lane that runs here starts `node`, `npm`, `npx`, `yarn` or `pnpm`, and the first declared dependency (`dependencies`, `devDependencies`) of the root `package.json` is in no `node_modules` of the root or an ancestor folder | `.pnp.cjs` or `.pnp.js` in the root or an ancestor, a set `NODE_PATH` |
| `node_modules` is a broken link: the line says so (with `devEnv.linkDirs`: run npm install in the main checkout) | no, optional-only or unreadable-`package.json` dependencies, no node lane, a lane that installs (`npm ci`, `npm install`, `yarn`), `--lane` of a non-node lane, docs-only, GitHub route, every lane reused |

Code: `scripts/checks/deps-installed.js`. Spec: `docs/specs/a-checkout-without-node-modules-is-named.md`.
