# Screen targets in one sitting: the two gates and their attack tests (story #343)

The page gate of `trickster shot` and the image gate of `trickster references picture`, with the security spec
passes' findings (round 1: M1-M4, T1-T19; round 2: R1-R9) as named test cases. Flow and parts:
[screen-targets](screen-targets.md); the other values and tests: [screen-targets-values](screen-targets-values.md).

## Two host rules, on purpose

- A page (`trickster shot`) is shot only on a picked product's own host: pages run scripts and can reach the network
  from the browser, so the list is the owner's picks.
- An image (`trickster references picture`) may come from any public https host: product pictures live on CDNs,
  blogs, changelogs and press kits, never only on the product's host. An image is bytes checked by signature, never
  run, so the rule is "public address", not "picked host". The two functions are separate and tested apart.

## The page gate (`scripts/lib/shot-allow.js`, `allowedUrl(url, references, { start }) → null | refusal`)

- `start` is the call's first URL (R8): the rule for every later hop knows whether the call started remote.
- The URL is parsed with `new URL()`; every decision reads `protocol`, `hostname`, `port`, never a regex on the
  string. Schemes: `file:`, `http:`, `https:` only; any other is refused (`view-source:`, `data:`, `javascript:`,
  `blob:`, `chrome:`, `about:`, `ftp:`, `ws:`).
- Local (allowed only when `start` is local): `file:` with an empty host or `localhost`; `http:`/`https:` on
  `localhost`, `*.localhost`, `127.0.0.1` (and the forms `new URL` normalizes to it, such as `127.1` and
  `2130706433`), `[::1]`. A `file:` URL with any other host (a UNC share) is refused. `0.0.0.0` and
  `[::ffff:127.0.0.1]` are refused.
- Remote: `https:` only, the default port only, no userinfo; the hostname (lower case, a trailing dot removed) equals
  a picked host or ends with `.<picked host>`. A picked host is the hostname of a `references[].link` with one
  leading `www.` label dropped; an entry with an empty or unparsable host is ignored, never matches.
- The picks are read from the main checkout's `trickster.config.json` (`gitPaths().main`), never from the caller's
  worktree (M3). The refusal names no command: `<host> is not a picked reference: ask the owner to pick it (skill
  references)`. `http:` remote: `only https for a remote page: <url>`.
- Every Document request is checked before it is sent (M2): the capture session enables `Fetch` with the pattern
  `resourceType: "Document"`; each paused request (the first, every redirect hop, every frame navigation) runs
  `allowedUrl(…, { start })`, then `Fetch.continueRequest` or `Fetch.failRequest` (`BlockedByClient`). A call that
  started remote stays remote (M1): a hop to a local target or an `https`→`http` downgrade is refused.
- Right before `Page.captureScreenshot` the main frame's URL is read again and checked by the same rule; a change is
  refused (`<url> went to <host>, not a picked reference: no picture`), no png. Downloads are denied
  (`Browser.setDownloadBehavior` `deny`).
- `--selector` reaches the page as an argument (`Runtime.callFunctionOn` `arguments`), never in the expression text.
- Browser arguments never include `--allow-file-access-from-files`, `--disable-web-security` or `--no-sandbox`.
- `<out.png>` must end `.png` (else the usage line); the compare is `<out>-compare.png` beside it.

## The image gate (`scripts/lib/image-fetch.js` behind `trickster references picture`) (M4, owner 01-12)

`trickster references picture <name> <part> <image-url>… --story <id>`: the one path a reference picture is fetched
by. `trickster:researcher` names image URLs; the ux-reviewer (reference mode) runs this command; no agent uses curl,
WebFetch or a browser to save a picture.

- Arguments: `<name>` a picked reference in the main checkout's config; `<part>` matches `^[a-z0-9][a-z0-9-]{0,39}$`;
  `--story <id>` required and naming an existing story of this clone (R3); at most 4 URLs. Anything else: refused
  before any network call.
- Reservation (R2), under the store's one lock, before any network call: the part's free slots (a part keeps at most
  3 pictures) and the story's budget. The command fetches the URLs in order until the reserved slots are filled; a
  URL past them is not fetched (`dropped: part <part> holds 3`). The budget is 40 attempted URLs per story in
  `<state>/reference-fetches.json`; every URL attempted counts, refused ones included (each costs a lookup and a
  probe); past it: `the reference budget of 40 for #<id> is spent: ask the owner`. Unused slots are released.
- Files (R2): `docs/references/<name>/<part>-<n>.<png|jpg|gif|webp>`, `n` the reserved slot; created with flag `wx`
  (an existing file or link, dangling or not, is refused, never followed); before `mkdir`, the real path of the
  nearest existing parent must lie inside the repository's real path (a linked `docs/references` makes nothing
  outside).
