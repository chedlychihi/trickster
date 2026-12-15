// The Board's search and filter stand in the address (docs/specs/new-dashboard.md, value 5): `?q=` and `?f=`, so a copied address opens the
// same view. The address is written in place (no history entry for each letter); a back button of the browser reads it again.
import { useEffect, useState } from "preact/hooks";

const FILTER_IDS = ["needs", "failed", "risky", "codex"];
const read = () => {
  const params = new URLSearchParams(location.search), f = params.get("f") || "";
  return { q: params.get("q") || "", f: FILTER_IDS.includes(f) ? f : "", g: params.get("g") === "big" ? "big" : "none" };
};

export function useRoute() {
  const [route, set] = useState(read);
  useEffect(() => { const again = () => set(read()); window.addEventListener("popstate", again); return () => window.removeEventListener("popstate", again); }, []);
  const update = (change) => {
    const next = { ...route, ...change }, params = new URLSearchParams(location.search);
    if (next.q) params.set("q", next.q); else params.delete("q");
    if (next.f) params.set("f", next.f); else params.delete("f");
    if (next.g === "big") params.set("g", "big"); else params.delete("g");
    const text = params.toString();
    history.replaceState(null, "", `${location.pathname}${text ? `?${text}` : ""}${location.hash}`);
    set(next);
  };
  return [route, update];
}
