// The new dashboard's script: draws the Board into the page's [data-root], keeps the menu's folds, and follows the state. A page is an
// arrangement of the shared parts (docs/specs/new-dashboard.md, value 14); the Board is part 3 (#939).
import "./style.css";
import "./board/board.css";
import "./board/cards.css";
import "./story/story.css";
import { render, options } from "preact";
import { createStore } from "./shared/store.js";
import { keepFold } from "./shared/keep.js";
import { write } from "./shared/write.js";
import { Router } from "./router.jsx";
import { createQueue } from "./board/queue.js";
import { createSeen } from "./board/seen.js";

// a change is drawn at once, not at the end of the turn: what a person clicked shows in the same moment (value 10)
options.debounceRendering = (draw) => draw();
const app = document.getElementById("app");
const store = createStore();
const seen = createSeen(app.getAttribute("data-project") ?? "");
// what the owner answered waits 8 s, then one write goes out; the state is read again after it, so the line leaves with the server's word
const queue = createQueue({ send: (entry, keepalive) => write(entry.address, entry.body, { keepalive }), after: () => store.reload() });
app.querySelectorAll("details[data-fold]").forEach(keepFold);
// the store tells a change, the page is drawn again from the new state and Preact's diff touches what differs
store.subscribe((state) => render(<Router state={state} store={store} queue={queue} seen={seen} />, app.querySelector("[data-root]")));
store.start();
