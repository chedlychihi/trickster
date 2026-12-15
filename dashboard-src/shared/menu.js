import { render } from "preact";
import { useLayoutEffect } from "preact/hooks";
import { countsOf, held } from "../inbox/data.js";
import { lostOf } from "../checks/data.js";

const inMenu = (name, value) => {
  const el = document.querySelector(`[data-menu] [data-count="${name}"]`);
  if (el) render(value ? String(value) : null, el);
};
export function useMenu(state, queue, title) {
  const needs = (state.meta.status?.needsList || []).filter((row) => !held(queue, row.id)).length;
  const inbox = countsOf(state, queue).new;
  const running = (state.meta.checks || []).filter((run) => lostOf(run, Date.now()).running).length;
  useLayoutEffect(() => {
    if (state.ready) { inMenu("needs", needs); inMenu("inbox", inbox); inMenu("running", running ? `${running} running` : ""); }
    document.title = `${needs ? `(${needs}) ` : ""}${title} · trickster`;
  }, [state.ready, needs, inbox, running, title]);
}
