// The window shell (value 11): over the page, it takes the focus when it opens, holds it with Tab, closes with Esc and gives the focus
// back to what had it. The page behind keeps its place; what the window shows is the page's own.
import { useLayoutEffect, useRef } from "preact/hooks";
import { leave } from "./motion.js";

const FOCUSABLE = 'a[href],button:not([disabled]),input,textarea,select,[tabindex]:not([tabindex="-1"])';
const focusable = (box) => [...box.querySelectorAll(FOCUSABLE)].filter((el) => {
  if (el.hasAttribute("disabled") || el.closest("[hidden],[inert]")) return false;
  for (let parent = el.parentElement; parent && parent !== box; parent = parent.parentElement) {
    if (parent.localName === "details" && !parent.open && !parent.querySelector("summary")?.contains(el)) return false;
  }
  return !el.getClientRects || el.getClientRects().length > 0;
});

export function Window({ label, onClose, children, story = false, idea = false, log = false, doc = false, picture = false }) {
  const box = useRef(null);
  useLayoutEffect(() => {
    const before = document.activeElement;
    const behind = [];
    for (let part = box.current.parentElement; part && part !== document.body; part = part.parentElement) {
      for (const sibling of part.parentElement?.children || []) if (sibling !== part && !sibling.hasAttribute("inert")) {
        behind.push(sibling); sibling.setAttribute("inert", "");
      }
    }
    (focusable(box.current)[0] || box.current).focus();
    const scrim = box.current.parentElement;
    return () => { leave(scrim); for (const el of behind) el.removeAttribute("inert"); before?.focus?.(); };
  }, []);
  const keys = (event) => {
    if (event.key === "Escape") { event.preventDefault(); onClose(); return; }
    if (event.key !== "Tab") return;
    const inside = focusable(box.current);
    if (!inside.length) return event.preventDefault();
    const [first, last] = [inside[0], inside.at(-1)];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };
  return (
    <div class={story ? "scrim story-scrim" : picture ? "scrim picture-scrim" : "scrim"} onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div class={story ? "window story-window" : log ? "window checks-log-window" : doc ? "window doc-window" : picture ? "window picture-window" : "window"} data-picture-window={picture ? "" : undefined} data-dialog data-log-window={log ? "" : undefined} data-idea-window={idea ? "" : undefined} role="dialog" aria-modal="true" aria-label={label} tabindex="-1" ref={box} onKeyDown={keys}>{children}</div>
    </div>
  );
}
