// The one place the browser holds the dashboard's key (docs/specs/dashboard-key.md, Spec values 2 and 4; story #900): the page
// carries no key. A link `/#code=<code>` is swapped once for the key (POST /api/key), kept in localStorage under
// "trickster-key", and the address bar is cleaned. `trickster.key.post` is the one POST every page script uses: with no key it
// sends nothing and says how to get one; a key the server refuses is dropped, so the browser only looks until the next link.
(function () {
  const kit = window.trickster ||= {};
  const NAME = "trickster-key";
  const LOOK = "This browser can only look. To make changes, run: trickster dashboard --link";
  const STALE = "This link was used or is too old. Run: trickster dashboard --link";
  const get = () => { try { return localStorage.getItem(NAME) || ""; } catch { return ""; } };
  const set = (key) => { try { localStorage.setItem(NAME, key); return true; } catch { return false; } }; // storage refused: the browser only looks
  const drop = () => { try { localStorage.removeItem(NAME); return true; } catch { return false; } };

  /** One JSON POST with the key; the answer, or an Error whose message is the toast's text (status and code kept) */
  async function post(url, body) {
    const key = get();
    if (!key) throw Object.assign(new Error(LOOK), { code: "key" });
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-trickster-token": key }, body: JSON.stringify(body) });
    const answer = await res.json().catch(() => ({}));
    if (res.ok) return answer;
    if (answer.code === "key") { drop(); throw Object.assign(new Error(LOOK), { status: res.status, code: "key" }); }
    throw Object.assign(new Error(answer.error || `Refused (${res.status})`), { status: res.status, code: answer.code });
  }
  kit.key = { get, post, LOOK };

  /** A link's code in the address: swapped for the key; at load, and when only the hash changes (a link opened in a tab that shows the dashboard) */
  function swap() {
    const code = /[#&]code=([^&]+)/.exec(location.hash)?.[1];
    if (!code) return;
    history.replaceState(null, "", location.pathname + location.search); // the code is in no history entry or copied address
    (async () => {
      try {
        const res = await fetch("/api/key", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) });
        const answer = await res.json().catch(() => ({}));
        if (res.ok && answer.key) set(answer.key); else kit.toast?.(STALE);
      } catch { kit.toast?.(STALE); }
    })();
  }
  swap();
  window.addEventListener("hashchange", swap);
})();
