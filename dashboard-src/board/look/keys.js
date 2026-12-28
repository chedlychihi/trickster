// Quick view navigation shares the same visible rows as the board.
import { useLayoutEffect,useRef } from "preact/hooks";
const CONTROL = "input,textarea,select,button,summary,[contenteditable]";
const FIELD = "input,textarea,select,[contenteditable]";
const LINE = "[data-agent],[data-card],[data-idea],[data-done-card],.prow,.now-row,.kid,.done-shut"; // what names one story and opens it
const OWN = "img,input,textarea,select,[contenteditable],a.p-pr,a[href^=http]"; // here the mouse keeps the browser's menu
const idOf = (el) => el?.getAttribute("data-card") ?? el?.getAttribute("data-idea") ?? el?.getAttribute("data-done-card") ?? el?.getAttribute("data-track-story")
  ?? (el?.getAttribute("data-line") || el?.querySelector("[data-line]")?.getAttribute("data-line") || null);
const cardEl = (id) => document.querySelector(`[data-card="${id}"],[data-idea="${id}"],[data-done-card="${id}"]`);
export const elOf = (open) => (open.el && open.el.isConnected !== false ? open.el : cardEl(open.id));
const linkOf = (el) => (el?.matches("a") ? el : el?.querySelector("a.sl-a") || el?.querySelector("a"));

/** What `onOpen` takes for the line `el`; a finished story hands over what its line says */
function openOf(el, rows, moved) {
  const id = Number(idOf(el)), own = rows[id];
  if (own && own.stage !== "done") return { id, picture: 0, el, moved };
  const link = linkOf(el), pr = Number(el.querySelector(".p-pr")?.textContent) || own?.link?.pr;
  return { id, picture: 0, el, moved, row: { id, title: link?.getAttribute("title") || link?.textContent || "", stage: "done", finished: true, link: { pr } } };
}

/** The keys and clicks that open, move and close it; `open` and `onOpen` are Board's */
export function useKeys(open, onOpen, rows, box) {
  const now = useRef({});
  now.current = { open, rows };
  const close = () => {
    const el = now.current.open && elOf(now.current.open);
    onOpen(null);
    linkOf(el)?.focus({ preventScroll: true });
  };
  useLayoutEffect(() => {
    const down = (event) => { if (event.button !== 2 && now.current.open && !box.current?.contains(event.target) && !event.target.closest?.(".scrim")) onOpen(null); };
    const menu = (event) => {
      const target = event.target, el = target.closest?.(LINE);
      if (!el || el.closest("[inert]") || target.closest("[data-look]") || idOf(el) == null) return;
      // the menu key and Shift+F10 come without the mouse's button: the focused line always opens
      const keyboard = event.button !== 2 && target === document.activeElement;
      if (!keyboard && (event.shiftKey || target.closest(OWN))) return;
      event.preventDefault();
      onOpen(openOf(el, now.current.rows));
    };
    const eye = event => {
      const button=event.target.closest?.(".rc"), el=button?.closest(LINE);
      if(!el || el.closest("[inert],[data-look]")) return;
      event.preventDefault();event.stopPropagation();onOpen(openOf(el,now.current.rows));
    };
    const adjacent = (el, way) => {
      const column=el?.closest("[data-column]");
      if(!column) return null;
      const columns=[...document.querySelectorAll("[data-column]")], at=columns.indexOf(column), from=el.getBoundingClientRect();
      for(let n=at+way;n>=0 && n<columns.length;n+=way) {
        const cards=[...columns[n].querySelectorAll("[data-card],[data-idea]")];
        if(cards.length) return cards.reduce((best,one)=>Math.abs(one.getBoundingClientRect().top-from.top)<Math.abs(best.getBoundingClientRect().top-from.top) ? one : best);
      }
      return null;
    };
    /** The line above or below, and the closed "n more" that stands before it */
    const vertical = (el,way) => {
      const column=el?.closest("[data-column]"), closed=one=>one && !one.hasAttribute("data-expanded") && one.querySelector("button");
      const list=[...(el?.closest("[data-column],[data-list],[data-section]")?.querySelectorAll(LINE) || [])].filter(one=>idOf(one)!=null && !one.closest("[hidden]"));
      const next=list[list.indexOf(el)+way], beside=one=>way>0 ? one.nextElementSibling : one.previousElementSibling;
      let cut;
      if(column) {
        for(let one=beside(el);one && !cut && !one.matches("[data-card],[data-idea]");one=beside(one)) if(one.hasAttribute("data-section-more")) cut=closed(one);
        if(!cut && !next && way>0) cut=closed([...column.children].find(one=>one.hasAttribute("data-list-foot")));
      }
      return {next,cut};
    };
    const step = (el,way) => {
      const {next,cut}=vertical(el,way), show=one=>one && onOpen(openOf(one,now.current.rows,true));
      if(!cut) {show(next);return;}
      cut.click();
      queueMicrotask(()=>show(vertical(el,way).next)); // the click's redraw was queued before this
    };
    const key = (event) => {
      const { open, rows } = now.current, target = event.target;
      if (!open || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      if (target.closest?.(FIELD) || target.closest?.("[data-picture-window]")) return;
      const take = () => { event.preventDefault(); event.stopPropagation(); };
      if (event.key === "Escape") { take(); close(); return; }
      if (target.closest?.(CONTROL)) return; // Enter on a button is the button's
      if (["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(event.key)) {
        const el=elOf(open), way=["ArrowLeft","ArrowUp"].includes(event.key) ? -1 : 1;
        take();
        if(["ArrowUp","ArrowDown"].includes(event.key)) {step(el,way);return;}
        const next=adjacent(el,way);
        if(next) onOpen(openOf(next,rows,true));
      } else if (event.key === "Enter" && !target.closest?.("a")) { take(); box.current?.querySelector("[data-look-open]")?.click(); }
    };
    document.addEventListener("click",eye);
    document.addEventListener("pointerdown", down);
    document.addEventListener("contextmenu", menu);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("click",eye); document.removeEventListener("pointerdown", down); document.removeEventListener("contextmenu", menu); document.removeEventListener("keydown", key); };
  }, []);
  return close;
}

