// A link carries a short-lived code, never the key. It works at load and when added to an open tab.
export function linkKey(store) {
  let pending = "";
  const exchange = async () => {
    const code = new URLSearchParams(location.hash.slice(1)).get("code");
    if (!code || code === pending) return;
    pending = code;
    history.replaceState(null, "", `${location.pathname}${location.search}`);
    try {
      const res = await fetch("/api/key", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) });
      const answer = await res.json();
      if (!res.ok) throw new Error(answer.error || "This link could not be opened. Run: trickster dashboard --link");
      localStorage.setItem("trickster-key", answer.key);
      await store.reload();
    } catch (error) {
      const line = document.createElement("p");
      line.className = "err";
      line.setAttribute("role", "alert");
      line.textContent = error.message;
      document.getElementById("app").prepend(line);
    } finally { pending = ""; }
  };
  window.addEventListener("hashchange", exchange);
  exchange();
}
