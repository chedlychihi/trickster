// The one way a page changes something (docs/specs/new-dashboard.md, value 11): a JSON POST with the key this browser holds, to an address
// of the table of controls. No key: nothing is sent. A refusal comes back as an Error whose message is the server's own words.
export const LOOK = "This browser can only look. To make changes, run: trickster dashboard --link";
export const keyOf = () => { try { return localStorage.getItem("trickster-key") || ""; } catch { return ""; } };

/** The server's answer; `keepalive` lets the request outlive a page that closes. */
export async function write(address, body, { keepalive = false } = {}) {
  const key = keyOf();
  if (!key) throw Object.assign(new Error(LOOK), { code: "key" });
  const res = await fetch(address, { method: "POST", headers: { "content-type": "application/json", "x-trickster-token": key }, body: JSON.stringify(body), keepalive });
  const answer = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(answer.error || `Refused (${res.status})`), { status: res.status, code: answer.code });
  return answer;
}
