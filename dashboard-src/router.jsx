// Story links anywhere in the page open one window. The query keeps the page's own address, search, folds and scroll.
import { useEffect, useState } from "preact/hooks";
import { Board } from "./board/Board.jsx";
import { Story } from "./story/Story.jsx";
import { Inbox } from "./inbox/Inbox.jsx";
import { Checks } from "./checks/Checks.jsx";
import { useQueue } from "./board/queue.js";
import { useMenu } from "./shared/menu.js";

const read = () => { const id = new URLSearchParams(location.search).get("story") || /^\/(?:story|codex)\/([1-9]\d*)(?:\/changes)?$/.exec(location.pathname)?.[1]; return /^[1-9]\d*$/.test(id || "") ? Number(id) : null; };
export function Router(props) {
  useQueue(props.queue);
  const inbox = /\/(?:new\/)?inbox\/?$/.test(location.pathname);
  const checks = /^\/(?:new\/)?checks\/?$/.test(location.pathname);
  useMenu(props.state, props.queue, checks ? "Checks" : inbox ? "Inbox" : "Board");
  const [id, setId] = useState(read);
  const open = (next) => {
    const url = new URL(location.href);
    if (/^\/(?:story|codex)\//.test(url.pathname)) url.pathname = "/";
    if (next) url.searchParams.set("story", next); else url.searchParams.delete("story");
    history.pushState(null, "", `${url.pathname}${url.search}${url.hash}`);
    setId(next);
  };
  useEffect(() => {
    const again = () => setId(read());
    const click = (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button > 0) return;
      const link = event.target.closest?.("a[href]");
      if (!link || link.getAttribute("target") || link.hasAttribute("download")) return;
      const url = new URL(link.getAttribute("href"), location.href);
      const match = /^\/story\/([1-9]\d*)$/.exec(url.pathname) || /^\/codex\/([1-9]\d*)\/changes$/.exec(url.pathname);
      if (!match || url.origin !== location.origin) return;
      event.preventDefault(); open(Number(match[1]));
    };
    document.addEventListener("click", click);
    window.addEventListener("popstate", again);
    return () => { document.removeEventListener("click", click); window.removeEventListener("popstate", again); };
  }, []);
  return <>{checks ? <Checks {...props} /> : inbox ? <Inbox {...props} windowId={id} /> : <Board {...props} windowId={id} />}{id && <Story key={id} {...props} id={id} onClose={() => open(null)} />}</>;
}
