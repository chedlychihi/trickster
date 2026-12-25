// The notice is kept separately from the animation choice, so dismissing it keeps the system setting.
import { useState } from "preact/hooks";
import { Icon } from "./Icon.jsx";
import { motionDefaultOff, motionSystem, useMotionSwitch } from "./motion.js";
const KEY = "trickster-motion-told";
const told = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
export function MotionNotice() {
  const [closed,setClosed]=useState(told), [,flip]=useMotionSwitch();
  const dismiss=()=>{setClosed(true);try {localStorage.setItem(KEY,"1");} catch { /* no storage */ }};
  if(closed || !motionDefaultOff()) return null;
  return <div class="motion-notice" role="status"><Icon name="activity" size={16} /><span>{motionSystem() === "Windows" ? "Windows" : "Your system"} has animations off, so the board stands still.</span>
    <button type="button" class="btn" data-small onClick={()=>{flip();dismiss();}}>Turn on for the board</button><button type="button" aria-label="Dismiss animation notice" onClick={dismiss}><Icon name="x" size={14} /></button>
  </div>;
}
