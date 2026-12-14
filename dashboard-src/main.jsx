// The new dashboard's script: draws the frame into the page's [data-root], keeps the menu's folds, and follows the state. A page is an
// arrangement of the shared parts that goes where `children` is; there is none yet (docs/specs/new-dashboard.md, value 14, part 2).
import "./style.css";
import { render } from "preact";
import { createStore } from "./shared/store.js";
import { Frame } from "./shared/Frame.jsx";
import { keepFold } from "./shared/keep.js";

const app = document.getElementById("app");
const store = createStore();
app.querySelectorAll("details[data-fold]").forEach(keepFold);
// the store tells a change, the frame is drawn again from the new state and Preact's diff touches what differs
store.subscribe((state) => render(<Frame state={state} store={store} title={app.getAttribute("data-title")} />, app.querySelector("[data-root]")));
store.start();