- Host rule (`publicImageUrl(url) → null | refusal`): `https:` only, default port, no userinfo; the hostname is not
  an IP literal in any form (dotted, decimal, hex, octal, bracketed IPv6), not `localhost` or `*.localhost`, not a
  single label, not `*.local`, `*.internal`, `*.lan`, `*.home.arpa`.
- Address rule (R4), with `node:net` `BlockList`: IPv4 refused in `0/8`, `10/8`, `100.64/10`, `127/8`, `169.254/16`,
  `172.16/12`, `192.0.0/24`, `192.0.2/24`, `192.168/16`, `198.18/15`, `198.51.100/24`, `203.0.113/24`, `224/4` and
  up; IPv6 accepted only inside `2000::/3` and never in `64:ff9b::/96` (NAT64), `2002::/16` (6to4), `2001::/32`
  (Teredo), `2001:db8::/32`; so `::`, `::1`, `::/96` (IPv4-compatible), `::ffff:0:0/96` (mapped), `fc00::/7`,
  `fe80::/10`, `fec0::/10` and `ff00::/8` are refused too. Every address of the answer must pass.
- Pinning (R5): one lookup per hop (`dns.lookup(host, { all: true })`); the connection uses that checked answer: the
  request's `lookup` option returns it and honours `options.all`, a fresh `https.Agent` per hop (no pooled socket),
  TLS `servername` the host.
- TLS and proxies (R1): `rejectUnauthorized: true` set explicitly, never `false`; no `NODE_TLS_REJECT_UNAUTHORIZED`,
  `HTTPS_PROXY`, `NODE_USE_ENV_PROXY` or any other environment value or config key is read by `image-fetch.js`; its
  own agent, so no proxy is used.
- The test seam (R1): `fetchImage(url, { lookup, ca, connect })`, test-only parameters passed in-process by the test;
  the CLI passes none. There is no environment or config switch for it.
- Redirects: followed by hand, at most 3, each hop checked by the host, address and pinning rules again.
- Deadline (R7): 20 s total per URL, all hops included; at the deadline the socket is destroyed and nothing written.
- Body: no cookies, no auth header, a generic user agent; read in a stream and stopped past 10 MB (`MAX_PICTURE`).
  Strict signatures (R6): png's 8 bytes, `FF D8 FF`, `GIF87a`/`GIF89a`, `RIFF….WEBP`; `scripts/story/pictures.js`
  shares the stricter check. Size from the header (PNG IHDR, GIF screen descriptor, JPEG SOF, WebP VP8/VP8L/VP8X):
  refused above 16384 px per side or 50 megapixels. The type comes from the bytes, never the header or the URL.
- Output per URL: `picture: <path>`, `dropped: …` or `trickster references picture: <url>: <refusal>`; each URL is
  printed, so what was requested stays visible; exit 1 when any failed.

## Test cases (each fails today; lanes in the values file)

Page gate rules (`test/screen-targets-lib.test.js`, `allowedUrl`):
  - T1 every scheme other than file/http/https refused, `view-source:https://…` included.
  - T2 `file://evil.example/share/x.html` refused; `file:///…` and `file://localhost/…` allowed.
  - T3 with `figma.com` picked: `evilfigma.com`, `figma.com.evil.net`, `https://figma.com@evil.net`,
    `https://evil.net/#figma.com`, `https://evil.net/?u=figma.com`, an `xn--` lookalike, `wwwfigma.com` refused;
    `FIGMA.COM`, `figma.com.` and `app.figma.com` allowed; `https://figma.com:8443/` refused (port).
  - T4 `localhost.evil.example`, `127.0.0.1.nip.io`, `localhost@evil.example`, `0.0.0.0`, `[::ffff:127.0.0.1]`
    refused; `127.1` and `2130706433` allowed as loopback when `start` is local.
  - T5 a `references` entry with an empty or malformed link never widens the list.
  - M1 with a remote `start`: `http://localhost:9/x`, `http://127.0.0.1/`, `file:///C:/x`, `http://<picked>/`
    refused.
Page gate journey (`test/screen-targets-shot.test.js`, the fake browser):
  - M2 the fake pauses a Document request to an unpicked host → the code sends `Fetch.failRequest`, no png; the fake
    changes the main frame's URL after the load and before the capture → refused, no png.
  - M3 a worktree whose config picks an extra host that the main checkout's config lacks → refused; the refusal text
    has no `references add`.
  - T6 batch `[allowed, unpicked, allowed]` → 2 pngs, 1 refusal line, exit 1.
  - T7 a `--selector` holding `"`, `'`, `\`, a backtick, `${}` and `);location='https://evil'//` → `no element
    matches`, no navigation message.
  - T8 a `--compare` target named with `<img onerror>`, `"`, `#`, `%`, a space and a non-ASCII letter → the caption
    escaped, the image loaded by `pathToFileURL`; no browser argument from the banned list.
  - T17 `<out>` not ending `.png` → the usage line, no file touched.
  - T19 `Browser.setDownloadBehavior` `deny` is sent in each capture session.
