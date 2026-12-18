// The frame every new page stands in (docs/specs/new-dashboard.md, values 12 and 13; dash-1, dash-9, dash-10): the head with the page's name,
// what a page says beside it (`sub`, `jump`), the state's age and, when the connection is lost, the red line, and the page's tools on the
// right; below it the place a page is drawn in ([data-main]). The menu beside it is the server's own (scripts/dashboard/new/), so it
// stands before this script runs. Loading, ready and lost change the head and nothing else: [data-main] and the menu keep their nodes
// when the line comes or goes.
import { Lost } from "./Lost.jsx";
import { Skeleton } from "./Skeleton.jsx";
import { Idea } from "../inbox/Idea.jsx";

export function Frame({ state, store, title, sub, jump, tools, lostNote, children, inbox = false, loading }) {
  const mode = state.age ? "lost" : !state.ready ? "loading" : "ready";
  return (
    <div class={inbox ? "frame inbox-frame" : "frame"} data-frame data-state={mode}>
      <header class="head">
        <h1>{title}</h1>
        {sub}
        {jump}
        <span data-age class="vh">{state.age}</span>
        {state.age ? <Lost since={state.lastAt} retryIn={state.retryIn} onRetry={store.retry} note={lostNote} /> : null}
        <div class="head-tools">{tools}<Idea state={state} store={store} /></div>
      </header>
      <div class="main" data-main>{state.ready ? children : loading || <Skeleton />}</div>
    </div>
  );
}
