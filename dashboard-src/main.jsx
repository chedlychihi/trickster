// The new dashboard's script: draws the Board into the page's [data-root], keeps the menu's folds, and follows the state. A page is an
// arrangement of the shared parts (docs/specs/new-dashboard.md, value 14); the Board is part 3 (#939).
import "./style.css";
import "./board/board.css";
import "./board/cards.css";
import "./shared/story-parts.css";
import "./story/story.css";
import "./inbox/inbox.css";
import "./checks/checks.css";
import { render, options } from "preact";
import { createStore } from "./shared/store.js";
import { keepFold } from "./shared/keep.js";
import { write } from "./shared/write.js";
import { linkKey } from "./shared/link-key.js";
import { Router } from "./router.jsx";
import { createQueue } from "./board/queue.js";
import { createSeen } from "./board/seen.js";

// a change is drawn at once, not at the end of the turn: what a person clicked shows in the same moment (value 10)
options.debounceRendering = (draw) => draw();
const app = document.getElementById("app");
// Old menus and the i key used this bookmark. Keep it opening the Inbox after the Board's swap.
if (location.hash === "#inbox") {
  history.replaceState(null, "", `/inbox${location.search}`);
  for (const link of app.querySelectorAll("[data-menu-item]")) {
    if (link.getAttribute("data-menu-item") === "inbox") link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
}
const store = createStore({ checks: /^\/(?:new\/)?checks\/?$/.test(location.pathname) });
const seen = createSeen(app.getAttribute("data-project") ?? "");
// what the owner answered waits 8 s, then one write goes out; the state is read again after it, so the line leaves with the server's word
const queue = createQueue({ send: (entry, keepalive) => write(entry.address, entry.body, { keepalive }), after: () => store.reload() });
window.addEventListener("pagehide", () => { queue.flushAll(); seen.touch(); });
app.querySelectorAll("details[data-fold]").forEach(keepFold);
// the store tells a change, the page is drawn again from the new state and Preact's diff touches what differs
store.subscribe((state) => render(<Router state={state} store={store} queue={queue} seen={seen} />, app.querySelector("[data-root]")));
store.start();
linkKey(store);
