import { render } from "preact";
import { useLayoutEffect } from "preact/hooks";
import { useMotionSwitch, motionDefaultOff, motionSystem } from "./motion.js";
import { lostOf } from "../checks/data.js";
import { waitingOf } from "./pipeline.js";

const inMenu = (name, value) => {
  const el = document.querySelector(`[data-menu] [data-count="${name}"]`);
  if (el) render(value ? String(value) : null, el);
};
const held = (queue, id) => ["held", "sending", "sent"].includes(queue.get(id)?.state);
export function useMenu(state, queue, title) {
  const [on,flip] = useMotionSwitch();
  useLayoutEffect(() => { const button=document.querySelector("[data-motion-switch]"); if(!button) return; button.setAttribute("aria-checked",String(on));button.textContent=`Animations: ${on ? "on" : motionDefaultOff() ? `off, as in ${motionSystem()}` : "off"}`;button.addEventListener("click",flip);return ()=>button.removeEventListener("click",flip); });
  const needs = waitingOf(state.meta.status?.needsList).filter((row) => !held(queue, row.id)).length;
  const running = (state.meta.checks || []).filter((run) => lostOf(run, Date.now()).running).length;
  useLayoutEffect(() => {
    if (state.ready) { inMenu("needs", needs); inMenu("running", running ? `${running} running` : ""); }
    document.title = `${needs ? `(${needs}) ` : ""}${title} · trickster`;
  }, [state.ready, needs, running, title]);
}
