# Screen targets in one sitting: the two gates and their attack tests (story #343)

The page gate of `trickster shot` and the image gate of `trickster references picture`, with the security spec
pass's findings (M1-M4, T1-T19) as named test cases. Flow and parts: [screen-targets](screen-targets.md); the other
values and tests: [screen-targets-values](screen-targets-values.md).

## Two host rules, on purpose

- A page (`trickster shot`) is shot only on a picked product's own host: pages run scripts and can reach the network
  from the browser, so the list is the owner's picks.
- An image (`trickster references picture`) may come from any public https host: product pictures live on CDNs,
  blogs, changelogs and press kits, never only on the product's host. An image is bytes checked by signature, never
  run, so the rule is "public address", not "picked host". The two functions are separate and tested apart.

## The page gate (`scripts/lib/shot-allow.js`, `allowedUrl(url, references) → null | refusal`)

- The URL is parsed with `new URL()`; every decision reads `protocol`, `hostname`, `port`, never a regex on the
  string. Schemes: `file:`, `http:`, `https:` only; any other is refused (`view-source:`, `data:`, `javascript:`,
  `blob:`, `chrome:`, `about:`, `ftp:`, `ws:`).
- Local (always allowed when the call starts local): `file:` with an empty host or `localhost`; `http:`/`https:` on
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
  `allowedUrl`, then `Fetch.continueRequest` or `Fetch.failRequest` (`BlockedByClient`). A call that started remote
  must stay remote (M1): a hop to a local target (`localhost`, `127.0.0.1`, `file:`) or an `https`→`http` downgrade
  is refused like an unpicked host.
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

- `<name>` is a picked reference in the main checkout's config; `<part>` matches `^[a-z0-9][a-z0-9-]{0,39}$`; the
  file is `docs/references/<name>/<part>-<n>.<png|jpg|gif|webp>` (`n` the next free, the folder's real path inside
  the repository's real path, a link refused). Anything else: refused, nothing written.
- Host rule (`publicImageUrl(url) → null | refusal`): `https:` only, default port, no userinfo; the hostname is not
  an IP literal in any form (dotted, decimal, hex, octal, bracketed IPv6), not `localhost` or `*.localhost`, not a
  single label, not `*.local`, `*.internal`, `*.lan`, `*.home.arpa`.
- Address rule: `dns.lookup(host, { all: true })`; every address must be public: none in `0.0.0.0/8`, `10/8`,
  `100.64/10`, `127/8`, `169.254/16`, `172.16/12`, `192.168/16`, `198.18/15`, `224/4` and up, `::`, `::1`,
  `fc00::/7`, `fe80::/10`, or an IPv4-mapped form of those. The request connects to the checked address (the
  `lookup` option returns it; TLS `servername` is the host), so a second DNS answer cannot change it.
- Redirects: followed by hand, at most 3, each hop checked by the host and address rules again.
- Body: no cookies, no auth header, a generic user agent; 20 s timeout; read in a stream and stopped past 10 MB
  (`MAX_PICTURE`); kept only when `checkPicture` and the signature of `scripts/story/pictures.js` say png, jpg, gif
  or webp. The type comes from the bytes, never the header or the URL.
- Budget: at most 6 URLs per call (one part); a part folder holds at most 3 pictures (a 4th: `part <part> has 3
  pictures: drop one first`); at most 30 fetches per story, counted in `<state>/reference-fetches.json` under the
  store's lock (past it: `the reference budget of 30 fetches for #<id> is spent: ask the owner`).
- Output per URL: `picture: <path>` or `trickster references picture: <url>: <refusal>`; exit 1 when any failed.

## Test cases (each fails today; files and lanes in the values file)

Page gate rules (`test/screen-targets-lib.test.js`, `allowedUrl`):
  - T1 every scheme other than file/http/https refused, `view-source:https://…` included.
  - T2 `file://evil.example/share/x.html` refused; `file:///…` and `file://localhost/…` allowed.
  - T3 with `figma.com` picked: `evilfigma.com`, `figma.com.evil.net`, `https://figma.com@evil.net`,
    `https://evil.net/#figma.com`, `https://evil.net/?u=figma.com`, an `xn--` lookalike, `wwwfigma.com` refused;
    `FIGMA.COM`, `figma.com.` and `app.figma.com` allowed; `https://figma.com:8443/` refused (port).
  - T4 `localhost.evil.example`, `127.0.0.1.nip.io`, `localhost@evil.example`, `0.0.0.0`, `[::ffff:127.0.0.1]`
    refused; `127.1` and `2130706433` allowed as loopback.
  - T5 a `references` entry with an empty or malformed link never widens the list.
  - M1 a remote start whose next hop is `http://localhost:9/x`, `http://127.0.0.1/`, `file:///C:/x` or
    `http://<picked>/` refused.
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
Image gate (`test/reference-pictures.test.js`, a local https stub with a test certificate; DNS by a stub resolver):
  - `publicImageUrl`: an unpicked public host allowed (any CDN); `http:`, a port, userinfo, every IP literal form,
    `localhost`, `*.local`, a single label refused.
  - Address: a name resolving to `127.0.0.1`, `10.0.0.5`, `169.254.169.254`, `::1` or a mapped private address
    refused; a redirect hop to such a name refused; a 4th redirect refused.
  - Body: an HTML body, a renamed text file, an 11 MB body (stopped, no file), a valid png (saved with its type).
  - Paths: `<name>` not picked, `<part>` `../x`, a `docs/references/<name>` folder that is a link → refused, nothing
    written. Budget: a 7th URL in a call, a 4th picture in a part, the 31st fetch of a story → each refusal.
  - `trickster references drop <name>` removes `docs/references/<name>/` with its file (a link there only unlinked).
Story and kit (`test/journeys/story.test.js`, `test/screen-targets-lib.test.js`):
  - T9 `--replace` with a stored path `<state>/pictures/../stories.json`, an absolute path outside, a link inside
    `pictures/` pointing out → each only unlisted, its target untouched (`fs.realpathSync.native`).
  - T10 a label with `\x1b`, `\r`, `\t`, `\u2028` or `"` refused.
  - T11 `shot --compare --story --label 'a & calc "x" %PATH%'` → refused for its `"`; `a & calc %PATH%` stored verbatim.
  - T12 `story picture` copies and never deletes its source; a source that is a link refused.
  - T13 a `ui.tokens` file or a folder on its path that links outside the repository refused; `\\server\share\t.css`
    and `C:t.css` refused.
  - T14 a module with a never-ending timer or a listening server → `mockup init` refuses within its 10 s timeout and
    the child is gone; a module that throws → a refusal naming the file, no kit.
  - T15 `mockup init` into the folder holding the tokens file itself, onto a `tokens.css` or `shell.html` that is a
    link, or onto one without the generated first line → refused, files unchanged.
  - T16 a tokens path holding `"` or `)` stays one CSS string; a token name or value with `}`, `;` or `</` refused.
  - T18 (`test/parity-owners.test.js`) a Story cell `#12; calc` gives id 12; `story show` is started with an
    argument array.

## Known limits (security)

- DNS rebinding of a picked page host is not detected (the browser resolves; no resolver check without a
  dependency). The image gate pins its checked address.
- Picking a shared parent host (`github.io`, `vercel.app`) allows every tenant's subdomain: pick the product's own.
- A page's sub-resources and iframes' sub-resources from other hosts load unchecked; a `file:` or local page shot
  may show local secrets: pictures stay in gitignored state or the drafter's folder.
- Fetched page text and image URLs reach the researcher's context (prompt injection): its output is one file of
  text and URLs, no commands; the image gate checks every URL it names.
