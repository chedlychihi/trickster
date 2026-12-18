Picture steps (#670): `trickster shot --steps <file.json>` and the screenshot lane's pages `{ name, path, steps }` click, press a key or
wait (at most 20 steps, no script) before the picture, over the same DevTools pipe; a failed step fails that page only, naming it
(red on the branch side, a logged line on the base side). A string page stays valid; `ui.reference.pages` pairs by path.
