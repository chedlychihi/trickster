// The window shell (value 11): over the page, it takes the focus when it opens, holds it with Tab, closes with Esc and gives the focus
// back to what had it. The page behind keeps its place; what the window shows is the page's own.
import { useEffect, useRef } from "preact/hooks";

const FOCUSABLE = 'a[href],button:not([disabled]),input,textarea,select,[tabindex]:not([tabindex="-1"])';

export function Window({ label, onClose, children, story = false }) {
  const box = useRef(null);
  useEffect(() => {
    const before = document.activeElement;
    (box.current.querySelector(FOCUSABLE) || box.current).focus();
    return () => before?.focus?.();
  }, []);
  const keys = (event) => {
    if (event.key === "Escape") { event.preventDefault(); onClose(); return; }
    if (event.key !== "Tab") return;
    const inside = [...box.current.querySelectorAll(FOCUSABLE)];
    if (!inside.length) return event.preventDefault();
    const [first, last] = [inside[0], inside.at(-1)];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };
  return (
    <div class={story ? "scrim story-scrim" : "scrim"} onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div class={story ? "window story-window" : "window"} data-dialog role="dialog" aria-modal="true" aria-label={label} tabindex="-1" ref={box} onKeyDown={keys}>{children}</div>
    </div>
  );
}
