// The new dashboard's script: draws the Board into the page's [data-root], keeps the menu's folds, and follows the state. A page is an
// arrangement of the shared parts (docs/specs/new-dashboard.md, value 14); the Board is part 3 (#939).
import "./shared/base.css";
import "./shared/frame.css";
import "./shared/parts.css";
import "./shared/skeleton.css";
import "./shared/motion.css";
import "./shared/list.css";
import "./shared/pictures.css";
import "./board/needs/needs.css";
import "./board/board.css";
import "./board/checks/checks-strip.css";
import "./board/agents/agents.css";
import "./board/tools/tools.css";
import "./board/columns/columns.css";
import "./board/columns/card.css";
import "./board/look/look.css";
import "./board/done/done.css";
import "./shared/story-parts.css";
import "./story/story.css";
import "./inbox/idea.css";
import "./checks/checks.css";
import "./board/plan/plan.css";
import "./board/reports.css";
import { render, options } from "preact";
import { createStore } from "./shared/store.js";
import { keepFold } from "./shared/keep.js";
import { write } from "./shared/write.js";
import { linkKey } from "./shared/link-key.js";
import { Router } from "./router.jsx";
import { createQueue } from "./shared/queue.js";
import { createSeen } from "./board/seen.js";

// a change is drawn at once, not at the end of the turn: what a person clicked shows in the same moment (value 10)
options.debounceRendering = (draw) => draw();
const app = document.getElementById("app");
const checks = /^\/(?:new\/)?checks\/?$/.test(location.pathname);
const onStory = () => /^\/(?:story|codex)\//.test(location.pathname) || new URLSearchParams(location.search).has("story");
const seen = checks ? null : createSeen(app.getAttribute("data-project") ?? "", onStory); // a visit is a stay on the Board
const store = createStore({ since: seen?.base });
// what the owner answered waits 8 s, then one write goes out; the state is read again after it, so the line leaves with the server's word
const queue = createQueue({ send: (entry, keepalive) => write(entry.address, entry.body, { keepalive }), after: () => store.reload() });
window.addEventListener("pagehide", () => queue.flushAll());
seen?.watch(store.visit);
app.querySelectorAll("details[data-fold]").forEach(keepFold);
// the store tells a change, the page is drawn again from the new state and Preact's diff touches what differs
store.subscribe((state) => render(<Router state={state} store={store} queue={queue} seen={seen} />, app.querySelector("[data-root]")));
store.start();
linkKey(store);
