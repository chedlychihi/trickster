// One opener and measured height glide, including Firefox; content stays drawn until closing finishes.
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Icon } from "./Icon.jsx";
import { keepFold } from "./keep.js";
import { move, motionOn, motionTiming } from "./motion.js";

const controls = new WeakMap();
const restored = (fold, fallback) => { try { const value=localStorage.getItem(`trickster-fold:${document.getElementById("app")?.getAttribute("data-project") ?? ""}:${fold}`);return fold && value!==null ? value==="1" : fallback; } catch { return fallback; } };
const allowed = () => motionOn() && !document.hidden;
const timing = () => motionTiming("t-open");
export const openAt = (box, value = true) => controls.get(box)?.(value);
export const Chevron = ({ class: name = "chev" }) => <span class={name} data-chevron><Icon name="right" size={14} /></span>;
export const Toggle = ({ open, onClick, children, sign = true, ...attrs }) => <button type="button" {...attrs} aria-expanded={Boolean(open)} onClick={onClick}>{sign && <Chevron />}{children}</button>;

const flights = new WeakMap();
const cancel = el => { const run=flights.get(el);if(run) {run.onfinish=null;run.cancel();flights.delete(el);} };
function glide(el,from,finish,target) {
  cancel(el);
  const to=target ? target() : el.getBoundingClientRect().height;
  if(!allowed() || !move(el,"open") || !el.animate || from===to) {finish?.();return;}
  const run=el.animate([{height:`${from}px`,overflow:"clip"},{height:`${to}px`,overflow:"clip"}],timing());
  flights.set(el,run);
  run.onfinish=()=>{if(flights.get(el)===run) {flights.delete(el);finish?.();}};
}
const greyIn = el => Boolean(el.querySelector(".sk"));
/** What arrives late takes the grey rows' room with no second glide; a failed read's line does glide */
const arrived = (el,grey) => grey && !el.querySelector(".sk,[data-retry]");

/** Measurements precede drawing, so a reversal starts at the current animated height. `turn`: the part of `key` the user changes; the rest is content, which may arrive late */
export function useOpen(key,finish,target,turn=key) {
  const ref=useRef(null),old=useRef(key),turned=useRef(turn),from=useRef(null),grey=useRef(false);
  if(old.current!==key && ref.current) {from.current=ref.current.getBoundingClientRect().height;grey.current=greyIn(ref.current);}
  useLayoutEffect(()=>{if(old.current===key) return;
    const late=turned.current===turn && ref.current && arrived(ref.current,grey.current);
    old.current=key;turned.current=turn;
    if(late) finish?.(); else if(ref.current) glide(ref.current,from.current,finish,target);});
  useLayoutEffect(()=>{const el=ref.current;return()=>{if(el) cancel(el);};},[]);
  return ref;
}

/** Text stays mounted while its edge grows or shrinks. */
export function Clip({ open, height, boxRef, children }) {
  const ref = useOpen(open);
  return <div ref={el=>{ref.current=el;if(boxRef) boxRef.current=el;}} style={{maxHeight:open ? undefined : `${height}px`,overflow:"clip"}}>{children}</div>;
}

/** `as="div"` uses the same opener where the existing row is not a native details. */
export function Opener({ as: Tag = "details", head, open: controlled, defaultOpen = false, onOpen, boxRef, fold, headClass, headProps = {}, sign = true, endSign, inert, locked, keep, afterHead, contentKey = "", children, ...attrs }) {
  const [own, setOwn] = useState(() => controlled ?? restored(fold,defaultOpen)), [present, setPresent] = useState(() => controlled ?? restored(fold,defaultOpen));
  const open = controlled ?? own, state = useRef(open), sync = useRef(false), body = useRef(null);
  const close = () => { if (ref.current && !state.current) { if (Tag === "details") ref.current.open = false; setPresent(false); } };
  const ref = useOpen(`${open}:${contentKey}`, close, () => ref.current.getBoundingClientRect().height - (open ? 0 : body.current?.getBoundingClientRect().height || 0), open);
  const change = (value) => {
    if (inert || locked || state.current === value) return; // locked: stays as it is, without saying disabled
    state.current = value;
    if (value && Tag === "details") ref.current.open = true;
    setOwn(value); onOpen?.(value);
    if (fold) try { localStorage.setItem(`trickster-fold:${document.getElementById("app")?.getAttribute("data-project") ?? ""}:${fold}`, value ? "1" : "0"); } catch { /* no storage */ }
  };
  state.current = open;
  useLayoutEffect(() => { if (open) setPresent(true); }, [open]); // not at the click: a body drawn before `open` arrives is measured as the closed height
  useLayoutEffect(() => {
    const box = ref.current;
    controls.set(box, change);
    if (!sync.current) {
      sync.current = true;
      if (fold && Tag === "details") keepFold(box);
      const restored = Tag === "details" ? box.open : open;
      if (restored) { state.current = true; setOwn(true); setPresent(true); if (controlled === undefined) onOpen?.(true); }
    }
    const toggled = () => {
      if (Tag === "details" && box.open !== (state.current || present)) change(box.open);
    };
    box.addEventListener("toggle", toggled);
    return () => { controls.delete(box); box.removeEventListener("toggle", toggled); };
  });
  useLayoutEffect(() => {
    if (!body.current || typeof ResizeObserver === "undefined") return;
    let before = body.current.getBoundingClientRect().height;
    let grey = greyIn(body.current);
    const observer = new ResizeObserver(() => {
      const next = body.current?.getBoundingClientRect().height;
      const late = body.current && arrived(body.current, grey);
      grey = Boolean(body.current) && greyIn(body.current);
      if (!late && state.current && before !== next && allowed() && ref.current.animate && !ref.current.querySelector("[data-dragging]")) { // no glide under a drag
        const box=ref.current, current=box.getBoundingClientRect().height;
        glide(box,flights.has(box) ? current : current-next+before);
      }
      before = next;
    });
    observer.observe(body.current);
    return () => observer.disconnect();
  }, [open]);
  const click = (event) => {
    const action = event.target.closest?.("a,button,input,textarea,select");
    if (action && action !== event.currentTarget) return;
    event.preventDefault(); change(!state.current);
  };
  const Head = Tag === "details" ? "summary" : "div";
  return <Tag {...attrs} data-opener data-fold={fold} data-open={open ? "" : undefined} open={Tag === "details" ? open || present : undefined}
    ref={(el) => { ref.current = el; if (boxRef) boxRef.current = el; }}>
    <Head {...headProps} class={headClass} role={Tag === "details" ? undefined : "button"} tabIndex={0} aria-expanded={Boolean(open)} aria-disabled={inert || undefined}
      onClick={click} onKeyDown={(event) => { if (event.target === event.currentTarget && ["Enter", " "].includes(event.key)) click(event); }}>
      {sign && !endSign && <Chevron />}{head}{sign && endSign && <Chevron />}
    </Head>
    {afterHead}
    <div ref={body} class="op-body" hidden={!open && !present}>{(keep || open || present) && children}</div>
  </Tag>;
}

export const Fold = ({ name, strip, summary, open, children, ...attrs }) => <Opener {...attrs} keep defaultOpen={open} class="fold" fold={name} data-strip={strip} head={summary}><div class="fold-body">{children}</div></Opener>;