Image gate (`test/reference-pictures.test.js`: a local https stub with a test certificate, reached only through
`fetchImage`'s in-process `{ lookup, ca, connect }`):
  - `publicImageUrl`: an unpicked public host allowed (any CDN); `http:`, a port, userinfo, every IP literal form,
    `localhost`, `*.local`, a single label refused.
  - R4 a name resolving to `127.0.0.1`, `10.0.0.5`, `169.254.169.254`, `::1`, `::ffff:10.0.0.5`, `64:ff9b::7f00:1`,
    `::7f00:1`, a `2002::` and a `2001:0::` address, `2001:db8::1`, `ff02::1`, `fec0::1`, `192.0.0.1`, `192.0.2.1`,
    `198.51.100.1`, `203.0.113.1` → each refused; `[public, 10.0.0.5]` refused (every address checked).
  - R5 a resolver answering public first and `127.0.0.1` on any later call → called once per hop, the socket's
    `remoteAddress` is the first answer.
  - Redirects: a hop to a private name refused; a 4th redirect refused.
  - R6 Body: an HTML body, a text file starting `GIF=`, an SVG (`<svg`, `<?xml`), a png whose IHDR says
    100000x100000, an 11 MB body (stopped) → refused, nothing written; a valid png saved with its type.
  - R7 a stub sending one byte per second → stopped at about 20 s, nothing written, no socket left.
  - R1 a CLI run with `NODE_TLS_REJECT_UNAUTHORIZED=0` and `HTTPS_PROXY` set, against a stub without the CA →
    refused; `scripts/lib/image-fetch.js` reads no `process.env` and holds no `rejectUnauthorized: false` (a text
    check).
  - R2 3 parallel calls of 2 URLs on an empty part → 3 pictures and 3 refusals; a dangling link `<part>-1.png` not
    followed; a linked `docs/references` creates nothing outside.
  - R3 no `--story`, or an unknown id → refused, no network call; 40 refused URLs spend the budget; a 5th URL in a
    call refused; a 4th good picture in a part → `dropped`.
  - Paths: `<name>` not picked, `<part>` `../x`, a `docs/references/<name>` folder that is a link → refused.
  - `trickster references drop <name>` removes `docs/references/<name>/` with its file (a link there only unlinked).
Story (R9: `test/journeys/story.test.js`):
  - T9 `--replace` with a stored path `<state>/pictures/../stories.json`, an absolute path outside, a link inside
    `pictures/` pointing out → each only unlisted, its target untouched (`fs.realpathSync.native`).
  - T10 a label with `\x1b`, `\r`, `\t`, `\u2028` or `"` refused.
  - T11 `shot --compare --story --label 'a & calc "x" %PATH%'` → refused for its `"`; `a & calc %PATH%` stored verbatim.
  - T12 `story picture` copies and never deletes its source; a source that is a link refused.
Kit (R9: `test/screen-targets-lib.test.js`):
  - T13 a `ui.tokens` file or a folder on its path that links outside the repository refused; `\\server\share\t.css`
    and `C:t.css` refused.
  - T14 a module with a never-ending timer or a listening server → `mockup init` refuses within its 10 s timeout and
    the child is gone; a module that throws → a refusal naming the file, no kit.
  - T15 `mockup init` into the folder holding the tokens file itself, onto a `tokens.css` or `shell.html` that is a
    link, or onto one without the generated first line → refused, files unchanged.
  - T16 a tokens path holding `"` or `)` stays one CSS string; a token name or value with `}`, `;` or `</` refused.
Parity (`test/parity-owners.test.js`): T18 a Story cell `#12; calc` gives id 12; `story show` is started with an
  argument array.

## Known limits (security)

- DNS rebinding of a picked page host is not detected (the browser resolves; no resolver check without a
  dependency). The image gate pins its checked address.
- Picking a shared parent host (`github.io`, `vercel.app`) allows every tenant's subdomain: pick the product's own.
- A page's sub-resources and iframes' sub-resources from other hosts load unchecked; a `file:` or local page shot
  may show local secrets: pictures stay in gitignored state or the drafter's folder.
- Fetched page text and image URLs reach the researcher's context (prompt injection): its output is one file of
  text and URLs, no commands; the image gate checks every URL it names.
- An image URL is a request to any public host: its path or query can carry data out, and URLs suggested by fetched
  pages reach the ux-reviewer (the owner's choice: the researcher's WebFetch already reaches any host). Each fetched
  URL is printed.
- The budget is per story and `--story` must name an existing story, but an agent can name another existing story:
  the budget limits mistakes, not a lying agent.
